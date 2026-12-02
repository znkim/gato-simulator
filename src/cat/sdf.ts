// 부호 거리 함수(SDF) 프리미티브. 고양이 몸은 본에 태그된 타원체/둥근 원뿔의 smooth-union 으로 정의된다.
// 좌우 대칭: 모든 프리미티브는 +X 쪽만 정의하고 |x| 로 평가한다.

import type { V3 } from './rig';

export const PART_NONE = -1;
export const PART_LEG = 0;
export const PART_TAIL = 1;
export const PART_HEAD = 2;
export const PART_PAW = 3;

export interface Prim {
  kind: 0 | 1; // 0 타원체, 1 둥근 원뿔
  bone: number;
  part: number;
  k: number; // 블렌딩 반경
  sub: boolean; // true 면 깎아냄
  lateral: boolean; // 좌우 한 쌍으로 존재 (반대쪽 본 가중치 계산용)
  tag: string;
  // 타원체
  cx: number; cy: number; cz: number;
  rx: number; ry: number; rz: number;
  m: Float64Array | null; // world→local 회전 (3x3 행 우선)
  // 둥근 원뿔
  bax: number; bay: number; baz: number;
  l2: number; rr: number; a2: number; il2: number; r1: number; r2: number;
  // 경계 구
  bx: number; by: number; bz: number; br: number;
}

function blank(bone: number, part: number, k: number): Prim {
  return {
    kind: 0, bone, part, k, sub: false, lateral: false, tag: '',
    cx: 0, cy: 0, cz: 0, rx: 1, ry: 1, rz: 1, m: null,
    bax: 0, bay: 0, baz: 0, l2: 0, rr: 0, a2: 0, il2: 0, r1: 0, r2: 0,
    bx: 0, by: 0, bz: 0, br: 0,
  };
}

/** 회전: yaw(Y) · pitch(X) · roll(Z) 순서의 local→world. 저장은 그 전치(world→local). */
function rotInv(pitch: number, yaw: number, roll: number): Float64Array {
  const cx = Math.cos(pitch), sx = Math.sin(pitch);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cz = Math.cos(roll), sz = Math.sin(roll);
  // R = Ry * Rx * Rz
  const r00 = cy * cz + sy * sx * sz, r01 = -cy * sz + sy * sx * cz, r02 = sy * cx;
  const r10 = cx * sz, r11 = cx * cz, r12 = -sx;
  const r20 = -sy * cz + cy * sx * sz, r21 = sy * sz + cy * sx * cz, r22 = cy * cx;
  return new Float64Array([r00, r10, r20, r01, r11, r21, r02, r12, r22]);
}

export function ell(
  bone: number, part: number, c: V3, r: V3, k: number,
  rot?: { pitch?: number; yaw?: number; roll?: number },
): Prim {
  const p = blank(bone, part, k);
  p.kind = 0;
  p.cx = c[0]; p.cy = c[1]; p.cz = c[2];
  p.rx = r[0]; p.ry = r[1]; p.rz = r[2];
  if (rot) p.m = rotInv(rot.pitch ?? 0, rot.yaw ?? 0, rot.roll ?? 0);
  p.bx = c[0]; p.by = c[1]; p.bz = c[2];
  p.br = Math.max(r[0], r[1], r[2]);
  p.lateral = c[0] > 1e-6;
  return p;
}

export function cone(bone: number, part: number, a: V3, b: V3, r1: number, r2: number, k: number): Prim {
  const p = blank(bone, part, k);
  p.kind = 1;
  p.cx = a[0]; p.cy = a[1]; p.cz = a[2];
  p.bax = b[0] - a[0]; p.bay = b[1] - a[1]; p.baz = b[2] - a[2];
  p.l2 = Math.max(1e-12, p.bax * p.bax + p.bay * p.bay + p.baz * p.baz);
  p.rr = r1 - r2;
  p.a2 = p.l2 - p.rr * p.rr;
  p.il2 = 1 / p.l2;
  p.r1 = r1; p.r2 = r2;
  p.bx = (a[0] + b[0]) / 2; p.by = (a[1] + b[1]) / 2; p.bz = (a[2] + b[2]) / 2;
  p.br = Math.sqrt(p.l2) / 2 + Math.max(r1, r2);
  p.lateral = a[0] > 1e-6 || b[0] > 1e-6;
  return p;
}

export function primDist(p: Prim, x: number, y: number, z: number): number {
  let dx = x - p.cx, dy = y - p.cy, dz = z - p.cz;
  if (p.kind === 0) {
    const m = p.m;
    if (m) {
      const lx = m[0] * dx + m[1] * dy + m[2] * dz;
      const ly = m[3] * dx + m[4] * dy + m[5] * dz;
      const lz = m[6] * dx + m[7] * dy + m[8] * dz;
      dx = lx; dy = ly; dz = lz;
    }
    const ax = dx / p.rx, ay = dy / p.ry, az = dz / p.rz;
    const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
    const bx = ax / p.rx, by = ay / p.ry, bz = az / p.rz;
    const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
    if (k1 < 1e-9) return -Math.min(p.rx, p.ry, p.rz);
    return (k0 * (k0 - 1)) / k1;
  }
  // round cone (Inigo Quilez)
  const yy = dx * p.bax + dy * p.bay + dz * p.baz;
  const zz = yy - p.l2;
  const qx = dx * p.l2 - p.bax * yy, qy = dy * p.l2 - p.bay * yy, qz = dz * p.l2 - p.baz * yy;
  const x2 = qx * qx + qy * qy + qz * qz;
  const y2 = yy * yy * p.l2;
  const z2 = zz * zz * p.l2;
  const k = Math.sign(p.rr) * p.rr * p.rr * x2;
  if (Math.sign(zz) * p.a2 * z2 > k) return Math.sqrt(x2 + z2) * p.il2 - p.r2;
  if (Math.sign(yy) * p.a2 * y2 < k) return Math.sqrt(x2 + y2) * p.il2 - p.r1;
  return (Math.sqrt(x2 * p.a2 * p.il2) + yy * p.rr) * p.il2 - p.r1;
}

/** 프리미티브 목록(앞쪽 n개)의 합성 거리. add 프리미티브가 sub 보다 먼저 와야 한다. */
export function evalSdf(prims: Prim[], n: number, x: number, y: number, z: number): number {
  if (x < 0) x = -x;
  let d = 1e9;
  for (let i = 0; i < n; i++) {
    const p = prims[i];
    if (p.sub) {
      const di = -primDist(p, x, y, z);
      const h = Math.max(p.k - Math.abs(d - di), 0) / p.k;
      d = Math.max(d, di) + h * h * p.k * 0.25;
      continue;
    }
    const t = p.br + d + p.k;
    if (t < 0) continue;
    const dx = x - p.bx, dy = y - p.by, dz = z - p.bz;
    if (dx * dx + dy * dy + dz * dz > t * t) continue;
    const di = primDist(p, x, y, z);
    const h = Math.max(p.k - Math.abs(d - di), 0) / p.k;
    d = Math.min(d, di) - h * h * p.k * 0.25;
  }
  return d;
}
