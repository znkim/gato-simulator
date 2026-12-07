// SDF → 메시(surface nets) → 스킨 가중치/부위 마스크/무늬 좌표 계산.
// three.js 에 의존하지 않는 순수 계산이라 나중에 Web Worker 로 옮길 수 있다.

import type { Anatomy } from './anatomy';
import { BONE_DEFS, BONE_INDEX, BONE_MIRROR, HEAD_GROUP, lerp, smooth, type Proportions, type V3 } from './rig';
import { evalSdf, primDist, type Prim } from './sdf';
import { tune as T } from './tune';

export interface CatMeshData {
  positions: Float32Array; // 스케일 적용된 rest 위치
  normals: Float32Array;
  indices: Uint32Array;
  earIndexStart: number;
  earTipAxis: V3; // 왼쪽 귀 끝 방향 (rest 좌표)
  skinIndex: Uint16Array;
  skinWeight: Float32Array;
  canon: Float32Array; // 무늬용 표준 체형 좌표 (성장/체형과 무관하게 고정)
  partA: Float32Array; // (다리, 꼬리, 머리, 발)
  partB: Float32Array; // (귀, 귀 안쪽, 아래턱 덩어리 표시, 눈 구멍까지의 거리 1..0)
  // 입 안쪽 면 (점막으로 칠하고 털을 없앤다). x = 0..1 닫았을 때 머리와 아래턱이 서로 파묻힌 곳,
  // 귀에서는 x = -1..0 귀 끝 털 마스크,
  // y = 턱을 이 각도(rad)보다 더 벌리면 입 안이 되는 곳 (턱이 지나간 자리. 해당 없으면 NEVER)
  inner: Float32Array;
  buildMs: number;
}

export interface Quality {
  coarse: number;
  fine: number;
}
const NEVER = 1; // 턱이 벌어지는 최대 각도보다 크면 된다. 너무 크면 경계가 정점 격자를 따라 톱니처럼 보인다
export const QUALITY_FULL: Quality = { coarse: 0.0034, fine: 0.002 };
export const QUALITY_PREVIEW: Quality = { coarse: 0.007, fine: 0.0045 };

function axis(lo: number, hi: number, hc: number, fLo: number, fHi: number, hf: number): Float64Array {
  const out: number[] = [];
  let v = lo;
  while (v < hi) {
    out.push(v);
    v += v >= fLo && v <= fHi ? hf : hc;
  }
  out.push(v);
  return Float64Array.from(out);
}

