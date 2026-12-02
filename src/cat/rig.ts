// 비율(Proportions) 계산과 골격(joint) 배치.
// 좌표계: +Y 위, +Z 고양이 정면, +X 고양이의 왼쪽. 단위는 "성체 기준 미터".
// 모든 나이/체형이 같은 본 이름·계층을 공유하므로 회전 기반 애니메이션을 그대로 재사용할 수 있다.

import type { EarType, Genome } from './genome';

export type V3 = [number, number, number];

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
export const smooth = (t: number) => {
  t = clamp01(t);
  return t * t * (3 - 2 * t);
};

export const TAIL_BONES = 8;

const side = (defs: [string, string][]): [string, string][] => {
  const out: [string, string][] = [];
  for (const s of ['.L', '.R']) {
    for (const [n, p] of defs) out.push([n + s, p.includes('~') ? p.replace('~', s) : p]);
  }
  return out;
};

// [본 이름, 부모]
export const BONE_DEFS: [string, string | null][] = [
  ['root', null],
  ['hips', 'root'],
  ['spine1', 'hips'],
  ['spine2', 'spine1'],
  ['spine3', 'spine2'],
  ['chest', 'spine3'],
  ['neck1', 'chest'],
  ['neck2', 'neck1'],
  ['head', 'neck2'],
  ['jaw', 'head'],
  ...Array.from({ length: TAIL_BONES }, (_, i): [string, string] => [`tail${i + 1}`, i === 0 ? 'hips' : `tail${i}`]),
  ...side([
    ['ear', 'head'],
    ['earTip', 'ear~'],
    ['eye', 'head'],
    ['scapula', 'chest'],
    ['upperArm', 'scapula~'],
    ['forearm', 'upperArm~'],
    ['carpus', 'forearm~'],
    ['frontPaw', 'carpus~'],
    ['thigh', 'hips'],
    ['shin', 'thigh~'],
    ['hock', 'shin~'],
    ['hindPaw', 'hock~'],
  ]),
];

export const BONE_INDEX: Record<string, number> = {};
BONE_DEFS.forEach(([n], i) => (BONE_INDEX[n] = i));

export const BONE_MIRROR = new Int32Array(BONE_DEFS.length);
BONE_DEFS.forEach(([n], i) => {
  const m = n.endsWith('.L') ? n.slice(0, -2) + '.R' : n.endsWith('.R') ? n.slice(0, -2) + '.L' : n;
  BONE_MIRROR[i] = BONE_INDEX[m];
});

// 머리 크기(headScale)를 따르는 본들
export const HEAD_GROUP = new Set<number>(
  BONE_DEFS.map(([n], i) => (/^(head|jaw|ear|earTip|eye)/.test(n) ? i : -1)).filter((i) => i >= 0),
);

export interface Proportions {
  scale: number; // 전체 크기
  headScale: number; // 몸 대비 머리 크기
  legLength: number;
  bodyLength: number;
  neck: number;
  limb: number; // 다리 굵기
  girth: number; // 몸통 둘레
  belly: number; // 배 처짐/둥글기
  stance: number; // 다리 벌어짐
  muzzle: number; // 주둥이 길이 오프셋 (머리 단위 m)
  headShape: number;
  cheeks: number;
  eyeSize: number;
  eyeShape: number;
  eyeOpen: number;
  earSize: number;
  earSet: number;
  earType: EarType;
  tailLength: number;
  tailThick: number;
  fluff: number; // 털 부피 (m)
}

/** age: 0 = 생후 약 4주 새끼, 1 = 성체 */
export function computeProportions(g: Genome, age: number): Proportions {
  const a = smooth(age);
  const teen = Math.sin(Math.PI * clamp01(age)) ** 2; // 청소년기: 다리·귀가 먼저 자람
  return {
    scale: lerp(0.36, 1, a) * lerp(0.88, 1.14, g.size),
    headScale: lerp(1.7, 1.34, a),
    legLength: (lerp(0.88, 1.1, a) + 0.05 * teen) * lerp(0.9, 1.1, g.legLength) * (g.shortLegs ? 0.6 : 1),
    bodyLength: lerp(0.72, 0.85, a) * lerp(0.93, 1.09, g.bodyLength),
    neck: lerp(0.7, 1, a),
    limb: lerp(1.34, 1.1, a) * lerp(0.88, 1.18, g.build),
    girth: lerp(1.08, 1.06, a) * lerp(0.9, 1.13, g.build) * (1 + 0.16 * g.weight * a),
    belly: lerp(0.45, 0, a) + g.weight * 0.9 * lerp(0.3, 1, a),
    stance: lerp(0.94, 1.1, g.build),
    muzzle: lerp(-0.008, 0, a) + lerp(-0.006, 0.008, g.muzzle),
    headShape: g.headShape * lerp(0.3, 1, a),
    cheeks: g.cheeks * lerp(0.5, 1, a),
    eyeSize: lerp(1.2, 1, a) * lerp(0.9, 1.12, g.eyeSize),
    eyeShape: g.eyeShape * lerp(0.2, 1, a),
    eyeOpen: lerp(0.95, g.eyeOpen, a),
    earSize: (lerp(0.9, 1, a) + 0.1 * teen) * lerp(0.82, 1.25, g.earSize),
    earSet: g.earSet,
    earType: g.earType,
    tailLength: lerp(0.8, 1, a) * lerp(0.18, 1.12, g.tailLength),
    tailThick: lerp(1.12, 1, a) * lerp(0.85, 1.25, g.tailThickness),
    // 털 부피는 셸 퍼로 표현하므로 몸 자체는 속털만큼만 살짝 부풀린다
    fluff: (g.furLength * lerp(0.6, 1, a) + lerp(0.22, 0, a)) * 0.002,
  };
}

