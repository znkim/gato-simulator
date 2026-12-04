// 비율(Proportions) 계산과 골격(joint) 배치.
// 좌표계: +Y 위, +Z 고양이 정면, +X 고양이의 왼쪽. 단위는 "성체 기준 미터".
// 모든 나이/체형이 같은 본 이름·계층을 공유하므로 회전 기반 애니메이션을 그대로 재사용할 수 있다.

import type { EarType, Genome } from './genome';
import { tune } from './tune';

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
    headScale: lerp(1.62, 1.25, a) * tune.headSize,
    legLength: (lerp(0.88, 1.1, a) + 0.05 * teen) * lerp(0.9, 1.1, g.legLength) * (g.shortLegs ? 0.6 : 1),
    bodyLength: lerp(0.7, 0.82, a) * lerp(0.93, 1.09, g.bodyLength) * 1.05 * tune.spineLen, // 1.05: 참고 GLB 와 옆모습을 겹쳐 맞춘 값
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
  ex: number; // 눈 중심 x (머리 단위)
  ey: number; // 눈 중심 y (두개골 중심 기준, 머리 단위)
  eye: V3; // 안구 중심 (왼쪽, +X)
  eyeR: number; // 안구 반지름 (머리 단위)
  eyeSurfZ: number;
  earC: V3; // 귀 뿌리 중심 (왼쪽)
  earH: number;
  earRb: number;
  earAxis: V3;
}

const EX = 0.0152;
const EY = 0.001;

export function headLayout(P: Proportions, head: V3): HeadLayout {
  const hs = P.headScale;
  const C: V3 = [0, head[1] + hs * 0.01, head[2] + hs * 0.04];
  const crx = lerp(0.047, 0.042, P.headShape) * tune.headW;
  const ex = EX * tune.eyeGap;
  const ey = EY + tune.eyeY;
  const zs = 0.04 * tune.headL * Math.sqrt(Math.max(0.05, 1 - (ex / crx) ** 2));
  // 눈 홈을 키우면 눈알도 같이 키워야 빈틈이 안 생긴다
  const eyeR = 0.012 * P.eyeSize * Math.max(1, tune.eyeW, tune.eyeH);
  const tilt = lerp(0.26, 0.42, P.earSet) + tune.earTilt;
  const al = Math.hypot(Math.sin(tilt), Math.cos(tilt), 0.1);
  // 귀 뿌리는 두개골 표면을 따라간다: 머리 폭·높이를 바꿔도 귀가 뜨거나 파묻히지 않게
  const earX = Math.min((lerp(0.028, 0.034, P.earSet) + tune.earX) * tune.headW, crx * 0.9);
  const earZ = -0.004 + tune.earZ;
  const skullY = 0.04 * tune.headH * Math.sqrt(Math.max(0.02, 1 - (earX / crx) ** 2 - (earZ / (0.04 * tune.headL)) ** 2));
  const earY = skullY - 0.0067 + tune.earY;
  return {
    hs,
    C,
    crx,
    ex,
    ey,
    ml: P.muzzle,
    // 눈알은 눈 홈 바깥 꼬리까지 채우도록 중심을 살짝 바깥에 둔다
    eye: [hs * (ex + 0.0005), C[1] + hs * ey, C[2] + hs * (zs - eyeR + tune.eyeDepth - 0.0011 * tune.orbit)], // 안와가 깊어지면 눈알도 같이 들어간다
    eyeR,
    eyeSurfZ: zs,
    earC: [hs * earX, C[1] + hs * earY, C[2] + hs * earZ],
    earH: 0.05 * hs * P.earSize * tune.earH,
    earRb: 0.027 * hs * lerp(1, P.earSize, 0.5) * tune.earW,
    earAxis: [Math.sin(tilt) / al, Math.cos(tilt) / al, 0.1 / al],
  };
}

/** 눈 홈(아몬드형)의 치수. 머리 단위. anatomy(형상)와 coatMaterial(눈 테두리)이 같이 쓴다 */
export function eyeShapeParams(P: Proportions) {
  const es = P.eyeSize;
  const ew = 0.0078 * es * tune.eyeW;
  const eh = lerp(0.0079, 0.0064, P.eyeShape) * es * tune.eyeH;
  const roll = lerp(0.08, 0.3, P.eyeShape) + tune.eyeTilt;
  return {
    es, ew, eh, roll,
    // 눈매 (es 를 곱한 값, 머리 단위): 눈구석 길이만큼 양 끝이 길어지고 뾰족해진다
    wi: ew + 0.0022 * es * tune.eyeInner,
    wo: ew + 0.0016 * es * tune.eyeOuter,
    hu: eh * 0.95 * tune.lidUp,
    hl: eh * 1.05 * tune.lidLow,
    pi: 0.5 + 0.3 * Math.min(tune.eyeInner, 1.6),
    po: 0.5 + 0.3 * Math.min(tune.eyeOuter, 1.6),
    peak: tune.lidPeak,
    drop: eh * 0.36 * tune.canthus,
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
  // 척추: 골반 높이 · 가슴 높이 · 등 굽음을 조정값으로 얹는다
  const hy = tune.hipY, cy = tune.chestY, ar = tune.spineArch;
  J.hips = [0, 0.25 + lift + hy, -0.16 * bl];
  J.spine1 = [0, 0.258 + lift + hy * 0.7 + cy * 0.1 + ar * 0.6, -0.09 * bl];
  J.spine2 = [0, 0.262 + lift + hy * 0.4 + cy * 0.4 + ar, -0.02 * bl];
  J.spine3 = [0, 0.262 + lift + hy * 0.1 + cy * 0.7 + ar * 0.6, 0.05 * bl];
  J.chest = [0, 0.256 + lift + cy, 0.12 * bl];
  // 목(경추): 밑동 위치, 마디 길이, 각도
  J.neck1 = [0, 0.25 + lift + cy + tune.neckBaseY, 0.174 * bl + tune.neckBaseZ];
  // 목이 길고 앞으로 빠지면 거북목처럼 보인다 (2026-12-04 사용자 지적). 마디를 짧게 하고 밑동을 뒤로 당겨 머리가 어깨 위쪽에 얹히게 한다
  const nLen = 0.03 * P.neck * tune.neckLen;
  const nAng = 0.66 - tune.neckTilt;
  const ny = Math.sin(nAng) * nLen, nz = Math.cos(nAng) * nLen;
  J.neck2 = [0, J.neck1[1] + ny, J.neck1[2] + nz];
  J.head = [0, J.neck2[1] + ny + tune.headY, J.neck2[2] + nz + tune.headZ];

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
    const ang = lerp(-1.05, -1.42, smooth(t * 1.3)) + 1.15 * t * t * t;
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
  J['shin.L'] = [0.052 * st, legY(0.135), -0.148 + zH];
  J['hock.L'] = [0.044 * st, legY(0.078), -0.228 + zH];
  J['hindPaw.L'] = [0.045 * st, PAW_H, -0.2 + zH];

  for (const name of Object.keys(J)) {
    if (name.endsWith('.L')) {
      const v = J[name];
      J[name.slice(0, -2) + '.R'] = [-v[0], v[1], v[2]];
    }
  }
  return J;
}