const EDGES: [number, number][] = [
  [0, 1], [2, 3], [4, 5], [6, 7],
  [0, 2], [1, 3], [4, 6], [5, 7],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

class Builder {
  pos: number[] = [];
  nrm: number[] = [];
  idx: number[] = [];
  si: number[] = [];
  sw: number[] = [];
  pa: number[] = [];
  pb: number[] = [];
  inn: number[] = [];
  get count() {
    return this.pos.length / 3;
  }
}

export function buildCatMesh(
  anat: Anatomy,
  P: Proportions,
  J: Record<string, V3>,
  canonJ: Record<string, V3>,
  q: Quality,
): CatMeshData {
  const t0 = performance.now();
  const b = new Builder();
  const pos = b.pos;
  const hs = anat.head.hs;
  const hinge = J.jaw;
  // 프리미티브 묶음 하나를 닫힌 표면 하나로 만든다. 묶음끼리는 합쳐지지 않고 따로 떨어진 폴리곤이 된다
  const addSurface = (prims: Prim[], q: Quality, jawFlag: number, other: Prim[]) => {
  const nPrims = prims.length;
  const v0 = b.count;

  // ---- 격자 범위 (머리 주변은 촘촘하게) ----
  let maxX = 0, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
  let hMaxX = 0, hMinY = 1e9, hMaxY = -1e9, hMinZ = 1e9, hMaxZ = -1e9;
  for (const p of prims) {
    if (p.sub) continue;
    maxX = Math.max(maxX, p.bx + p.br);
    minY = Math.min(minY, p.by - p.br); maxY = Math.max(maxY, p.by + p.br);
    minZ = Math.min(minZ, p.bz - p.br); maxZ = Math.max(maxZ, p.bz + p.br);
    if (HEAD_GROUP.has(p.bone)) {
      hMaxX = Math.max(hMaxX, p.bx + p.br);
      hMinY = Math.min(hMinY, p.by - p.br); hMaxY = Math.max(hMaxY, p.by + p.br);
      hMinZ = Math.min(hMinZ, p.bz - p.br); hMaxZ = Math.max(hMaxZ, p.bz + p.br);
    }
  }
  const pad = q.coarse * 2.5;
  const xh = axis(0, maxX + pad, q.coarse, -1, hMaxX, q.fine);
  const nxh = xh.length;
  const nx = nxh * 2 - 1;
  const ic = nxh - 1;
  const xs = new Float64Array(nx);
  for (let i = 0; i < nxh; i++) {
    xs[ic + i] = xh[i];
    xs[ic - i] = -xh[i];
  }
  const ys = axis(minY - pad, maxY + pad, q.coarse, hMinY, hMaxY, q.fine);
  const zs = axis(minZ - pad, maxZ + pad, q.coarse, hMinZ, hMaxZ, q.fine);
  const ny = ys.length, nz = zs.length;
  const sxy = nx * ny;

  // ---- 필드 샘플링 (x ≥ 0 절반만 계산 후 미러) ----
  const field = new Float32Array(nx * ny * nz);
  const active: Prim[] = new Array(nPrims);
  for (let k = 0; k < nz; k++) {
    const z = zs[k];
    let na = 0;
    for (const p of prims) {
      if (Math.abs(z - p.bz) < p.br + p.k * 1.5 + 0.004) active[na++] = p;
    }
    for (let j = 0; j < ny; j++) {
      const y = ys[j];
      const row = nx * (j + ny * k);
      for (let i = 0; i < nxh; i++) {
        const d = na === 0 ? 1 : Math.min(1, evalSdf(active, na, xh[i], y, z));
        field[row + ic + i] = d;
        field[row + ic - i] = d;
      }
    }
  }

  // ---- surface nets ----
  const cnx = nx - 1, cny = ny - 1, cnz = nz - 1;
  const cellVert = new Int32Array(cnx * cny * cnz).fill(-1);
  const v = new Float64Array(8);
  for (let k = 0; k < cnz; k++) {
    for (let j = 0; j < cny; j++) {
      for (let i = 0; i < cnx; i++) {
        const base = i + nx * (j + ny * k);
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const val = field[base + (c & 1) + nx * ((c >> 1) & 1) + sxy * ((c >> 2) & 1)];
          v[c] = val;
          if (val < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (const [ea, eb] of EDGES) {
          if (((mask >> ea) & 1) === ((mask >> eb) & 1)) continue;
          const t = v[ea] / (v[ea] - v[eb]);
          sx += lerp(xs[i + (ea & 1)], xs[i + (eb & 1)], t);
          sy += lerp(ys[j + ((ea >> 1) & 1)], ys[j + ((eb >> 1) & 1)], t);
          sz += lerp(zs[k + ((ea >> 2) & 1)], zs[k + ((eb >> 2) & 1)], t);
          n++;
        }
        cellVert[i + cnx * (j + cny * k)] = pos.length / 3;
        pos.push(sx / n, sy / n, sz / n);
      }
    }
  }
  const cv = (i: number, j: number, k: number) => cellVert[i + cnx * (j + cny * k)];
  const quad = (a: number, b1: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b1 < 0 || c < 0 || d < 0) return;
    if (flip) {
      const t = b1;
      b1 = d;
      d = t;
    }
    // 짧은 대각선으로 분할
    const d1 = dist2(pos, a, c), d2 = dist2(pos, b1, d);
    if (d1 <= d2) b.idx.push(a, b1, c, a, c, d);
    else b.idx.push(a, b1, d, b1, c, d);
  };
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const id = i + nx * (j + ny * k);
        const f0 = field[id] < 0;
        if (f0 !== field[id + 1] < 0) quad(cv(i, j - 1, k - 1), cv(i, j, k - 1), cv(i, j, k), cv(i, j - 1, k), !f0);
        if (f0 !== field[id + nx] < 0) quad(cv(i - 1, j, k - 1), cv(i - 1, j, k), cv(i, j, k), cv(i, j, k - 1), !f0);
        if (f0 !== field[id + sxy] < 0) quad(cv(i - 1, j - 1, k), cv(i, j - 1, k), cv(i, j, k), cv(i - 1, j, k), !f0);
      }
    }
  }

  // ---- 정점 속성: 노멀, 스킨 가중치, 부위 마스크 ----
  const nBody = b.count;
  const nBones = BONE_DEFS.length;
  const acc = new Float64Array(nBones);
  const dist = new Float64Array(nPrims);
  const distOpp = new Float64Array(nPrims);
  const parts = new Float64Array(4);
  const SIGMA = 0.006;
  const eps = 0.0007;
  const NK = 0.007 * hs; // 묶음 사이 노멀을 섞는 폭
  const eyePrims: Prim[] = [];
  for (const p of prims) {
    // 눈 홈과 입 골은 안쪽을 어둡게 칠하고 털을 없앤다 (같은 마스크를 쓴다)
    if (p.tag === 'eye') eyePrims.push(p);
  }
  for (let vi = v0; vi < nBody; vi++) {
    const x = pos[vi * 3], y = pos[vi * 3 + 1], z = pos[vi * 3 + 2];
    const ax = Math.abs(x);
    // 노멀 = SDF 기울기
    // 다른 묶음(머리 ↔ 아래턱)과 맞닿는 곳에서는 두 표면을 매끈하게 합친 필드의 기울기를 쓴다.
    // 폴리곤은 떨어져 있어도 명암이 이어져서 경계가 따로 논 것처럼 보이지 않는다
    const dOther = other.length > 0 ? evalSdf(other, other.length, ax, y, z) : 1;
    const near = Math.abs(dOther) < NK * 2;
    const f = near
      ? (px: number, py: number, pz: number) => {
          const a = evalSdf(prims, nPrims, px, py, pz), c = evalSdf(other, other.length, px, py, pz);
          const h = Math.max(NK - Math.abs(a - c), 0) / NK;
          return Math.min(a, c) - h * h * NK * 0.25;
        }
      : (px: number, py: number, pz: number) => evalSdf(prims, nPrims, px, py, pz);
    let gx = f(ax + eps, y, z) - f(Math.max(0, ax - eps), y, z);
    const gy = f(ax, y + eps, z) - f(ax, y - eps, z);
    const gz = f(ax, y, z + eps) - f(ax, y, z - eps);
    if (ax < eps) gx *= ax / eps; // 중심선에서는 좌우 성분이 0
    if (x < 0) gx = -gx;
    const gl = Math.hypot(gx, gy, gz) || 1;
    b.nrm.push(gx / gl, gy / gl, gz / gl);
    // 입 안쪽 면: 상대 묶음 속에 묻힌 깊이. 아래턱은 위를 보는 면(혀 쪽), 머리는 아래·앞을 보는 면(입천장)만 해당한다.
    // 아래턱 밑면까지 칠하면 입을 벌렸을 때 턱 밑이 분홍으로 드러난다
    const ny = gy / gl;
    const facing = jawFlag ? smooth((ny + 0.05) / 0.4) : smooth((0.55 - ny) / 0.5);
    // 아래턱 뒤쪽은 머리 속에 묻혀 있다가 벌릴 때 머리 밑면을 뚫고 내려온다. 턱이 지나간 뒤의 머리 밑면은 입 안(입천장과 턱 사이)이다
    let openAt = NEVER;
    if (!jawFlag && other.length > 0 && dOther < 0.03 * hs) {
      const ry = y - hinge[1], rz = z - hinge[2];
      for (let s = 1; s <= 12; s++) {
        const a = s * 0.065;
        const ca = Math.cos(a), sa = Math.sin(a);
        // 턱을 a 만큼 돌린 것 = 이 점을 턱 기준으로 -a 만큼 돌린 것
        if (evalSdf(other, other.length, ax, hinge[1] + ry * ca + rz * sa, hinge[2] - ry * sa + rz * ca) < 0.0004 * hs) {
          openAt = a;
          break;
        }
      }
    }
    b.inn.push(dOther < 0 ? Math.min(1, -dOther / (0.003 * hs)) * facing : 0, openAt);

    let dmin = 1e9;
    for (let i = 0; i < nPrims; i++) {
      const p = prims[i];
      if (p.sub) continue;
      const d = primDist(p, ax, y, z);
      dist[i] = d;
      if (d < dmin) dmin = d;
      if (p.lateral) distOpp[i] = primDist(p, -ax, y, z);
    }
    acc.fill(0);
    parts.fill(0);
    let total = 0;
    const neg = x < 0;
    for (let i = 0; i < nPrims; i++) {
      const p = prims[i];
      if (p.sub) continue;
      const e = (dist[i] - dmin) / SIGMA;
      if (e < 9) {
        const w = Math.exp(-e);
        acc[neg ? BONE_MIRROR[p.bone] : p.bone] += w;
        if (p.part >= 0) parts[p.part] += w;
        total += w;
      }
      if (p.lateral) {
        const e2 = (distOpp[i] - dmin) / SIGMA;
        if (e2 < 9) {
          const w = Math.exp(-e2);
          acc[neg ? p.bone : BONE_MIRROR[p.bone]] += w;
          if (p.part >= 0) parts[p.part] += w;
          total += w;
        }
      }
    }
    pushTop4(b, acc);
    b.pa.push(parts[0] / total, parts[1] / total, parts[2] / total, parts[3] / total);
    let de = 1e9;
    for (const p of eyePrims) de = Math.min(de, primDist(p, ax, y, z));
    // 눈 구멍 가장자리까지의 거리를 0..1 로 저장한다 (1 = 구멍 안/가장자리, 0 = 6mm 이상 떨어짐). 테두리 두께는 셰이더에서 정한다
    const rim = Math.min(1, Math.max(0, 1 - de / (0.006 * hs)));
    b.pb.push(0, 0, jawFlag, rim);
  }

  };
  addSurface(anat.prims, q, 0, anat.lip);
  // 아랫입은 작고 모양이 중요해서 더 촘촘한 격자로 만든다
  if (anat.lip.length) addSurface(anat.lip, { coarse: q.fine * 0.7, fine: q.fine * 0.7 }, 1, anat.prims);

  // ---- 귀 ----
  const earIndexStart = b.idx.length;
  const earTipAxis = buildEar(b, anat, P, 1);
  buildEar(b, anat, P, -1);

  // ---- 표준 체형 좌표 + 스케일 ----
  const n = b.count;
  const canon = new Float32Array(n * 3);
  const names = BONE_DEFS.map(([nm]) => nm);
  for (let vi = 0; vi < n; vi++) {
    let cx = 0, cy = 0, cz = 0;
    for (let s = 0; s < 4; s++) {
      const w = b.sw[vi * 4 + s];
      if (w === 0) continue;
      const bi = b.si[vi * 4 + s];
      const jc = canonJ[names[bi]], jj = J[names[bi]];
      const sc = HEAD_GROUP.has(bi) ? 1 / hs : 1;
      cx += w * (jc[0] + (b.pos[vi * 3] - jj[0]) * sc);
      cy += w * (jc[1] + (b.pos[vi * 3 + 1] - jj[1]) * sc);
      cz += w * (jc[2] + (b.pos[vi * 3 + 2] - jj[2]) * sc);
    }
    canon[vi * 3] = cx; canon[vi * 3 + 1] = cy; canon[vi * 3 + 2] = cz;
  }
  const positions = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) positions[i] = b.pos[i] * P.scale;

  return {
    earIndexStart,
    earTipAxis,
    positions,
    normals: Float32Array.from(b.nrm),
    indices: Uint32Array.from(b.idx),
    skinIndex: Uint16Array.from(b.si),
    skinWeight: Float32Array.from(b.sw),
    canon,
    partA: Float32Array.from(b.pa),
    partB: Float32Array.from(b.pb),
    inner: Float32Array.from(b.inn),
    buildMs: performance.now() - t0,
  };
}

