// 입 안: 혀와 이빨. 머리·아래턱의 SDF 표면을 직접 재서 그 위에 얹는다 (조정값이 바뀌어도 따라간다).
// 입을 닫으면 혀·아랫니는 머리 속에, 윗니는 아래턱 속에 묻혀 보이지 않고, 턱(jaw 본)을 돌리면 드러난다.
// three.js 에 의존하지 않는 순수 계산. 좌표는 buildAnatomy 와 같은 rest 좌표(성체 기준 m, 스케일 적용 전)다.

import type { Anatomy } from './anatomy';
import type { V3 } from './rig';
import { evalSdf, type Prim } from './sdf';
import { tune as T } from './tune';

export interface MouthPart {
  positions: number[];
  indices: number[];
}
export interface MouthData {
  tongue: MouthPart; // jaw 본
  lowerTeeth: MouthPart; // jaw 본
  upperTeeth: MouthPart; // head 본
}

/** (x, z) 에서 y 를 from → to 로 훑어 처음 만나는 표면 높이. 없으면 null */
function surfaceY(prims: Prim[], x: number, z: number, from: number, to: number): number | null {
  const N = 40;
  let prev = from;
  if (evalSdf(prims, prims.length, x, prev, z) < 0) return null; // 출발점이 이미 속이다
  for (let i = 1; i <= N; i++) {
    const y = from + ((to - from) * i) / N;
    if (evalSdf(prims, prims.length, x, y, z) < 0) {
      let a = prev, b = y;
      for (let k = 0; k < 12; k++) {
        const m = (a + b) / 2;
        if (evalSdf(prims, prims.length, x, m, z) < 0) b = m;
        else a = m;
      }
      return (a + b) / 2;
    }
    prev = y;
  }
  return null;
}

/** 뿌리 base 에서 dir 방향으로 뻗는 송곳니 모양(끝이 둥글게 모이는 뿔) */
function addTooth(out: MouthPart, base: V3, dir: V3, len: number, r: number, squash = 1) {
  const SEG = 8, RINGS = 5;
  const dl = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  const d: V3 = [dir[0] / dl, dir[1] / dl, dir[2] / dl];
  // dir 에 수직인 두 축 (u 는 좌우, v 는 앞뒤에 가깝게)
  let u: V3 = [1, 0, 0];
  const ud = u[0] * d[0] + u[1] * d[1] + u[2] * d[2];
  u = [u[0] - d[0] * ud, u[1] - d[1] * ud, u[2] - d[2] * ud];
  const ul = Math.hypot(u[0], u[1], u[2]) || 1;
  u = [u[0] / ul, u[1] / ul, u[2] / ul];
  const v: V3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  const first = out.positions.length / 3;
  for (let j = 0; j < RINGS; j++) {
    const t = j / RINGS;
    const rad = r * Math.pow(1 - t, 0.62);
    for (let i = 0; i < SEG; i++) {
      const a = (i / SEG) * Math.PI * 2;
      const cu = Math.cos(a) * rad, cv = Math.sin(a) * rad * squash;
      out.positions.push(base[0] + d[0] * len * t + u[0] * cu + v[0] * cv, base[1] + d[1] * len * t + u[1] * cu + v[1] * cv, base[2] + d[2] * len * t + u[2] * cu + v[2] * cv);
    }
  }
  const tip = out.positions.length / 3;
  out.positions.push(base[0] + d[0] * len, base[1] + d[1] * len, base[2] + d[2] * len);
  for (let j = 0; j < RINGS - 1; j++) {
    for (let i = 0; i < SEG; i++) {
      const a = first + j * SEG + i, b = first + j * SEG + ((i + 1) % SEG);
      out.indices.push(a, b, b + SEG, a, b + SEG, a + SEG);
    }
  }
  const last = first + (RINGS - 1) * SEG;
  for (let i = 0; i < SEG; i++) out.indices.push(last + i, last + ((i + 1) % SEG), tip);
}

