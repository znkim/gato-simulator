// 리깅 검증용 절차적 애니메이션/자세. 본 회전만 사용하므로 나이/체형과 무관하게 동작한다.
// 회전 규칙: 본은 rest 에서 월드 축 정렬. rotation.x 양수 = 아래로 뻗은 다리가 뒤로 감(= 코가 아래로).
// 자세는 "월드 기준 목표 각도"로 적고, 부모 각도를 빼서 로컬 회전을 구한다. (같은 X축 회전은 더해진다)

import * as THREE from 'three';
import { PAW_H, TAIL_BONES } from './rig';
import type { Cat } from './Cat';

export type AnimMode = 'rest' | 'idle' | 'walk' | 'run' | 'sit' | 'loaf' | 'groom' | 'belly' | 'side' | 'stretch';

const TAU = Math.PI * 2;
const tmp = new THREE.Vector3();

function worldY(cat: Cat, name: string): number {
  cat.group.updateMatrixWorld(true);
  return cat.bones[name].getWorldPosition(tmp).y - cat.group.position.y;
}

/** 이분법: f(θ) 가 0 이 되는 θ. θ 가 작을수록 앞이 들려 f 가 커진다고 가정 */
function bisect(f: (th: number) => number, lo: number, hi: number): number {
  for (let i = 0; i < 14; i++) {
    const m = (lo + hi) / 2;
    if (f(m) > 0) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

/** 뒷다리 접기. hipW = 골반의 월드 피치, 나머지는 월드 목표 각도 */
function foldHind(cat: Cat, hipW: number, thighW: number, shinW: number, hockW: number, splay = 0) {
  for (const sd of ['.L', '.R']) {
    const b = cat.bones;
    b['thigh' + sd].rotation.x = thighW - hipW;
    b['thigh' + sd].rotation.z = (sd === '.L' ? 1 : -1) * splay;
    b['shin' + sd].rotation.x = shinW - thighW;
    b['hock' + sd].rotation.x = hockW - shinW;
    b['hindPaw' + sd].rotation.x = -hockW;
  }
}

/** 꼬리를 바닥에 눕히고 몸 옆으로 감는다. down[i] = 수평 대비 아래로 향하는 각도 */
function layTail(cat: Cat, hipW: number, down: number[], curl: number) {
  let prevW = hipW;
  for (let i = 1; i <= TAIL_BONES; i++) {
    const next = cat.rest[`tail${Math.min(TAIL_BONES, i + 1)}`];
    const droop = Math.atan2(-next.y, -next.z); // rest 에서 처진 각도
    const w = droop - (down[i - 1] ?? 0);
    const bone = cat.bones[`tail${i}`];
    bone.rotation.x = w - prevW;
    bone.rotation.y = i >= 2 ? curl : curl * 0.3;
    prevW = w;
  }
}

function poseSit(cat: Cat) {
  const b = cat.bones;
  const s = cat.proportions.scale;
  const curve = 0.07; // 등을 많이 말면 가슴이 앞으로 숙여져 몸이 앞뒤로 늘어져 보인다. 거의 곧게 세운다
  const apply = (th: number) => {
    b.hips.position.copy(cat.rest.hips);
    b.hips.rotation.x = th;
    // 앉으면 엉덩이·배가 옆으로 퍼진다 (서양배 모양). 가슴에서 원래 폭으로 되돌린다
    b.hips.scale.x = 1.4;
    b.spine1.scale.x = 1.1; // 허리가 잘록해 보이지 않게
    b.spine3.scale.x = 0.8;
    b.chest.scale.x = 1 / (1.4 * 1.1 * 0.8);
    // 등–배 방향으로도 두툼하게 (엉덩이가 바닥에 눌려 둥글게 퍼진다)
    b.hips.scale.y = 1.18;
    b.chest.scale.y = 1 / 1.18;
    b.spine1.rotation.x = curve;
    b.spine2.rotation.x = curve;
    b.spine3.rotation.x = curve;
    b.chest.rotation.x = curve * 0.5;
    const chestW = th + curve * 3.5;
    foldHind(cat, th, -1.1, 0.35, -1.15, 0.1);
    for (const sd of ['.L', '.R']) {
      // 앞다리는 수직으로 버틴다
      b['scapula' + sd].rotation.x = -chestW * 0.5;
      b['upperArm' + sd].rotation.x = -chestW * 0.5 - 0.1;
      b['forearm' + sd].rotation.x = 0.1;
    }
    // 기본 골격의 목이 앞으로 기울어 있으므로, 앉으면 목을 세우고 얼굴은 다시 앞을 보게 한다
    b.neck1.rotation.x = -chestW * 0.35 - 0.3;
    b.neck2.rotation.x = -chestW * 0.3 - 0.25;
    b.head.rotation.x = -chestW * 0.35 + 0.45;
    b.hips.position.y += PAW_H * s - worldY(cat, 'hindPaw.L');
    return worldY(cat, 'frontPaw.L') - PAW_H * s;
  };
  const th = bisect(apply, -1.4, 0.2);
  apply(th);
  wrapTail(cat, 1, 0.9, 0.36); // 꼬리는 바닥에 눕혀 몸 옆으로 감는다
}

function poseLoaf(cat: Cat) {
  const b = cat.bones;
  const s = cat.proportions.scale;
  const apply = (th: number) => {
    b.hips.position.copy(cat.rest.hips);
    b.hips.rotation.x = th;
    // 등을 둥글게 만다
    b.spine1.rotation.x = 0.08;
    b.spine2.rotation.x = 0.09;
    b.spine3.rotation.x = 0.09;
    b.chest.rotation.x = 0.05;
    const chestW = th + 0.31;
    foldHind(cat, th, -1.2, 0.42, -1.15, 0.3); // 무릎은 옆으로 벌어지고 발은 배 옆에서 앞쪽으로 뻗는다 // 넓적다리는 앞으로, 정강이는 뒤로 눕혀 엉덩이가 바닥에 닿게 깊이 접는다
    for (const sd of ['.L', '.R']) {
      const sg = sd === '.L' ? 1 : -1;
      // 팔꿈치를 뒤로 빼서 바닥에 대고, 아래팔은 바닥에 눕혀 가슴 앞으로 조금 내민다
      b['scapula' + sd].rotation.x = -chestW * 0.5;
      b['upperArm' + sd].rotation.x = 0.8 - chestW * 0.5; // 팔꿈치를 뒤로 많이 빼야 앞발이 길게 뻗지 않고 가슴 밑에 모인다
      b['forearm' + sd].rotation.set(0, 0, 0);
      b['carpus' + sd].rotation.set(0, 0, 0);
      b['frontPaw' + sd].rotation.set(0, 0, 0);
      // 두 앞발은 교차하지 않고 가슴 앞에 나란히 모은다 (2026-12-04 사용자 지적): 아래팔만 살짝 안쪽으로 모으고 손목·발은 정면을 본다
      aim(cat, 'forearm' + sd, 'carpus' + sd, -sg * 0.1, 0, 1);
      aim(cat, 'carpus' + sd, 'frontPaw' + sd, 0, -0.08, 1);
      aim(cat, 'frontPaw' + sd, null, 0, -0.1, 1);
    }
    // 목을 세워 머리를 몸 쪽으로 당긴다
    b.neck1.rotation.x = -0.4 - chestW * 0.6;
    b.neck2.rotation.x = -chestW * 0.4 - 0.1;
    b.head.rotation.x = 0.55;
    b.hips.position.y += PAW_H * s - worldY(cat, 'hindPaw.L');
    return Math.min(worldY(cat, 'forearm.L'), worldY(cat, 'carpus.L'), worldY(cat, 'frontPaw.L') + 0.004 * s) - 0.02 * s; // 팔꿈치·손목·발 중 가장 낮은 곳이 바닥에 닿는다
  };
  const th = bisect(apply, -0.6, 0.6);
  apply(th);
  wrapTail(cat, 1, 1.25, 0.42); // 꼬리는 뒤로 뻗지 않고 엉덩이를 돌아 몸 옆으로 말아 붙인다
}

/** 몸의 가장 낮은 곳이 바닥에 닿도록 골반 높이를 맞춘다. pts = [본 이름, 그 둘레 반지름(성체 단위)] */
function settle(cat: Cat, pts: [string, number][]) {
  const s = cat.proportions.scale;
  let low = Infinity;
  for (const [name, r] of pts) low = Math.min(low, worldY(cat, name) - r * s);
  cat.bones.hips.position.y -= low;
}

const tailPts = (r: number): [string, number][] => Array.from({ length: TAIL_BONES }, (_, i) => [`tail${i + 1}`, r] as [string, number]);

const reachT = new THREE.Vector3(), reachP = new THREE.Vector3(), reachQ = new THREE.Quaternion();
/** 그루밍: 앉아서 오른 앞발을 들어 핥는다. lick = 0..1 핥는 움직임 */
function poseGroom(cat: Cat, lick: number) {
  poseSit(cat);
  const b = cat.bones;
  const P = cat.proportions;
  // 고개를 숙여 발 쪽으로 돌린다
  b.neck1.rotation.x += 0.3;
  b.neck2.rotation.x += 0.28 + 0.03 * lick;
  b.head.rotation.x += 0.12 + 0.06 * lick;
  b.neck2.rotation.y = -0.1;
  b.head.rotation.y = -0.18;
  b.head.rotation.z = 0.1;
  b.jaw.rotation.x = 0.1 + 0.08 * lick;
  cat.setTongue(0.3 + 0.7 * lick); // 혀를 내밀어 발을 핥는다
  // 오른 앞발: 손목은 접고, 발이 입 바로 앞·아래에 오도록 어깨와 팔꿈치 각도를 찾는다 (얼굴을 뚫지 않게 거리를 둔다)
  b['scapula.R'].rotation.x += -0.2;
  b['upperArm.R'].rotation.z = 0.2;
  b['carpus.R'].rotation.x = 0.9 + 0.15 * lick;
  b['frontPaw.R'].rotation.x = 0.4;
  const k = P.headScale * P.scale;
  const ua = b['upperArm.R'].rotation, fa = b['forearm.R'].rotation, nk = b.neck1.rotation;
  ua.x += -0.6;
  fa.x = -1.3;
  const nk0 = nk.x;
  // 발이 와야 할 곳: 입 바로 앞·아래 (혀가 닿는 거리). 머리가 움직이면 같이 움직이므로 매번 다시 구한다
  const err = () => {
    cat.group.updateMatrixWorld(true);
    b.head.getWorldQuaternion(reachQ);
    reachT.set(-0.003, -0.027 + 0.004 * lick, 0.068).multiplyScalar(k).applyQuaternion(reachQ).add(b.jaw.getWorldPosition(reachP));
    // 팔만으로 안 닿는 체형(짧은 다리, 긴 몸)은 고개를 더 숙여서 맞춘다. 고개는 되도록 덜 쓰게 작은 벌점을 준다
    return b['frontPaw.R'].getWorldPosition(reachP).distanceToSquared(reachT) + (0.012 * k * (nk.x - nk0)) ** 2;
  };
  const vars: [THREE.Euler, 'x' | 'z', number, number][] = [[ua, 'x', -3, 3], [fa, 'x', -3, 3], [ua, 'z', -0.1, 0.6], [nk, 'x', nk0 - 0.1, nk0 + 0.7]];
  // 팔꿈치가 반대로 꺾인 채 멈추지 않게, 먼저 여러 출발 각도 가운데 가장 가까운 것을 고른다
  const ua0 = ua.x;
  let best = Infinity, su = ua0, sf = fa.x;
  for (const du of [0.6, 0, -0.6, -1.2, -1.8]) {
    for (const f of [-0.4, -1.1, -1.8, -2.4]) {
      ua.x = ua0 + du;
      fa.x = f;
      const e = err();
      if (e < best) {
        best = e;
        su = ua.x;
        sf = f;
      }
    }
  }
  ua.x = su;
  fa.x = sf;
  for (let step = 0.25; step > 0.003; step *= 0.6) {
    for (const [r, ax, lo, hi] of vars) {
      for (const d of [step, -step]) {
        const old = r[ax];
        r[ax] = Math.min(hi, Math.max(lo, old + d));
        const e = err();
        if (e < best) best = e;
        else r[ax] = old;
      }
    }
  }
}

/** 발라당: 등을 대고 누워 배를 보인다. 앞발은 가슴 위로 접고 뒷다리는 벌린다 */
function poseBelly(cat: Cat, wig: number) {
  const b = cat.bones;
  const P = cat.proportions;
  b.hips.rotation.z = 2.8; // 완전히 뒤집지 않고 한쪽으로 살짝 기운다
  b.hips.rotation.y = 0.12 * wig;
  // 몸을 배 쪽으로 살짝 말아 머리와 엉덩이가 들린다
  b.spine1.rotation.x = 0.07;
  b.spine2.rotation.x = 0.08;
  b.spine3.rotation.x = 0.08;
  b.chest.rotation.x = 0.08;
  b.spine2.rotation.y = 0.1 + 0.06 * wig;
  b.neck1.rotation.x = 0.2;
  b.neck2.rotation.x = 0.2;
  b.head.rotation.x = 0.25;
  b.neck1.rotation.z = -0.35;
  b.head.rotation.z = -0.5; // 얼굴을 옆으로 돌려 본다
  for (const sd of ['.L', '.R']) {
    const sg = sd === '.L' ? 1 : -1;
    const k = sd === '.L' ? 1 : 0.8; // 좌우를 조금 다르게
    b['upperArm' + sd].rotation.x = -0.55 * k;
    b['upperArm' + sd].rotation.z = sg * 0.22;
    b['forearm' + sd].rotation.x = -1.25 * k - 0.1 * wig * sg;
    b['carpus' + sd].rotation.x = 1.5;
    b['frontPaw' + sd].rotation.x = 0.4;
    b['thigh' + sd].rotation.x = -0.75 * k;
    b['thigh' + sd].rotation.z = sg * 0.5;
    b['shin' + sd].rotation.x = 0.55;
    b['hock' + sd].rotation.x = -0.5;
    b['hindPaw' + sd].rotation.x = 0.5;
  }
  layTail(cat, 0, [-0.45, -0.25, -0.05, 0.05], 0.3);
  settle(cat, [['hips', 0.058], ['spine1', 0.06], ['spine2', 0.062], ['spine3', 0.062], ['chest', 0.06], ['neck2', 0.045], ['head', 0.05 * P.headScale], ...tailPts(0.014)]);
}

/** 옆으로 누운 자세: 오른쪽 옆구리를 바닥에 대고 다리를 옆으로 뻗는다 */
function poseSide(cat: Cat) {
  const b = cat.bones;
  const P = cat.proportions;
  b.hips.rotation.z = Math.PI / 2 - 0.08;
  b.spine1.rotation.x = 0.05;
  b.spine2.rotation.x = 0.06;
  b.spine3.rotation.x = 0.06;
  b.chest.rotation.x = 0.04;
  b.neck1.rotation.x = -0.15;
  b.head.rotation.x = 0.2;
  b.head.rotation.z = -0.25; // 머리를 조금 든다
  b.neck2.rotation.z = -0.2;
  for (const sd of ['.L', '.R']) {
    const up = sd === '.L'; // 위에 놓인 쪽 다리
    b['upperArm' + sd].rotation.x = up ? -0.5 : -0.25;
    b['upperArm' + sd].rotation.z = up ? -0.42 : 0.05; // 위쪽 다리는 바닥으로 늘어진다
    b['forearm' + sd].rotation.x = up ? -0.35 : -0.2;
    b['carpus' + sd].rotation.x = 0.6;
    b['thigh' + sd].rotation.x = up ? -0.35 : -0.1;
    b['thigh' + sd].rotation.z = up ? -0.42 : 0.05;
    b['shin' + sd].rotation.x = up ? 0.25 : 0.1;
    b['hock' + sd].rotation.x = -0.3;
    b['hindPaw' + sd].rotation.x = 0.5;
  }
  layTail(cat, 0, [0.1, 0, 0, 0], 0);
  for (let i = 1; i <= TAIL_BONES; i++) cat.bones[`tail${i}`].rotation.z = 0; // 꼬리는 바닥을 따라 뒤로
  settle(cat, [['hips', 0.05], ['spine1', 0.056], ['spine2', 0.057], ['spine3', 0.052], ['chest', 0.048], ['head', 0.042 * P.headScale], ['shin.R', 0.02], ['forearm.R', 0.016], ...tailPts(0.014)]);
}

/** 기지개: 앞발을 앞으로 쭉 뻗고 가슴을 낮추며 엉덩이를 든다 */
function poseStretch(cat: Cat) {
  const b = cat.bones;
  const s = cat.proportions.scale;
  const fw = -1.15; // 앞다리의 월드 각도 (앞으로 뻗음)
  const apply = (th: number) => {
    b.hips.position.copy(cat.rest.hips);
    b.hips.rotation.x = th;
    // 등은 오목하게 휜다
    b.spine1.rotation.x = -0.07;
    b.spine2.rotation.x = -0.07;
    b.spine3.rotation.x = -0.07;
    b.chest.rotation.x = -0.05;
    const chestW = th - 0.26;
    foldHind(cat, th, 0.12, 0.12, 0.12);
    for (const sd of ['.L', '.R']) {
      b['scapula' + sd].rotation.x = -chestW * 0.3;
      b['upperArm' + sd].rotation.x = fw - chestW * 0.7;
      b['forearm' + sd].rotation.x = 0.15;
      b['carpus' + sd].rotation.x = 0.3;
      b['frontPaw' + sd].rotation.x = -(fw + 0.45);
    }
    b.neck1.rotation.x = -chestW * 0.5 - 0.25;
    b.neck2.rotation.x = -0.2;
    b.head.rotation.x = -chestW * 0.3 + 0.1;
    b.hips.position.y += PAW_H * s - worldY(cat, 'hindPaw.L');
    return worldY(cat, 'frontPaw.L') - PAW_H * s;
  };
  const th = bisect(apply, 0, 1.1);
  apply(th);
  b.tail1.rotation.x = 0.35; // 꼬리를 든다
  b.tail2.rotation.x = 0.2;
}

// ---------------- 걷기 · 달리기 ----------------
// 제자리에서 걷고(몸은 원점에 둔다) 바닥이 뒤로 흐른다고 본다. gait.speed 가 그 속도다.
const PAWS = ['hindPaw.L', 'frontPaw.L', 'hindPaw.R', 'frontPaw.R'] as const;
interface Gait {
  rate: number; // 초당 걸음 주기
  beta: number; // 한 주기 중 발이 땅에 닿아 있는 비율
  off: [number, number, number, number]; // PAWS 순서의 착지 시점 (주기 비율)
  amp: number; // 다리 흔들림 각도. 0 이면 뒷발이 앞발 자국을 밟도록 맞춘다
  run: boolean;
}
// 걷기: 왼뒤 → 왼앞 → 오른뒤 → 오른앞 순서. 뒷발이 같은 쪽 앞발이 디뎠던 자리에 내려온다
const WALK: Gait = { rate: 1.05, beta: 0.62, off: [0, 0.25, 0.5, 0.75], amp: 0, run: false };
// 달리기: 뒷발 한 쌍으로 차고 앞발 한 쌍으로 받는다. 등이 접혔다 펴지고 네 발이 모두 뜨는 순간이 있다
const RUN: Gait = { rate: 3.1, beta: 0.26, off: [0, 0.5, 0.07, 0.57], amp: 0.7, run: true };

/** 지금 보행 상태 (발자국 표시용). speed = 바닥이 뒤로 흐르는 속도(m/s), down = PAWS 순서로 발이 땅에 닿았는지 */
export const gait = { speed: 0, down: [false, false, false, false], amp: 0, miss: 0 }; // amp·miss: 맞춘 각도와 남은 오차(m), 확인용

function legPhase(u: number, beta: number, A: number) {
  u -= Math.floor(u);
  // 디딤: 발이 바닥과 같은 속도로 뒤로 간다 (각도가 아니라 앞뒤 위치가 일정하게 변한다)
  if (u < beta) return { swing: Math.asin(Math.sin(A) * (1 - (2 * u) / beta)), lift: 0 };
  const k = (u - beta) / (1 - beta);
  return { swing: -A * Math.cos(Math.PI * k), lift: Math.sin(Math.PI * k) }; // 들어서 앞으로
}

interface GaitFit { key: string; A: number; hk: number; stride: number; miss: number; ys: Float32Array }
const Y_SAMPLES = 48;

/** 보행 자세를 잡는다. fit 이 없으면 몸 높이는 건드리지 않고, 가장 낮은 발이 바닥에 닿는 데 필요한 높이를 돌려준다 */
function setGaitPose(cat: Cat, G: Gait, A: number, hk: number, cyc: number, ys: Float32Array | null): number {
  const b = cat.bones;
  const s = cat.proportions.scale;
  let air = 1;
  PAWS.forEach((paw, i) => {
    const sd = paw.slice(-2);
    const front = paw.startsWith('front');
    const { swing, lift } = legPhase(cyc - G.off[i], G.beta, front ? A : A * hk);
    gait.down[i] = lift === 0;
    air = Math.min(air, lift);
    const k = G.run ? 1.35 : 1; // 달릴 때는 발을 더 높이 접는다
    if (front) {
      const sc = -swing * 0.3, ua = -swing * 0.75 + lift * 0.3 * k, fa = -lift * 0.95 * k, ca = lift * 1.1 * k + Math.max(0, -swing) * 0.5;
      b['scapula' + sd].rotation.x = sc;
      b['upperArm' + sd].rotation.x = ua;
      b['forearm' + sd].rotation.x = fa;
      b['carpus' + sd].rotation.x = ca;
      b['frontPaw' + sd].rotation.x = lift * 0.6 - (1 - lift) * (sc + ua + fa + ca); // 디딜 때는 발바닥이 바닥과 나란하다
    } else {
      const th = -swing * 0.8 - lift * 0.25 * k, sh = lift * 0.9 * k + Math.max(0, -swing) * 0.15, ho = -lift * 0.8 * k - Math.max(0, -swing) * 0.35;
      b['thigh' + sd].rotation.x = th;
      b['shin' + sd].rotation.x = sh;
      b['hock' + sd].rotation.x = ho;
      b['hindPaw' + sd].rotation.x = lift * 0.6 - (1 - lift) * (th + sh + ho);
    }
  });
  const ph = cyc * TAU;
  if (G.run) {
    // 등: 뒷발이 앞으로 들어올 때 접히고, 앞발을 뻗을 때 활처럼 펴진다
    const flex = 0.2 * Math.cos(ph - 0.3);
    b.hips.rotation.x = -flex * 1.1 + 0.02;
    b.spine1.rotation.x = flex;
    b.spine2.rotation.x = flex;
    b.spine3.rotation.x = flex;
    b.chest.rotation.x = flex * 0.7;
    // 머리는 수평을 지킨다
    b.neck1.rotation.x = -flex * 1.2 + 0.1;
    b.neck2.rotation.x = -flex * 0.9;
    b.head.rotation.x = -flex * 0.5 - 0.08;
    // 꼬리는 뒤로 뻗어 균형을 잡는다
    b.tail1.rotation.x = 0.75 + flex * 1.2;
    b.tail2.rotation.x = 0.25;
    b.tail3.rotation.x = 0.1 - flex * 0.6;
  } else {
    b.hips.rotation.y = 0.05 * Math.sin(ph);
    b.hips.rotation.z = 0.025 * Math.sin(ph + 0.5);
    b.spine1.rotation.y = -0.04 * Math.sin(ph);
    b.spine3.rotation.y = -0.04 * Math.sin(ph + 0.6);
    b.chest.rotation.y = 0.035 * Math.sin(ph + 1.2);
    b.neck1.rotation.x = 0.06 + 0.02 * Math.sin(ph * 2);
    b.head.rotation.x = -0.04 - 0.02 * Math.sin(ph * 2);
    b.head.rotation.y = -0.03 * Math.sin(ph);
    // 꼬리: 뿌리에서 비스듬히 내려가다가 끝에서 살짝 위로 휜다
    b.tail1.rotation.x = 0.4;
    b.tail2.rotation.x = 0.12;
    b[`tail${TAIL_BONES - 2}`].rotation.x = 0.08;
    b[`tail${TAIL_BONES - 1}`].rotation.x = 0.12;
    b[`tail${TAIL_BONES}`].rotation.x = 0.16;
  }
  if (!ys) {
    let low = Infinity;
    for (const paw of PAWS) low = Math.min(low, worldY(cat, paw));
    return PAW_H * s - low;
  }
  // 몸 높이는 미리 재어 매끈하게 다듬은 곡선을 따른다 (발마다 툭툭 끊기지 않게). 네 발이 다 뜨면 그만큼 떠오른다
  const f = (cyc - Math.floor(cyc)) * Y_SAMPLES;
  const i0 = Math.floor(f) % Y_SAMPLES, i1 = (i0 + 1) % Y_SAMPLES;
  b.hips.position.y += ys[i0] + (ys[i1] - ys[i0]) * (f - Math.floor(f)) + (G.run ? 0.05 * s * air : 0);
  return 0;
}

function worldZ(cat: Cat, name: string): number {
  cat.group.updateMatrixWorld(true);
  return cat.bones[name].getWorldPosition(tmp).z - cat.group.position.z;
}

const gaitCache = new Map<Gait, GaitFit>();
/** 체형에 맞춘 보행 값. 앞발과 뒷발의 보폭을 같게 하고, 걷기는 뒷발이 앞발 자국에 내려오도록 각도를 구한다 */
function gaitParams(cat: Cat, G: Gait): GaitFit {
  const P = cat.proportions;
  const key = [P.scale, P.legLength, P.bodyLength, P.stance].join();
  const hit = gaitCache.get(G);
  if (hit && hit.key === key) return hit;
  const zAt = (A: number, hk: number, cyc: number, paw: string) => {
    cat.resetPose();
    setGaitPose(cat, G, A, hk, cyc, null);
    return worldZ(cat, paw);
  };
  const lead = 1 - (G.off[1] - G.off[0]); // 앞발이 디딘 뒤 같은 쪽 뒷발이 내려올 때까지 (주기 비율)
  const measure = (A: number) => {
    const zTouch = zAt(A, 1, G.off[1], 'frontPaw.L');
    const stride = zTouch - zAt(A, 1, G.off[1] + G.beta - 1e-4, 'frontPaw.L');
    // 뒷발 보폭이 앞발과 같아야 두 발이 같은 박자로 바닥을 민다 (다르면 한쪽이 미끄러져 보인다)
    const hindStride = (hk: number) => zAt(A, hk, G.off[0], 'hindPaw.L') - zAt(A, hk, G.off[0] + G.beta - 1e-4, 'hindPaw.L');
    const hk = bisect((k) => stride - hindStride(k), 0.4, 2.2);
    // 앞발 자국은 뒷발이 내려올 때까지 stride / beta * lead 만큼 뒤로 흘러 있다
    return { hk, stride, miss: zTouch - (stride / G.beta) * lead - zAt(A, hk, G.off[0], 'hindPaw.L') };
  };
  const A = G.amp || bisect((a) => measure(a).miss, 0.05, 0.75);
  const m = measure(A);
  // 몸 높이 곡선: 주기를 따라 필요한 높이를 재고 둥글게 다듬는다
  const raw = new Float32Array(Y_SAMPLES);
  for (let i = 0; i < Y_SAMPLES; i++) {
    cat.resetPose();
    raw[i] = setGaitPose(cat, G, A, m.hk, i / Y_SAMPLES, null);
  }
  let ys = raw;
  for (let pass = 0; pass < 3; pass++) {
    const next = new Float32Array(Y_SAMPLES);
    for (let i = 0; i < Y_SAMPLES; i++) {
      let sum = 0;
      for (let d = -3; d <= 3; d++) sum += ys[(i + d + Y_SAMPLES) % Y_SAMPLES] * (4 - Math.abs(d));
      next[i] = sum / 16;
    }
    ys = next;
  }
  // 달릴 때는 다리를 한껏 뻗어도 몸이 주저앉지 않는다 (그 순간에는 발이 떠 있다)
  if (G.run) for (let i = 0; i < Y_SAMPLES; i++) ys[i] = Math.max(ys[i], -0.035 * P.scale);
  const out: GaitFit = { key, A, ...m, ys };
  cat.resetPose();
  gaitCache.set(G, out);
  return out;
}

function poseGait(cat: Cat, G: Gait, t: number, speed: number) {
  const fit = gaitParams(cat, G);
  const rate = G.rate * speed;
  setGaitPose(cat, G, fit.A, fit.hk, t * rate, fit.ys);
  gait.amp = fit.A;
  gait.miss = fit.miss;
  gait.speed = (fit.stride / G.beta) * rate;
}

// ---------------- 꼬리가 바닥을 뚫지 않게 ----------------
const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qD = new THREE.Quaternion();
const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
/** 꼬리 마디를 뿌리부터 훑으며, 다음 마디가 바닥 밑으로 내려가면 그 마디를 바닥에 눕힌다 (몸이 어느 쪽으로 누워 있든 동작) */
/** 본을 돌려 자식 관절이 월드 기준 (x, y, z) 방향에 오게 한다 (부모가 어떻게 돌아가 있든 같은 방향) */
function aim(cat: Cat, boneName: string, childName: string | null, x: number, y: number, z: number) {
  const bone = cat.bones[boneName];
  cat.group.updateMatrixWorld(true);
  bone.getWorldPosition(vA);
  // 자식이 없으면(발) 발끝 쪽을 기준으로 삼는다
  const v = (childName ? cat.bones[childName].getWorldPosition(vB) : bone.localToWorld(vB.set(0, -0.004, 0.03))).sub(vA);
  if (v.lengthSq() < 1e-12) return;
  qD.setFromUnitVectors(v.normalize(), vC.set(x, y, z).normalize());
  bone.getWorldQuaternion(qA);
  bone.parent!.getWorldQuaternion(qB);
  bone.quaternion.copy(qB.invert().multiply(qD.multiply(qA)));
}

/** 꼬리를 바닥에 눕혀 몸 옆으로 감는다. side = 감는 쪽(+1 왼쪽), a0 = 첫 마디가 뒤에서 옆으로 틀어지는 각도, da = 마디마다 더 도는 각도 */
function wrapTail(cat: Cat, side: number, a0: number, da: number) {
  const s = cat.proportions.scale;
  const floor = cat.group.position.y + 0.017 * s;
  for (let i = 1; i <= TAIL_BONES; i++) {
    const bone = cat.bones[`tail${i}`];
    cat.group.updateMatrixWorld(true);
    bone.getWorldPosition(vA);
    if (i < TAIL_BONES) cat.bones[`tail${i + 1}`].getWorldPosition(vB);
    else bone.localToWorld(vB.copy(cat.rest[`tail${i}`]));
    const v = vB.sub(vA);
    const len = v.length();
    if (len < 1e-6) continue;
    const dy = Math.max(-len * 0.95, Math.min(len * 0.3, floor - vA.y));
    const a = Math.min(3.05, a0 + da * (i - 1)); // 뒤(0)에서 옆으로 틀어 앞(π)을 향할 때까지만 돈다
    vC.set(side * Math.sin(a), 0, -Math.cos(a)).setLength(Math.sqrt(len * len - dy * dy)).setY(dy);
    qD.setFromUnitVectors(v.normalize(), vC.normalize());
    bone.getWorldQuaternion(qA);
    bone.parent!.getWorldQuaternion(qB);
    bone.quaternion.copy(qB.invert().multiply(qD.multiply(qA)));
  }
}

function clampTail(cat: Cat) {
  const s = cat.proportions.scale;
  const floor = cat.group.position.y + 0.017 * s; // 꼬리 굵기 + 털
  for (let i = 1; i <= TAIL_BONES; i++) {
    const bone = cat.bones[`tail${i}`];
    cat.group.updateMatrixWorld(true);
    bone.getWorldPosition(vA);
    if (i < TAIL_BONES) cat.bones[`tail${i + 1}`].getWorldPosition(vB);
    else bone.localToWorld(vB.copy(cat.rest[`tail${i}`])); // 마지막 마디는 앞 마디와 같은 길이로 본다
    if (vB.y >= floor) continue;
    const v = vB.sub(vA);
    const len = v.length();
    if (len < 1e-6) continue;
    const dy = Math.max(-len * 0.98, Math.min(len * 0.3, floor - vA.y));
    vC.set(v.x, 0, v.z);
    if (vC.lengthSq() < 1e-10) vC.set(0, 0, -1);
    vC.setLength(Math.sqrt(len * len - dy * dy)).setY(dy);
    qD.setFromUnitVectors(v.normalize(), vC.normalize());
    bone.getWorldQuaternion(qA);
    bone.parent!.getWorldQuaternion(qB);
    bone.quaternion.copy(qB.invert().multiply(qD.multiply(qA)));
  }
}

export function animateCat(cat: Cat, mode: AnimMode, t: number, speed = 1, overlay = true) {
  cat.resetPose();
  gait.speed = 0;
  if (mode === 'rest') return;
  animatePose(cat, mode, t, speed, overlay);
  clampTail(cat);
}

function animatePose(cat: Cat, mode: AnimMode, t: number, speed: number, overlay: boolean) {
  const b = cat.bones;
  const posed = mode === 'groom' || mode === 'belly' || mode === 'side' || mode === 'stretch'; // 자기 머리 움직임이 있는 자세
  const still = mode === 'sit' || mode === 'loaf' || posed;
  const mv = overlay ? 1 : 0;
  const moving = mode === 'walk' || mode === 'run';
  if (moving) poseGait(cat, mode === 'run' ? RUN : WALK, t, speed);
  if (mode === 'sit') poseSit(cat);
  if (mode === 'loaf') poseLoaf(cat);
  if (mode === 'groom') poseGroom(cat, mv * (0.5 + 0.5 * Math.sin(t * 7)));
  if (mode === 'belly') poseBelly(cat, mv * Math.sin(t * 1.3));
  if (mode === 'side') poseSide(cat);
  if (mode === 'stretch') poseStretch(cat);
  if (!overlay) return; // 정지 자세만 (비교/촬영용)

  // 공통(자세 위에 더해짐): 호흡, 꼬리 흔들기, 귀 움찔
  const breath = Math.sin(t * 2.2);
  b.spine3.scale.x *= 1 + 0.012 * breath;
  b.spine3.scale.y *= 1 + 0.012 * breath;
  for (let i = 1; i <= TAIL_BONES; i++) {
    const k = i / TAIL_BONES;
    const amp = still ? 0.05 * k * k : 0.16 * k;
    b[`tail${i}`].rotation.y += amp * Math.sin(t * 1.7 - i * 0.55) + (still ? 0 : 0.1 * Math.sin(t * 0.6));
    if (!still) b[`tail${i}`].rotation.x += moving ? 0.03 * Math.sin(t * 3 - i * 0.4) : 0.03 * Math.sin(t * 0.9 - i * 0.3);
  }
  const twitch = (phase: number) => {
    const x = (t * 0.35 + phase) % 1;
    return x < 0.06 ? Math.sin((x / 0.06) * Math.PI) : 0;
  };
  // 귀: 좌우가 따로 소리 나는 쪽으로 천천히 돌고(레이더처럼), 가끔 움찔한다. 달리거나 그루밍할 때는 뒤로 눕는다
  const swivel = (ph: number) => Math.sin(t * 0.53 + ph) * 0.6 + Math.sin(t * 1.31 + ph * 2.7) * 0.4;
  const back = mode === 'run' ? 0.32 : mode === 'groom' ? 0.18 : 0;
  b['ear.L'].rotation.y = 0.35 * twitch(0.1) + 0.16 * swivel(0.4) + back * 0.8;
  b['ear.R'].rotation.y = -0.35 * twitch(0.63) - 0.16 * swivel(2.9) - back * 0.8;
  b['ear.L'].rotation.x = -back + 0.04 * swivel(1.7);
  b['ear.R'].rotation.x = -back + 0.04 * swivel(4.1);
  b['earTip.L'].rotation.x = -0.2 * twitch(0.1);
  b['earTip.R'].rotation.x = -0.2 * twitch(0.63);
  // 눈 깜빡임: 4~5초에 한 번 빠르게, 가끔 느린 깜빡임(졸린 눈). 식빵 자세에서는 눈을 가늘게 뜬다
  const bt = (t + 0.9 * Math.sin(t * 0.37)) % 4.6;
  let blink = bt < 0.17 ? Math.sin((bt / 0.17) * Math.PI) : 0;
  const st = t % 19;
  if (st > 11 && st < 12.4) blink = Math.max(blink, Math.sin(((st - 11) / 1.4) * Math.PI) ** 0.6);
  if (mode === 'loaf') blink = Math.max(blink, 0.42 + 0.08 * Math.sin(t * 0.5));
  cat.setBlink(blink);

  if (posed) return; // 머리를 두리번거리지 않는다

  if (moving) return;
  {
    const look = Math.sin(t * 0.45) * 0.5 + Math.sin(t * 0.21 + 1) * 0.25;
    b.neck1.rotation.y = look * 0.2;
    b.neck2.rotation.y = look * 0.3;
    b.head.rotation.y = look * 0.4;
    b.head.rotation.x += 0.08 * Math.sin(t * 0.33);
    b.head.rotation.z = 0.1 * Math.sin(t * 0.27 + 2);
    b['eye.L'].rotation.y = b['eye.R'].rotation.y = look * 0.25;
    if (!still) b.hips.position.y += 0.002 * cat.proportions.scale * breath;
  }
}