export interface HeadLayout {
  hs: number;
  C: V3; // 두개골 중심
  crx: number; // 두개골 반폭
  ml: number;
  eye: V3; // 안구 중심 (왼쪽, +X)
  eyeR: number; // 안구 반지름 (머리 단위)
  eyeSurfZ: number;
  earC: V3; // 귀 뿌리 중심 (왼쪽)
  earH: number;
  earRb: number;
  earAxis: V3;
}

const EX = 0.0142;
const EY = 0.004;

export function headLayout(P: Proportions, head: V3): HeadLayout {
  const hs = P.headScale;
  const C: V3 = [0, head[1] + hs * 0.01, head[2] + hs * 0.04];
  const crx = lerp(0.0425, 0.038, P.headShape);
  const zs = 0.047 * Math.sqrt(1 - (EX / crx) ** 2);
  const eyeR = 0.0112 * P.eyeSize;
  const tilt = lerp(0.4, 0.62, P.earSet);
  const al = Math.hypot(Math.sin(tilt), Math.cos(tilt), 0.1);
  return {
    hs,
    C,
    crx,
    ml: P.muzzle,
    eye: [hs * EX, C[1] + hs * EY, C[2] + hs * (zs - eyeR + 0.0015)],
    eyeR,
    eyeSurfZ: zs,
    earC: [hs * lerp(0.026, 0.032, P.earSet), C[1] + hs * 0.019, C[2] - hs * 0.004],
    earH: 0.049 * hs * P.earSize,
    earRb: 0.0245 * hs * lerp(1, P.earSize, 0.5),
    earAxis: [Math.sin(tilt) / al, Math.cos(tilt) / al, 0.1 / al],
  };
}

export const PAW_H = 0.014;

/** 모든 본의 관절 위치 (성체 기준 단위, 스케일 적용 전) */
export function computeJoints(P: Proportions): Record<string, V3> {
  const J: Record<string, V3> = {};
  const lift = 0.176 * (P.legLength - 1);
  const bl = P.bodyLength;
  const legY = (y: number) => PAW_H + (y - PAW_H) * P.legLength;
  const zF = 0.13 * (bl - 1);
  const zH = -0.17 * (bl - 1);

  J.root = [0, 0, 0];
  J.hips = [0, 0.25 + lift, -0.16 * bl];
  J.spine1 = [0, 0.258 + lift, -0.09 * bl];
  J.spine2 = [0, 0.262 + lift, -0.02 * bl];
  J.spine3 = [0, 0.262 + lift, 0.05 * bl];
  J.chest = [0, 0.256 + lift, 0.12 * bl];
  J.neck1 = [0, 0.25 + lift, 0.185 * bl];
  J.neck2 = [0, J.neck1[1] + 0.006 * P.neck, J.neck1[2] + 0.02 * P.neck];
  J.head = [0, J.neck2[1] + 0.006 * P.neck, J.neck2[2] + 0.018 * P.neck];

  const L = headLayout(P, J.head);
  J.jaw = [0, L.C[1] - L.hs * 0.022, L.C[2] - L.hs * 0.005];
  J['eye.L'] = L.eye;
  J['ear.L'] = L.earC;
  J['earTip.L'] = [
    L.earC[0] + L.earAxis[0] * L.earH * 0.5,
    L.earC[1] + L.earAxis[1] * L.earH * 0.5,
    L.earC[2] + L.earAxis[2] * L.earH * 0.5,
  ];

  // 꼬리: 뒤로 뻗으며 완만하게 처지고 끝이 살짝 들림
  const segLen = (0.29 * P.tailLength) / TAIL_BONES;
  let p: V3 = [0, 0.248 + lift, -0.16 * bl - 0.058];
  for (let i = 0; i < TAIL_BONES; i++) {
    J[`tail${i + 1}`] = p;
    const t = i / (TAIL_BONES - 1);
    const ang = lerp(-0.15, -0.75, smooth(t * 1.3)) + 0.7 * t * t * t;
    p = [0, p[1] + Math.sin(ang) * segLen, p[2] - Math.cos(ang) * segLen];
  }
  J.tailEnd = p;

  const st = P.stance;
  J['scapula.L'] = [0.03 * st, 0.262 + lift, 0.125 + zF];
  J['upperArm.L'] = [0.04 * st, legY(0.19), 0.165 + zF];
  J['forearm.L'] = [0.044 * st, legY(0.125), 0.118 + zF];
  J['carpus.L'] = [0.04 * st, legY(0.043), 0.128 + zF];
  J['frontPaw.L'] = [0.04 * st, PAW_H, 0.14 + zF];
  J['thigh.L'] = [0.038 * st, 0.215 + lift, -0.175 + zH];
  J['shin.L'] = [0.052 * st, legY(0.135), -0.118 + zH];
  J['hock.L'] = [0.044 * st, legY(0.07), -0.205 + zH];
  J['hindPaw.L'] = [0.045 * st, PAW_H, -0.178 + zH];

  for (const name of Object.keys(J)) {
    if (name.endsWith('.L')) {
      const v = J[name];
      J[name.slice(0, -2) + '.R'] = [-v[0], v[1], v[2]];
    }
  }
  return J;
}