export function buildMouth(anat: Anatomy): MouthData {
  const tongue: MouthPart = { positions: [], indices: [] };
  const lowerTeeth: MouthPart = { positions: [], indices: [] };
  const upperTeeth: MouthPart = { positions: [], indices: [] };
  const out: MouthData = { tongue, lowerTeeth, upperTeeth };
  const L = anat.head;
  const hs = L.hs, C = L.C;
  const head = anat.prims, jaw = anat.lip;
  if (!jaw.length) return out;
  const zAt = (z: number) => C[2] + z * hs;
  const yAt = (y: number) => C[1] + y * hs;
  // 아래턱 윗면 / 머리(윗입술·주둥이) 밑면
  const jawTop = (x: number, z: number) => surfaceY(jaw, x, z, yAt(-0.004), yAt(-0.05));
  const headBottom = (x: number, z: number) => surfaceY(head, x, z, yAt(-0.042), yAt(-0.004));
  const inHead = (p: V3) => evalSdf(head, head.length, p[0], p[1], p[2]);
  const inJaw = (p: V3) => evalSdf(jaw, jaw.length, p[0], p[1], p[2]);

  // 아래턱 앞 끝(가운데 선에서 윗면이 끊기는 곳)을 찾는다
  let zTip = 0.02;
  for (let z = 0.02; z < 0.07; z += 0.001) {
    if (jawTop(0, zAt(z)) === null) break;
    zTip = z;
  }
  const mz = L.ml + T.muzzleZ; // 주둥이를 앞뒤로 옮기면 입 안도 따라간다

  // ---------- 혀: 아래턱 윗면을 따라 얹은 얇은 둔덕 ----------
  {
    const z1 = zTip - 0.0062; // 혀끝: 아랫니 뒤
    const z0 = Math.min(0.006 + mz * 0.3, z1 - 0.02); // 혀뿌리: 목구멍 쪽
    const NZ = 22, NX = 12; // NX: 한쪽 절반
    const under: number[] = [];
    const halfW = (t: number) => 0.0058 * Math.pow(Math.max(0, 1 - Math.pow(t, 3.2)), 0.5) * (0.82 + 0.18 * t); // t = 0 뿌리 .. 1 끝
    for (let j = 0; j <= NZ; j++) {
      const t = j / NZ;
      const z = zAt(z0 + (z1 - z0) * t);
      // 아래턱이 그 폭을 받쳐 주는지 확인하고, 모자라면 혀를 좁힌다
      let w = halfW(t) * hs;
      for (let k = 0; k < 6 && w > 0.0004 && jawTop(w, z) === null; k++) w *= 0.8;
      const yc = jawTop(0, z);
      const rise = 0.0021 * hs * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95)) ** 0.6; // 가운데가 도톰하고 끝은 얇다
      for (let i = -NX; i <= NX; i++) {
        const s = i / NX; // -1..1
        const x = s * w;
        const base = jawTop(Math.abs(x), z) ?? yc ?? yAt(-0.03);
        const dome = Math.pow(Math.max(0, 1 - s * s), 0.55);
        const groove = 0.00042 * hs * Math.exp(-(s * s) / 0.02) * (1 - t * 0.5); // 가운데 세로 골
        // 가장자리는 턱 속으로 살짝 묻어 틈이 보이지 않게 한다
        const top = base + rise * dome - groove - 0.0005 * hs * (1 - dome);
        tongue.positions.push(x, top, z);
        // 밑면: 내밀었을 때 종잇장처럼 보이지 않게 두께를 준다 (평소에는 턱 속에 묻혀 있다)
        under.push(x, Math.min(top, base - 0.0005 * hs) - 0.0011 * hs * dome * Math.min(1, (1 - t) * 6 + 0.25), z);
      }
    }
    const W = NX * 2 + 1;
    for (let j = 0; j < NZ; j++) {
      for (let i = 0; i < W - 1; i++) {
        const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
        tongue.indices.push(a, c, b, b, c, d); // 위(+Y)를 향하는 면
        const o = (NZ + 1) * W;
        tongue.indices.push(o + a, o + b, o + c, o + b, o + d, o + c); // 밑면
      }
    }
    tongue.positions.push(...under);
  }

  // ---------- 이빨 ----------
  // 길이는 닫았을 때 끝이 반대쪽 살 속에 묻히는 한도에서 정한다 (입술 밖으로 삐져나오지 않게)
  const fit = (base: V3, dir: V3, len: number, hidden: (p: V3) => number): number => {
    let l = len;
    for (let k = 0; k < 8; k++) {
      const tip: V3 = [base[0] + dir[0] * l, base[1] + dir[1] * l, base[2] + dir[2] * l];
      if (hidden(tip) < -0.0004 * hs) break;
      l *= 0.82;
    }
    return l;
  };
  const tooth = (part: MouthPart, upper: boolean, x: number, z: number, len: number, r: number, lean: V3, squash = 1) => {
    const zw = zAt(z);
    const y = upper ? headBottom(x * hs, zw) : jawTop(x * hs, zw);
    if (y === null) return;
    const sgn = upper ? -1 : 1;
    const dir: V3 = [lean[0], sgn, lean[2]];
    const dl = Math.hypot(dir[0], dir[1], dir[2]);
    const d: V3 = [dir[0] / dl, dir[1] / dl, dir[2] / dl];
    // 뿌리는 살 속에 조금 묻는다
    const base: V3 = [x * hs, y - sgn * 0.0009 * hs, zw];
    const l = fit(base, d, (len + 0.0009) * hs, upper ? inJaw : inHead);
    if (l < 0.0016 * hs) return; // 숨길 자리가 없으면 만들지 않는다
    for (const s of [1, -1]) {
      addTooth(part, [base[0] * s, base[1], base[2]], [d[0] * s, d[1], d[2]], l, r * hs, squash);
      if (x === 0) break;
    }
  };
  // 아래 송곳니는 위 송곳니 앞·안쪽에 맞물린다
  const zc = zTip - 0.0052;
  tooth(upperTeeth, true, 0.0058, zc - 0.0022, 0.0048, 0.00125, [0.06, 0, 0.1]);
  tooth(lowerTeeth, false, 0.0043, zc + 0.0006, 0.0026, 0.00095, [0.1, 0, -0.06]);
  // 앞니: 송곳니 사이에 작게 한 줄
  for (const x of [0.0008, 0.0024]) {
    tooth(upperTeeth, true, x, zc + 0.0022 - x * 0.18, 0.0011, 0.00072, [0, 0, 0.05], 0.7);
    tooth(lowerTeeth, false, x * 0.86, zc + 0.0026 - x * 0.2, 0.0008, 0.00062, [0, 0, 0.05], 0.7);
  }
  // 어금니: 입꼬리 쪽에 낮은 삼각 이 두 개씩
  for (const [x, dz, len] of [[0.0072, -0.009, 0.002], [0.0078, -0.0135, 0.0017]] as const) {
    tooth(upperTeeth, true, x, zc + dz, len, 0.0011, [0, 0, 0], 0.75);
    tooth(lowerTeeth, false, x - 0.0018, zc + dz + 0.001, len * 0.6, 0.001, [0, 0, 0], 0.75);
  }
  return out;
}