function dist2(pos: number[], a: number, b: number): number {
  const dx = pos[a * 3] - pos[b * 3], dy = pos[a * 3 + 1] - pos[b * 3 + 1], dz = pos[a * 3 + 2] - pos[b * 3 + 2];
  return dx * dx + dy * dy + dz * dz;
}

function pushTop4(b: Builder, acc: Float64Array) {
  const bi = [0, 0, 0, 0], bw = [0, 0, 0, 0];
  for (let i = 0; i < acc.length; i++) {
    const w = acc[i];
    if (w <= bw[3]) continue;
    let s = 3;
    while (s > 0 && bw[s - 1] < w) {
      bw[s] = bw[s - 1];
      bi[s] = bi[s - 1];
      s--;
    }
    bw[s] = w;
    bi[s] = i;
  }
  const t = bw[0] + bw[1] + bw[2] + bw[3] || 1;
  b.si.push(bi[0], bi[1], bi[2], bi[3]);
  b.sw.push(bw[0] / t, bw[1] / t, bw[2] / t, bw[3] / t);
}

// ---------- 귀: 두께가 있는 곡면 셸 ----------
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

function buildEar(b: Builder, anat: Anatomy, P: Proportions, sideSign: 1 | -1) {
  const L = anat.head;
  const hs = L.hs;
  const A = L.earAxis;
  const o0 = norm([Math.sin(0.4636 - T.earYaw), 0, Math.cos(0.4636 - T.earYaw)]); // 기본은 앞에서 바깥으로 약 27도
  const oa = dot(o0, A);
  const O = norm([o0[0] - A[0] * oa, o0[1] - A[1] * oa, o0[2] - A[2] * oa]); // 귀가 열린 방향
  const S = cross(A, O);
  const H = L.earH, rb = L.earRb, c = L.earC;
  const NU = 16, NV = 18;
  const v0 = 0.42;
  // 접힌 귀(폴드)는 앞·아래로 꺾여 이마를 덮고, 말린 귀(컬)는 뒤로 말린다
  const phi = P.earType === 'fold' ? 2.1 : P.earType === 'curl' ? -1.3 : 0;
  const pivot: V3 = [c[0] + A[0] * H * v0, c[1] + A[1] * H * v0, c[2] + A[2] * H * v0];

  // 끝이 넓은 귀(지수 < 1)는 폭이 끝에서 급하게 0 으로 모인다. 높이를 고르게 나누면 폭이 아직 넓을 때 끊겨서
  // 끝이 잘린 것처럼 보이므로, 끝으로 갈수록 줄을 촘촘히 놓아 폭이 고르게 줄어 둥글게 닫히게 한다
  const tipPow = 0.7 / Math.max(0.3, T.earTipW);
  const rowK = Math.max(1, 1 / tipPow);
  const vAt = (j: number) => 1 - Math.pow(1 - (j / NV) * 0.988, rowK);
  const pts: V3[] = [];
  for (let j = 0; j <= NV; j++) {
    const vv = vAt(j);
    const w = Math.pow(1 - vv, tipPow) * (1 + 0.14 * Math.sin(Math.PI * vv));
    const thMax = lerp(1.75, 1.15, vv);
    for (let i = 0; i <= NU; i++) {
      const th = lerp(-thMax, thMax, i / NU);
      const co = -Math.cos(th) * 0.62 * rb * w, si = Math.sin(th) * rb * w;
      // 바깥쪽(th > 0) 밑동은 머리 옆면을 타고 더 내려가 붙는다 (끝이 공중에 뜨지 않게)
      const so = Math.max(0, Math.sin(th));
      const up = H * vv - (0.012 + 0.016 * so * so * (1 - vv) * (1 - vv)) * hs;
      let p: V3 = [
        c[0] + A[0] * up + O[0] * co + S[0] * si,
        c[1] + A[1] * up + O[1] * co + S[1] * si,
        c[2] + A[2] * up + O[2] * co + S[2] * si,
      ];
      if (phi !== 0 && vv > v0) {
        // 접힌 귀/말린 귀: S 축을 중심으로 윗부분을 회전 (로드리게스)
        const ang = phi * smooth((vv - v0) / (1 - v0));
        const r: V3 = [p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]];
        const cs = Math.cos(ang), sn = Math.sin(ang);
        const kx = cross(S, r), kd = dot(S, r) * (1 - cs);
        p = [
          pivot[0] + r[0] * cs + kx[0] * sn + S[0] * kd,
          pivot[1] + r[1] * cs + kx[1] * sn + S[1] * kd,
          pivot[2] + r[2] * cs + kx[2] * sn + S[2] * kd,
        ];
      }
      pts.push(p);
    }
  }
  const at = (i: number, j: number) => pts[j * (NU + 1) + i];
  const nrm: V3[] = [];
  for (let j = 0; j <= NV; j++) {
    for (let i = 0; i <= NU; i++) {
      const a = at(Math.max(0, i - 1), j), b2 = at(Math.min(NU, i + 1), j);
      const d = at(i, Math.max(0, j - 1)), e = at(i, Math.min(NV, j + 1));
      nrm.push(norm(cross([b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]], [e[0] - d[0], e[1] - d[1], e[2] - d[2]])));
    }
  }
  // 바깥면 노멀이 뒤(-O)를 향하도록
  const ref = nrm[1 * (NU + 1) + NU / 2];
  const sgn = dot(ref, O) < 0 ? 1 : -1;
  const thick = 0.0017 * hs;
  const head = BONE_INDEX.head;
  const ear = BONE_INDEX[sideSign > 0 ? 'ear.L' : 'ear.R'];
  const tip = BONE_INDEX[sideSign > 0 ? 'earTip.L' : 'earTip.R'];
  const first = b.count;
  const stride = (NU + 1) * (NV + 1);
  for (let layer = 0; layer < 2; layer++) {
    for (let j = 0; j <= NV; j++) {
      const vv = vAt(j);
      const s = smooth((vv - 0.3) / 0.65);
      const hb = (1 - smooth(vv / 0.25)) * 0.6;
      for (let i = 0; i <= NU; i++) {
        const k = j * (NU + 1) + i;
        const nn: V3 = [nrm[k][0] * sgn, nrm[k][1] * sgn, nrm[k][2] * sgn];
        const p = pts[k];
        const off = layer === 0 ? 0 : -thick;
        b.pos.push((p[0] + nn[0] * off) * sideSign, p[1] + nn[1] * off, p[2] + nn[2] * off);
        const ns = layer === 0 ? 1 : -1;
        b.nrm.push(nn[0] * ns * sideSign, nn[1] * ns, nn[2] * ns);
        b.si.push(head, ear, tip, 0);
        b.sw.push(hb, (1 - hb) * (1 - s), (1 - hb) * s, 0);
        b.pa.push(0, 0, 1, 0);
        b.pb.push(1, layer, 0, 0);
        // 귀 안쪽 털(귀 속에서 자라 나오는 긴 털): 밑동과 가장자리, 특히 앞쪽(머리 가운데 쪽) 가장자리에 많다.
        // 둘째 값에 2 + 양(0..1)으로 담는다 (2 이상이면 입 안 표시와 겹치지 않는다)
        const edge = Math.abs((i / NU) * 2 - 1);
        // 가운데는 분홍 살이 보이게 성기다
        const inward = i / NU; // 0 = 안쪽(머리 가운데 쪽) 가장자리
        const tuft = layer === 1 ? (1 - smooth((vv - 0.3) / 0.6)) * (0.1 + 0.9 * edge * edge) * (1.2 - 0.55 * inward) : 0;
        const tipFur = smooth((vv - 0.65) / 0.32);
        b.inn.push(-tipFur, 2 + Math.min(1, tuft));
      }
    }
  }
  // 면 방향은 기준 노멀과 비교해 결정
  const P3 = (i: number): V3 => [b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]];
  const tri = (a: number, b1: number, c1: number, want: V3) => {
    const pa = P3(a), pb = P3(b1), pc = P3(c1);
    const gn = cross([pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]]);
    if (dot(gn, want) >= 0) b.idx.push(a, b1, c1);
    else b.idx.push(a, c1, b1);
  };
  const vid = (layer: number, i: number, j: number) => first + layer * stride + j * (NU + 1) + i;
  const N3 = (i: number): V3 => [b.nrm[i * 3], b.nrm[i * 3 + 1], b.nrm[i * 3 + 2]];
  for (let layer = 0; layer < 2; layer++) {
    for (let j = 0; j < NV; j++) {
      for (let i = 0; i < NU; i++) {
        const a = vid(layer, i, j), b1 = vid(layer, i + 1, j), c1 = vid(layer, i + 1, j + 1), d = vid(layer, i, j + 1);
        const want = N3(a);
        tri(a, b1, c1, want);
        tri(a, c1, d, want);
      }
    }
  }
  // 테두리(두께 면)
  const rim = (o1: number, o2: number, i1: number, i2: number, inner: number) => {
    const po = P3(o1), pi = P3(inner);
    const want: V3 = [po[0] - pi[0], po[1] - pi[1], po[2] - pi[2]];
    tri(o1, o2, i2, want);
    tri(o1, i2, i1, want);
  };
  for (let j = 0; j < NV; j++) {
    rim(vid(0, 0, j), vid(0, 0, j + 1), vid(1, 0, j), vid(1, 0, j + 1), vid(0, 1, j));
    rim(vid(0, NU, j), vid(0, NU, j + 1), vid(1, NU, j), vid(1, NU, j + 1), vid(0, NU - 1, j));
  }
  for (let i = 0; i < NU; i++) {
    rim(vid(0, i, NV), vid(0, i + 1, NV), vid(1, i, NV), vid(1, i + 1, NV), vid(0, i, NV - 1));
  }
  if (phi === 0) return A;
  // 가장자리 두 곳을 평균하면 한쪽 끝면의 옆 방향으로 기우는 것을 줄일 수 있다.
  const end = at(0, NV).map((value, k) => (value + at(NU, NV)[k]) * 0.5);
  const before = at(0, NV - 2).map((value, k) => (value + at(NU, NV - 2)[k]) * 0.5);
  return norm([end[0] - before[0], end[1] - before[1], end[2] - before[2]]);
}
