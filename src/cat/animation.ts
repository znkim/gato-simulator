// 리깅 검증용 절차적 애니메이션/자세. 본 회전만 사용하므로 나이/체형과 무관하게 동작한다.
// 회전 규칙: 본은 rest 에서 월드 축 정렬. rotation.x 양수 = 아래로 뻗은 다리가 뒤로 감(= 코가 아래로).
// 자세는 "월드 기준 목표 각도"로 적고, 부모 각도를 빼서 로컬 회전을 구한다. (같은 X축 회전은 더해진다)

import * as THREE from 'three';
import { PAW_H, TAIL_BONES } from './rig';
import type { Cat } from './Cat';
import { tune } from './tune';

export type AnimMode =
  | 'rest' | 'idle' | 'walk' | 'run' | 'sit' | 'loaf' | 'groom' | 'belly' | 'side' | 'stretch'
  | 'look' | 'stand' | 'crouch' | 'yawn' | 'meow' | 'arch' | 'sleep' | 'eat'
  | 'curl' | 'scratch' | 'groinGroom' | 'hairball' | 'bat' | 'pounce' | 'drink';

/** 시선: target = 바라볼 곳(월드 좌표, 보통 카메라 위치), on = 어느 자세에서든 그쪽을 보게 한다 ('look'·'meow' 는 꺼져 있어도 본다) */
export interface Gaze { target: THREE.Vector3; on: boolean }

// 자세가 정하는 표정 (오버레이가 읽는다). 자세 함수가 매 프레임 다시 적는다
const face = { blink: 0, earBack: 0 };
const smooth01 = (x: number) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};
/** 0 → 1 → 0 사다리꼴: a~b 에서 올라가고 c~d 에서 내려온다 */
const pulse = (x: number, a: number, b: number, c: number, d: number) => smooth01((x - a) / (b - a)) * (1 - smooth01((x - c) / (d - c)));

const TAU = Math.PI * 2;
const tmp = new THREE.Vector3();

function worldY(cat: Cat, name: string): number {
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

const eatingPoint = new THREE.Vector3();
const eatingAngles = new WeakMap<Cat['rest'], Map<string, number>>();
export const FOOD_HEIGHT = 0.034; // 그릇 바닥에서 사료 윗면까지 (성체 단위 m)
export const WATER_HEIGHT = 0.026; // 그릇 바닥에서 물 표면까지
export const RAISED_HEIGHT = 0.08; // 받침대 높이
/** 밥그릇·물그릇이 놓인 높이 (성체 단위 m). 0 = 바닥, RAISED_HEIGHT = 받침대 위 (서서 먹는다) */
export const feeder = { height: 0 };

export function eatingMouth(cat: Cat, point: THREE.Vector3) {
  const { scale, headScale, muzzle } = cat.proportions;
  return cat.bones.head.localToWorld(point.set(0, -0.033 + tune.muzzleY, 0.083 + muzzle + tune.muzzleZ).multiplyScalar(scale * headScale));
}

/** 앞발을 몸 기준 옆으로 x(성체 단위 m) 벌려 바닥에 딛는다 (앞뒤 위치는 그대로) */
function spreadFront(cat: Cat, x: number) {
  const s = cat.proportions.scale;
  const spot = new THREE.Vector3();
  for (const sd of ['.L', '.R']) {
    cat.group.updateMatrixWorld(true);
    cat.group.worldToLocal(cat.bones['frontPaw' + sd].getWorldPosition(spot));
    spot.set((sd === '.L' ? 1 : -1) * x * s, PAW_H * s, spot.z);
    stepPaw(cat, sd, cat.group.localToWorld(spot));
  }
}

/** 서서 몸 앞쪽만 낮춘다: 뒷다리는 서 있는 그대로, 앞다리는 팔꿈치를 e 만큼 굽히고 골반을 숙여 앞발이 바닥에 닿게 한다 */
function stoop(cat: Cat, e: number) {
  const b = cat.bones;
  const s = cat.proportions.scale;
  const apply = (th: number) => {
    b.hips.position.copy(cat.rest.hips);
    b.hips.rotation.x = th;
    foldHind(cat, th, 0, 0, 0);
    b.hips.position.y += PAW_H * s - worldY(cat, 'hindPaw.L');
    for (const sd of ['.L', '.R']) {
      b['scapula' + sd].rotation.x = -th * 0.5;
      b['upperArm' + sd].rotation.x = -th * 0.5 + 0.55 * e;
      b['forearm' + sd].rotation.x = -0.9 * e;
    }
    return worldY(cat, 'frontPaw.L') - PAW_H * s;
  };
  apply(bisect(apply, -0.2, 0.9));
  plantFront(cat);
  b.tail1.rotation.x = 0.45;
  b.tail2.rotation.x = 0.15;
}
const stoops = new WeakMap<Cat['rest'], Map<string, number>>();
/** 받침대 위 그릇에 입이 닿는 데 필요한 만큼만 앞다리를 굽힌다 */
function stoopAmount(cat: Cat, drink: boolean) {
  const s = cat.proportions.scale;
  let cache = stoops.get(cat.rest);
  if (!cache) stoops.set(cat.rest, (cache = new Map()));
  const key = `${drink}|${feeder.height}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const surface = (feeder.height + (drink ? WATER_HEIGHT : FOOD_HEIGHT)) * s;
  const { neck1, neck2, head } = cat.bones;
  let pick = 1.6;
  for (let e = 0; e <= 1.6; e += 0.1) {
    cat.resetPose();
    stoop(cat, e);
    const n1 = neck1.rotation.x, n2 = neck2.rotation.x, h = head.rotation.x;
    let low = Infinity;
    for (let a = 0; a <= 1.4; a += 0.05) {
      const n = Math.min(a, 0.6);
      neck1.rotation.x = n1 + n;
      neck2.rotation.x = n2 + n * 0.6;
      head.rotation.x = h + n * 0.25 + Math.max(0, a - 0.6);
      low = Math.min(low, eatingMouth(cat, eatingPoint).y - cat.group.position.y);
    }
    if (low <= surface) {
      pick = e;
      break;
    }
  }
  cat.resetPose();
  cache.set(key, pick);
  return pick;
}

/**
 * 밥 먹기·물 마시기.
 * 그릇이 바닥에 있으면 뒷다리를 깊게 접고 낮게 웅크려, 앞발은 그릇 양옆을 딛고 고개를 그릇에 넣는다
 * (목이 짧아 앞발 바로 앞까지만 입이 닿으므로, 그릇이 앞발 사이에 들어오도록 앞발을 옆으로 벌린다).
 * 받침대 위에 있으면 네 발로 선 채 고개만 숙인다. 물은 혀로 빠르게 핥는다
 */
function poseEat(cat: Cat, t: number, drink = false) {
  const s = cat.proportions.scale;
  const raised = feeder.height > 0.03;
  if (raised) {
    // 서서 먹기: 뒷다리는 선 채로 두고, 앞다리를 굽혀 가슴을 낮춘다 (굽히는 정도는 아래에서 입이 닿을 만큼 찾는다)
    stoop(cat, stoopAmount(cat, drink));
    spreadFront(cat, 0.055); // 받침대 기둥이 앞발 사이로 들어온다
  } else {
    poseReady(cat, 1, 2.2);
    spreadFront(cat, 0.075); // 앞발을 그릇 양옆 바닥에 딛는다
    cat.bones.tail1.rotation.x = 0.7; // 꼬리는 바닥을 따라 뒤로
    cat.bones.tail2.rotation.x = 0.2;
    cat.bones.tail4.rotation.x = 0;
  }
  const surface = (feeder.height + (drink ? WATER_HEIGHT : FOOD_HEIGHT)) * s;
  const { neck1, neck2, head, jaw } = cat.bones;
  const neck = neck1.rotation.x, throat = neck2.rotation.x, skull = head.rotation.x;
  const bend = (angle: number) => {
    // 먼저 목을 숙이고(0.6 까지), 그다음은 머리만 숙여 입을 그릇 바닥으로 (목을 더 숙이면 머리가 가슴 밑으로 말려 들어간다)
    const n = Math.min(angle, 0.6);
    neck1.rotation.x = neck + n;
    neck2.rotation.x = throat + n * 0.6;
    head.rotation.x = skull + n * 0.25 + Math.max(0, angle - 0.6);
    return eatingMouth(cat, eatingPoint).y - cat.group.position.y - surface;
  };
  let cache = eatingAngles.get(cat.rest);
  if (!cache) eatingAngles.set(cat.rest, (cache = new Map()));
  const key = `${raised}|${surface.toFixed(4)}`;
  let angle = cache.get(key);
  if (angle === undefined) {
    // 입이 사료(물) 높이에 처음 닿는 각도. 끝내 못 닿는 체형은 입이 가장 낮아지는 각도 (더 숙이면 머리가 가슴 밑으로 말린다)
    let low = Infinity;
    angle = 0;
    for (let a = -0.6; a <= 1.4; a += 0.02) {
      const above = bend(a);
      if (above <= 0) {
        angle = a;
        break;
      }
      if (above < low) [low, angle] = [above, a];
    }
    cache.set(key, angle);
  }
  bend(angle);
  if (drink) {
    // 혀로 물을 떠 올린다: 1초에 4번쯤 혀를 내밀었다 넣고, 그때마다 턱이 조금 벌어지고 머리가 살짝 들린다
    const lap = Math.max(0, Math.sin(t * 25));
    head.rotation.x -= 0.035 * lap;
    jaw.rotation.x = 0.06 + 0.06 * lap;
    cat.setTongue(0.25 + 0.55 * lap);
    face.blink = 0.35;
    return;
  }
  const bite = 0.5 + 0.5 * Math.sin(t * 17);
  head.rotation.x += 0.03 * bite;
  jaw.rotation.x = 0.08 * bite;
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
  b.spine1.rotation.x = 0.04;
  b.spine2.rotation.x = 0.04;
  b.spine3.rotation.x = 0.03;
  b.chest.rotation.x = 0.02;
  b.spine2.rotation.y = 0.1 + 0.06 * wig;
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
  // 등뼈는 등 쪽 살갗 가까이 지나므로 등을 대고 누울 때는 반지름이 작다 (배 쪽 기준 반지름을 쓰면 몸이 4cm 떠 있었다)
  settle(cat, [['hips', 0.02], ['spine1', 0.017], ['spine2', 0.017], ['spine3', 0.018], ['chest', 0.022]]); // 꼬리는 빼고 몸통으로 내려앉힌다 (처진 꼬리가 몸을 받쳐 떠 있었다). 꼬리는 clampTail 이 바닥 위로 올린다
  // 머리는 뒤통수·귀 끝이 바닥에 닿을 만큼 젖힌다 (목을 많이 젖힐수록 머리가 내려간다)
  const s = P.scale;
  const headLow = (a: number) => {
    b.neck1.rotation.x = -0.45 + a;
    b.neck2.rotation.x = -0.15 + a * 0.5;
    return Math.min(worldY(cat, 'head') - 0.042 * P.headScale * s, worldY(cat, 'ear.L') - 0.008 * s, worldY(cat, 'ear.R') - 0.008 * s);
  };
  let lo = 0, hi = 0.9;
  for (let n = 0; n < 14; n++) {
    const m = (lo + hi) / 2;
    if (headLow(m) < 0) lo = m;
    else hi = m;
  }
  headLow(hi);
}

/** 옆으로 누운 자세: 오른쪽 옆구리를 바닥에 대고 다리를 옆으로 뻗는다 */
function poseSide(cat: Cat, asleep = false) {
  const b = cat.bones;
  const P = cat.proportions;
  const c = asleep ? 3 : 1; // 잘 때는 몸을 더 만다
  b.hips.rotation.z = Math.PI / 2 - 0.08;
  b.spine1.rotation.x = 0.05 * c;
  b.spine2.rotation.x = 0.06 * c;
  b.spine3.rotation.x = 0.06 * c;
  b.chest.rotation.x = 0.04 * c;
  if (asleep) {
    // 머리를 바닥에 내려놓고 턱을 가슴 쪽으로 당긴다
    b.neck1.rotation.x = 0.2;
    b.neck2.rotation.x = 0.2;
    b.head.rotation.x = 0.3;
    b.head.rotation.z = 0.06;
    face.blink = 1;
  } else {
    b.neck1.rotation.x = -0.15;
    b.head.rotation.x = 0.2;
    b.head.rotation.z = -0.25; // 머리를 조금 든다
    b.neck2.rotation.z = -0.2;
  }
  for (const sd of ['.L', '.R']) {
    const up = sd === '.L'; // 위에 놓인 쪽 다리
    b['upperArm' + sd].rotation.z = up ? -0.42 : 0.05; // 위쪽 다리는 바닥으로 늘어진다
    b['thigh' + sd].rotation.z = up ? -0.42 : 0.05;
    b['hindPaw' + sd].rotation.x = 0.5;
    if (asleep) {
      // 잘 때는 다리를 뻗지 않고 접어서 몸 쪽으로 당긴다: 앞발은 턱 밑, 무릎은 배 쪽
      b['upperArm' + sd].rotation.x = up ? 0.25 : 0.4;
      b['forearm' + sd].rotation.x = up ? -1.5 : -1.75;
      b['carpus' + sd].rotation.x = 1.0;
      b['thigh' + sd].rotation.x = up ? -0.85 : -0.7;
      b['shin' + sd].rotation.x = up ? 0.9 : 0.8;
      b['hock' + sd].rotation.x = -0.7;
      continue;
    }
    b['upperArm' + sd].rotation.x = up ? -0.5 : -0.25;
    b['forearm' + sd].rotation.x = up ? -0.35 : -0.2;
    b['carpus' + sd].rotation.x = 0.6;
    b['thigh' + sd].rotation.x = up ? -0.35 : -0.1;
    b['shin' + sd].rotation.x = up ? 0.25 : 0.1;
    b['hock' + sd].rotation.x = -0.3;
  }
  layTail(cat, 0, [0.1, 0, 0, 0], 0);
  for (let i = 1; i <= TAIL_BONES; i++) {
    cat.bones[`tail${i}`].rotation.z = 0; // 꼬리는 바닥을 따라 뒤로
    if (asleep && i >= 2) cat.bones[`tail${i}`].rotation.x -= 0.3; // 잘 때는 다리 쪽으로 말아 붙인다
  }
  settle(cat, [['hips', 0.05], ['spine1', 0.056], ['spine2', 0.057], ['spine3', 0.052], ['chest', 0.048], ['head', 0.042 * P.headScale], ['shin.R', 0.02], ['forearm.R', 0.016], ...tailPts(0.014)]);
}

function poseCurl(cat: Cat) {
  poseSide(cat, true);
  const b = cat.bones;
  b.hips.rotation.z = 1.4;
  b.spine1.rotation.x = 0.34;
  b.spine2.rotation.x = 0.4;
  b.spine3.rotation.x = 0.43;
  b.chest.rotation.x = 0.34;
  b.neck1.rotation.x = 0.38;
  b.neck2.rotation.x = 0.38;
  b.head.rotation.x = 0.28;
  settle(cat, [['hips', 0.05], ['spine2', 0.057], ['chest', 0.048], ['head', 0.042 * cat.proportions.headScale]]);
  // 앞발은 턱 밑으로 모으고 뒷발은 배 앞에 둔다. 관절 각도만 쓰면 몸을 만 만큼 앞발이 뒤로 돌아가 뒷발과 한데 엉킨다.
  // 몸 기준 방향(배 쪽 = +x): 위팔은 배 옆을 따라 뒤로, 아래팔은 턱 쪽으로 접는다. 손목 꺾임은 그대로 둔다
  for (const [sd, dy] of [['.L', -0.1], ['.R', 0.05]] as const) {
    aim(cat, 'upperArm' + sd, 'forearm' + sd, 0.8, dy, -0.6);
    aim(cat, 'forearm' + sd, 'carpus' + sd, 0.05, dy * 0.5, 1);
  }
  wrapTail(cat, 1, 0.42, 0.49);
}

type Knob = [THREE.Euler, 'x' | 'y' | 'z', number, number];
/** 좌표 하강: 각 관절 각도를 조금씩 움직여 err 가 줄어드는 쪽으로 간다 (범위 안에서) */
function descend(cat: Cat, knobs: Knob[], err: () => number, step0 = 0.25) {
  const measure = () => {
    cat.group.updateMatrixWorld(true);
    return err();
  };
  let best = measure();
  for (let step = step0; step > 0.003; step *= 0.6) {
    for (const [r, ax, lo, hi] of knobs) {
      for (const d of [step, -step]) {
        const old = r[ax];
        r[ax] = Math.min(hi, Math.max(lo, old + d));
        const e = measure();
        if (e < best) best = e;
        else r[ax] = old;
      }
    }
  }
  return best;
}

const plantP = new THREE.Vector3();
/** 앞발을 지금 자리 바로 아래 바닥에 디딘다 (몸을 기울인 뒤 발이 뜨거나 파묻히지 않게) */
function plantFront(cat: Cat, sides: string[] = ['.L', '.R']) {
  const floorY = cat.group.position.y + PAW_H * cat.proportions.scale;
  for (const sd of sides) {
    cat.group.updateMatrixWorld(true);
    cat.bones['frontPaw' + sd].getWorldPosition(plantP);
    plantP.y = floorY;
    stepPaw(cat, sd, plantP.clone());
  }
}

/**
 * 앞발을 spot(월드)에 딛는다. 팔은 두 마디 IK 로 맞추고, 손목(발허리)은 거의 수직으로, 발가락은 앞으로 눕혀 발바닥이 바닥에 붙게 한다.
 * (IK 만 쓰면 발이 팔뚝 기울기를 따라 꺾여 발바닥이 앞을 본다)
 */
function stepPaw(cat: Cat, sd: string, spot: THREE.Vector3) {
  const b = cat.bones;
  for (let i = 0; i < 3; i++) {
    cat.group.updateMatrixWorld(true);
    solvePaw(b['upperArm' + sd], b['forearm' + sd], b['frontPaw' + sd], spot);
    aim(cat, 'carpus' + sd, 'frontPaw' + sd, 0, -1, 0.2);
    aim(cat, 'frontPaw' + sd, null, 0, -0.08, 1);
  }
}

/**
 * 뒷머리 긁기: 앉아서 왼쪽 엉덩이에 무게를 싣고, 오른 뒷발을 들어 오른 귀 뒤를 긁는다.
 * 고개는 발 쪽으로 숙이고 기울여 귀를 발에 갖다 댄다. stroke = 0..1 발을 위아래로 빠르게 긁는 움직임
 */
function poseScratch(cat: Cat, stroke: number) {
  poseSit(cat);
  const b = cat.bones;
  const P = cat.proportions;
  const s = P.scale;
  const k = s * P.headScale;
  // 엉덩이는 왼쪽에 무게를 싣고(오른 엉덩이가 들려 다리가 자유롭다), 윗몸은 오른쪽(긁는 쪽)으로 휘어 귀를 발 쪽으로 낮춘다
  b.hips.rotation.z = -0.1;
  b.spine3.rotation.z = -0.12;
  b.chest.rotation.z = -0.12;
  // 몸을 더 세워 가슴·머리를 골반 위로 끌어온다 (귀가 뒷발에 가까워진다). 앞발은 아래에서 다시 딛는다
  b.hips.rotation.x -= 0.22;
  // 앉기에서 옆으로 퍼뜨린 엉덩이를 조금 되돌린다 (늘린 골반 밑에서는 다리가 짧아진다)
  b.hips.scale.set(1.12, 1.06, 1);
  b.chest.scale.x = 1 / (1.12 * 1.1 * 0.8);
  b.chest.scale.y = 1 / 1.06;
  // 고개: 아래로, 오른쪽으로 숙이고 오른 귀가 아래로 가게 기울인다
  b.neck1.rotation.x += 0.25;
  b.neck2.rotation.x += 0.15;
  b.neck1.rotation.z = -0.18;
  b.neck2.rotation.z = -0.22;
  b.head.rotation.z = -0.45;
  b.head.rotation.y = -0.25;
  b.neck1.rotation.y = -0.35;
  b.neck2.rotation.y = -0.35;
  // 오른 뒷다리는 지그재그로 접는다: 넓적다리는 앞·위·바깥으로 들어 무릎이 가슴 옆에 오고, 정강이는 뒤·위로 올라가
  // 발꿈치(hock)가 목 뒤에 오며, 발허리는 다시 앞·위로 꺾여 발가락이 귀 뒤를 긁는다. (정강이~발을 일자로 펴면 막대처럼 보인다)
  aim(cat, 'thigh.R', 'shin.R', -0.45, 0.3, 1);
  aim(cat, 'shin.R', 'hock.R', -0.15, 1, -0.55);
  aim(cat, 'hock.R', 'hindPaw.R', -0.05, 0.6, 0.8);
  aim(cat, 'hindPaw.R', null, 0, 0.25, 1);
  // 발이 닿을 곳: 오른 귀 밑동의 바깥·뒤쪽 (귀 본 기준, 몸 방향으로 잰다). 긁을 때 위아래로 오간다
  const off = new THREE.Vector3(-0.014, -0.02 + 0.014 * stroke, -0.016 - 0.006 * stroke).multiplyScalar(k);
  const earP = new THREE.Vector3(), root = new THREE.Vector3(), footP = new THREE.Vector3();
  cat.group.updateMatrixWorld(true);
  b['thigh.R'].getWorldPosition(root);
  const reach = b['hindPaw.R'].getWorldPosition(footP).distanceTo(root); // 지그재그로 접은 다리의 길이
  const target = () => reachT.copy(off).applyQuaternion(cat.group.quaternion).add(b['ear.R'].getWorldPosition(earP));
  // 1) 고개·윗몸: 귀가 접은 다리가 닿는 거리 근처에 오도록 숙이고 돌린다
  const bend0 = [b.spine3, b.chest, b.neck1, b.neck2, b.head].map((bone) => [bone.rotation, bone.rotation.clone()] as const);
  const err = () => {
    const over = Math.abs(target().distanceTo(root) - reach) - 0.1 * reach;
    let e = over > 0 ? over * over * 4 : 0;
    let bend = 0;
    for (const [r, r0] of bend0) bend += (r.x - r0.x) ** 2 + (r.y - r0.y) ** 2 + (r.z - r0.z) ** 2;
    e += (0.004 * k) ** 2 * bend;
    return e;
  };
  const nk1 = b.neck1.rotation.x, nk2 = b.neck2.rotation.x;
  descend(cat, [
    [b.neck1.rotation, 'x', nk1 - 0.2, nk1 + 0.6], [b.neck2.rotation, 'x', nk2 - 0.2, nk2 + 0.6],
    [b.neck1.rotation, 'y', -0.7, 0.1], [b.neck2.rotation, 'y', -0.7, 0.1],
    [b.spine3.rotation, 'x', 0, 0.3], [b.chest.rotation, 'x', 0, 0.3],
    [b.spine3.rotation, 'z', -0.4, 0], [b.chest.rotation, 'z', -0.4, 0],
    [b.head.rotation, 'z', -0.9, -0.1], [b.head.rotation, 'y', -0.7, 0.1],
  ], err);
  // 2) 다리: 접은 모양을 크게 벗어나지 않는 범위에서 관절을 움직여 발가락을 귀 뒤에 댄다
  const leg: [THREE.Euler, 'x' | 'y' | 'z', number][] = [
    [b['thigh.R'].rotation, 'x', 0.9], [b['thigh.R'].rotation, 'y', 0.6], [b['thigh.R'].rotation, 'z', 0.6],
    [b['shin.R'].rotation, 'x', 0.8], [b['hock.R'].rotation, 'x', 0.8],
  ];
  const leg0 = leg.map(([r, ax]) => r[ax]);
  descend(cat, leg.map(([r, ax, w], n) => [r, ax, leg0[n] - w, leg0[n] + w] as Knob), () => {
    let dev = 0;
    leg.forEach(([r, ax], n) => (dev += (r[ax] - leg0[n]) ** 2));
    return b['hindPaw.R'].getWorldPosition(footP).distanceToSquared(target()) + (0.006 * k) ** 2 * dev;
  });
  // 발가락은 귀 쪽으로 오므린다
  b['hindPaw.R'].rotation.x -= 0.3 + 0.3 * stroke;
  // 남은 다리로 바닥을 딛는다
  settle(cat, [['hips', 0.05], ['hindPaw.L', PAW_H]]);
  plantFront(cat);
  face.blink = 0.55 + 0.25 * stroke;
  face.earBack = 0.25;
}

/**
 * 가랑이 그루밍 ("첼로 자세"): 오른 엉덩이로 기대앉아 몸을 뒤로 젖히고, 왼 뒷다리를 하늘로 쭉 뻗는다.
 * 등을 둥글게 말아 고개를 배 아래쪽(가랑이)으로 숙여 핥는다. lick = 0..1
 */
function poseGroinGroom(cat: Cat, lick: number) {
  poseSit(cat);
  const b = cat.bones;
  const P = cat.proportions;
  const s = P.scale;
  const k = s * P.headScale;
  // 윗몸을 뒤로 젖혀 거의 세우고, 오른쪽 엉덩이로 기댄다
  b.hips.rotation.x -= 0.5;
  b.hips.rotation.z = 0.28;
  b.hips.scale.set(1.15, 1.08, 1); // 앉기에서 옆으로 퍼진 엉덩이를 조금 되돌린다 (한쪽으로 기대앉는다)
  b.chest.scale.x = 1 / (1.15 * 1.1 * 0.8);
  b.chest.scale.y = 1 / 1.08;
  // 등을 배 쪽으로 둥글게 만다 (C 자)
  for (const name of ['spine1', 'spine2', 'spine3', 'chest']) b[name].rotation.x += 0.12;
  // 왼 뒷다리는 하늘로 (옆·앞으로 살짝 벌려서)
  aim(cat, 'thigh.L', 'shin.L', 0.8, 0.45, 0.4);
  aim(cat, 'shin.L', 'hock.L', 0.4, 0.92, 0.05);
  aim(cat, 'hock.L', 'hindPaw.L', 0.2, 1, -0.05);
  aim(cat, 'hindPaw.L', null, 0.1, 1, -0.15);
  // 오른 뒷다리는 바닥에 눕혀 앞으로 내놓는다
  aim(cat, 'thigh.R', 'shin.R', -0.45, -0.25, 0.85);
  aim(cat, 'shin.R', 'hock.R', -0.15, -0.35, -0.9);
  aim(cat, 'hock.R', 'hindPaw.R', -0.2, -0.15, 0.95);
  aim(cat, 'hindPaw.R', null, -0.2, -0.1, 1);
  settle(cat, [['hips', 0.052], ['spine1', 0.055], ['thigh.R', 0.03], ['shin.R', 0.02], ['hindPaw.R', PAW_H], ...tailPts(0.014)]);
  // 입이 닿을 곳: 들어 올린 다리 안쪽 가랑이. 목이 짧아서 등을 둥글게 말아 닿는다 (실제 고양이도 뒤통수만 보일 만큼 파묻는다).
  // 머리가 몸속에 묻히지 않게 몸통 뼈와 거리를 둔다
  cat.group.updateMatrixWorld(true);
  const target = b['thigh.L'].getWorldPosition(new THREE.Vector3())
    .add(new THREE.Vector3(-0.01, 0.03, 0.035).multiplyScalar(s).applyQuaternion(cat.group.quaternion));
  // 입술 앞: 머리 관절에서 앞·아래 (머리 크기 비례). 머리 본의 회전만 쓴다 (크기는 쓰지 않는다)
  const mouth = new THREE.Vector3(0, -0.017, 0.062).multiplyScalar(k);
  const headP = new THREE.Vector3(), boneP = new THREE.Vector3();
  const err = () => {
    b.head.getWorldQuaternion(reachQ);
    reachP.copy(mouth).applyQuaternion(reachQ).add(b.head.getWorldPosition(headP));
    let e = reachP.distanceToSquared(target);
    b.head.getWorldPosition(headP);
    for (const name of ['spine1', 'spine2', 'spine3']) {
      const gap = 0.05 * s - headP.distanceTo(b[name].getWorldPosition(boneP));
      if (gap > 0) e += 2 * gap * gap;
    }
    return e;
  };
  // 범위는 지금 각도 기준 (앉기에서 목은 이미 뒤로 젖혀져 음수다)
  const around = (r: THREE.Euler, lo: number, hi: number): Knob => [r, 'x', r.x + lo, r.x + hi];
  const n1 = b.neck1.rotation, n2 = b.neck2.rotation, hd = b.head.rotation;
  const knobs: Knob[] = [
    around(b.spine1.rotation, 0, 0.4), around(b.spine2.rotation, 0, 0.5), around(b.spine3.rotation, 0, 0.6), around(b.chest.rotation, 0, 0.6),
    around(n1, -0.1, 1.7), around(n2, -0.1, 1.7), around(hd, -0.4, 1.4),
    [n2, 'y', -0.6, 0.6], [hd, 'y', -0.6, 0.6], [hd, 'z', -0.6, 0.6],
  ];
  // 목을 얼마나 숙일지 몇 가지로 먼저 대 보고 가장 가까운 데서 시작한다
  const [a1, a2, a3] = [n1.x, n2.x, hd.x];
  let first = Infinity, pick = [a1, a2, a3];
  for (const d1 of [0, 0.5, 1, 1.5]) for (const d2 of [0, 0.5, 1, 1.5]) for (const d3 of [0, 0.6, 1.2]) {
    [n1.x, n2.x, hd.x] = [a1 + d1, a2 + d2, a3 + d3];
    cat.group.updateMatrixWorld(true);
    const e = err();
    if (e < first) [first, pick] = [e, [n1.x, n2.x, hd.x]];
  }
  [n1.x, n2.x, hd.x] = pick;
  descend(cat, knobs, err);
  b.head.rotation.x += 0.08 * lick; // 핥을 때 고개를 까딱인다
  b.jaw.rotation.x = 0.12 + 0.1 * lick;
  cat.setTongue(0.4 + 0.6 * lick);
  // 앞발은 엉덩이 앞쪽 바닥을 짚어 몸을 받친다
  const floorY = cat.group.position.y + PAW_H * s;
  const hipsP = b.hips.getWorldPosition(new THREE.Vector3());
  for (const [sd, x] of [['.L', 0.045], ['.R', -0.035]] as const) {
    const spot = new THREE.Vector3(x * s, 0, 0.11 * s).applyQuaternion(cat.group.quaternion).add(hipsP).setY(floorY);
    stepPaw(cat, sd, spot);
  }
  face.blink = 0.5;
}

function poseHairball(cat: Cat, heave: number) {
  poseCrouch(cat, 0);
  const b = cat.bones;
  b.spine1.rotation.x += 0.12 * heave;
  b.spine2.rotation.x += 0.17 * heave;
  b.chest.rotation.x -= 0.15 * heave;
  b.neck1.rotation.x += 0.31 + 0.24 * heave;
  b.neck2.rotation.x += 0.22 * heave;
  b.head.rotation.x -= 0.18 + 0.12 * heave;
  b.jaw.rotation.x = 0.08 + 0.49 * heave;
  face.earBack = 0.3 + 0.26 * heave;
  face.blink = 0.86 * heave;
}

/** 놀이 준비 자세: 뒷다리는 반쯤 접고 앞다리는 거의 펴서 가슴을 들고 있는다 (사냥 자세처럼 가슴이 바닥에 닿지 않게). low = 0..1 더 웅크림 */
function poseReady(cat: Cat, low: number, elbow = 0) {
  const b = cat.bones;
  const s = cat.proportions.scale;
  const thighW = -0.7 - 0.25 * low, shinW = 0.55 + 0.25 * low, hockW = -0.55 - 0.2 * low;
  const apply = (th: number) => {
    b.hips.position.copy(cat.rest.hips);
    b.hips.rotation.x = th;
    b.spine2.rotation.x = 0.03;
    b.spine3.rotation.x = -0.03;
    foldHind(cat, th, thighW, shinW, hockW, 0.12);
    b.hips.position.y += PAW_H * s - worldY(cat, 'hindPaw.L');
    // 앞다리: 조금만 굽혀 거의 수직으로 버틴다
    for (const sd of ['.L', '.R']) {
      b['scapula' + sd].rotation.x = -th * 0.6;
      b['upperArm' + sd].rotation.x = -th * 0.4 + 0.25 + 0.15 * low + 0.4 * elbow;
      b['forearm' + sd].rotation.x = -0.45 - 0.25 * low - 0.7 * elbow;
      b['carpus' + sd].rotation.x = 0.2;
    }
    return worldY(cat, 'frontPaw.L') - PAW_H * s;
  };
  apply(bisect(apply, -0.6, 0.6));
  b.neck1.rotation.x = 0.15;
  b.neck2.rotation.x = 0.05;
  // 꼬리는 뒤로 낮게, 끝만 살짝 든다
  b.tail1.rotation.x = 0.45;
  b.tail2.rotation.x = 0.15;
  b.tail4.rotation.x = -0.15;
}

const playP = new THREE.Vector3(), playA = new THREE.Vector3(), playB = new THREE.Vector3();
const blendQ = new THREE.Quaternion();
/** aim 한 자세와 지금 자세를 w 만큼 섞는다 (부모부터 차례로 부른다) */
function aimBlend(cat: Cat, bone: string, child: string | null, x: number, y: number, z: number, w: number) {
  if (w <= 0) return;
  const q = cat.bones[bone].quaternion;
  blendQ.copy(q);
  aim(cat, bone, child, x, y, z);
  q.copy(blendQ.slerp(q, w));
}
/** 몸 기준 좌표(몸 앞 = +z, 크기 비례)를 월드 좌표로 */
const bodyPoint = (cat: Cat, out: THREE.Vector3, x: number, y: number, z: number) =>
  cat.group.localToWorld(out.set(x, y, z).multiplyScalar(cat.proportions.scale));
/** 몸 앞 바닥(실타래가 놓이는 곳) */
const YARN_AHEAD = 0.21;

/**
 * 실타래 놀이. phase = 0..1 (한 번 치기 또는 한 번 덮치기)
 * bat: 오른 앞발을 들어 올렸다가(0~0.3) 앞·아래로 휘둘러 실타래를 치고(~0.48) 옆으로 쓸고 돌아온다.
 * pounce: 웅크렸다가(0~0.15) 몸을 쭉 펴고 앞발을 뻗어 날아가(~0.75) 앞발부터 내려앉는다. 몸의 위치는 roaming 이 옮긴다.
 */
function posePlay(cat: Cat, mode: 'bat' | 'pounce', phase: number) {
  const b = cat.bones;
  bodyPoint(cat, playA, 0, 0.03, YARN_AHEAD); // 실타래
  if (mode === 'bat') {
    const strike = pulse(phase, 0.25, 0.46, 0.55, 0.85);
    poseReady(cat, 0.35);
    // 치는 순간 무게를 앞으로 싣고 어깨를 낮춘다
    b.hips.rotation.x += 0.05 * strike;
    b.chest.rotation.x += 0.08 * strike;
    cat.group.updateMatrixWorld(true);
    // 발이 지나는 길: 딛은 자리 → 들어 올림 → 실타래 → 옆으로 쓸기 → 딛은 자리
    const paw = b['frontPaw.R'];
    const planted = paw.getWorldPosition(playB).clone();
    const keys: [number, THREE.Vector3][] = [
      [0, planted],
      [0.3, bodyPoint(cat, new THREE.Vector3(), -0.05, 0.14, 0.17)],
      [0.48, bodyPoint(cat, new THREE.Vector3(), -0.02, 0.035, YARN_AHEAD - 0.015)],
      [0.6, bodyPoint(cat, new THREE.Vector3(), 0.025, 0.03, YARN_AHEAD - 0.03)],
      [0.9, planted],
      [1, planted],
    ];
    let i = 0;
    while (i < keys.length - 2 && phase > keys[i + 1][0]) i++;
    const [t0, p0] = keys[i], [t1, p1] = keys[i + 1];
    playP.lerpVectors(p0, p1, smooth01((phase - t0) / (t1 - t0)));
    for (let n = 0; n < 2; n++) {
      cat.group.updateMatrixWorld(true);
      solvePaw(b['upperArm.R'], b['forearm.R'], paw, playP);
    }
    // 발바닥은 아래(실타래 쪽)를 향하고, 들어 올릴 때는 손목을 꺾는다
    const lift = pulse(phase, 0.05, 0.28, 0.32, 0.45);
    b['carpus.R'].rotation.x = 0.2 + 0.7 * lift;
    paw.rotation.x = 0.3 * lift;
    gazeAt(cat, playA, 1);
    face.earBack = 0.12 * strike;
  } else {
    // 0~0.15 웅크림 → 0.2~0.7 쭉 뻗고 날아감 → 0.75~1 내려앉음
    const gather = pulse(phase, 0, 0.12, 0.16, 0.26);
    const reach = pulse(phase, 0.14, 0.3, 0.68, 0.92);
    poseReady(cat, 0.4 + 0.6 * gather);
    b.hips.position.y -= 0.012 * cat.proportions.scale * gather;
    // 몸을 쭉 편다: 앞다리는 앞으로 뻗고, 뒷다리는 뒤로 차 낸다
    for (const sd of ['.L', '.R']) {
      b['upperArm' + sd].rotation.x -= 1.15 * reach;
      b['forearm' + sd].rotation.x += 0.4 * reach;
      b['carpus' + sd].rotation.x -= 0.15 * reach;
      b['frontPaw' + sd].rotation.x += 0.4 * reach; // 발톱을 세우듯 발끝을 아래로
    }
    // 뒷다리: 접혀 있던 무릎·발목을 펴서 뒤로 길게 끈다 (월드 방향으로 겨눈 자세와 섞는다)
    for (const sd of ['.L', '.R']) {
      aimBlend(cat, 'thigh' + sd, 'shin' + sd, 0, -0.45, -1, reach);
      aimBlend(cat, 'shin' + sd, 'hock' + sd, 0, -0.3, -1, reach);
      aimBlend(cat, 'hock' + sd, 'hindPaw' + sd, 0, -0.15, -1, reach);
      aimBlend(cat, 'hindPaw' + sd, null, 0, -0.6, -1, reach);
    }
    b.hips.rotation.x -= 0.12 * reach; // 등이 곧게 펴진다
    b.spine2.rotation.x -= 0.04 * reach;
    b.tail1.rotation.x -= 0.35 * reach; // 꼬리는 뒤로 수평
    b.tail2.rotation.x -= 0.1 * reach;
    gazeAt(cat, playA, 1);
    face.earBack = 0.2 * reach;
  }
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

/** 두 발로 서기(미어캣 자세): 엉덩이로 앉아 윗몸을 세우고 앞발을 가슴 앞에 늘어뜨린다 */
function poseStand(cat: Cat, sway: number) {
  const b = cat.bones;
  const s = cat.proportions.scale;
  const th = -1.22 + 0.02 * sway;
  const curve = 0.05;
  b.hips.rotation.x = th;
  b.hips.scale.x = 1.25;
  b.spine3.scale.x = 0.8;
  b.chest.scale.x = 1 / (1.25 * 0.8);
  b.spine1.rotation.x = curve;
  b.spine2.rotation.x = curve;
  b.spine3.rotation.x = curve;
  b.chest.rotation.x = curve * 0.5;
  const chestW = th + curve * 3.5;
  foldHind(cat, th, -1.1, 0.35, -1.15, 0.16);
  for (const sd of ['.L', '.R']) b['scapula' + sd].rotation.x = -chestW * 0.4;
  b.neck1.rotation.x = -chestW * 0.35 - 0.02;
  b.neck2.rotation.x = -chestW * 0.3 - 0.05;
  b.head.rotation.x = -chestW * 0.35 + 0.12;
  b.hips.position.y += PAW_H * s - worldY(cat, 'hindPaw.L');
  // 앞다리는 몸 기준 방향으로 잡는다 (가슴이 거의 서 있어 관절 각도로 적으면 아래팔이 가슴 속으로 들어간다):
  // 위팔은 아래·조금 앞으로, 아래팔은 가슴에서 떨어져 앞으로 내밀고, 손목은 힘을 빼 아래로 늘어뜨린다
  for (const sd of ['.L', '.R']) {
    const sg = sd === '.L' ? 1 : -1;
    const k = sd === '.L' ? 1 : 0.86;
    aim(cat, 'upperArm' + sd, 'forearm' + sd, sg * 0.05, -1, 0.45);
    aim(cat, 'forearm' + sd, 'carpus' + sd, -sg * 0.08, 0.25 * k + 0.03 * sway, 1);
    aim(cat, 'carpus' + sd, 'frontPaw' + sd, 0, -1, 0.35 * k);
    aim(cat, 'frontPaw' + sd, null, 0, -1, -0.15);
  }
  wrapTail(cat, 1, 0.25, 0.12); // 꼬리는 뒤로 길게 깔아 균형을 잡는다
}
/** 사냥 자세: 몸을 바닥 가까이 낮추고 머리를 앞으로 뺀다. wig = 덮치기 직전 엉덩이 흔들기 (-1..1) */
function poseCrouch(cat: Cat, wig: number) {
  const b = cat.bones;
  const s = cat.proportions.scale;
  const th = 0.08; // 엉덩이가 어깨보다 조금 높다
  b.hips.rotation.x = th;
  b.spine2.rotation.x = 0.04;
  b.spine3.rotation.x = -0.05;
  b.chest.rotation.x = -0.05;
  const chestW = th - 0.06;
  foldHind(cat, th, -0.62, 0.5, -0.5, 0.14);
  b.hips.position.y += PAW_H * s - worldY(cat, 'hindPaw.L');
  // 앞다리: 팔꿈치를 뒤로 빼며 접는다. 앞발이 바닥에 닿는 접힘 정도를 찾는다
  const front = (a: number) => {
    for (const sd of ['.L', '.R']) {
      b['scapula' + sd].rotation.x = -chestW;
      b['upperArm' + sd].rotation.x = a;
      b['forearm' + sd].rotation.x = -1.75 * a;
      b['carpus' + sd].rotation.x = 0.55 * a;
      b['frontPaw' + sd].rotation.x = 0.2 * a;
    }
    return PAW_H * s - worldY(cat, 'frontPaw.L');
  };
  front(bisect(front, 0, 1.3));
  // 머리는 낮게, 앞을 똑바로 본다
  b.neck1.rotation.x = 0.3 - chestW * 0.5;
  b.neck2.rotation.x = 0.05 - chestW * 0.5;
  b.head.rotation.x = -0.3;
  // 엉덩이만 좌우로 흔든다 (허리에서 되돌려 앞몸은 가만히 있다)
  b.hips.rotation.y = 0.07 * wig;
  b.spine1.rotation.y = -0.045 * wig;
  b.spine2.rotation.y = -0.025 * wig;
  // 꼬리는 뒤로 낮게 뻗는다
  b.tail1.rotation.x = 0.55;
  b.tail2.rotation.x = 0.25;
  b.tail3.rotation.x = 0.1;
}

/** 등 세우기(놀라거나 위협할 때): 다리를 곧게 펴고 등을 활처럼 올린다. 귀는 눕고 꼬리는 선다 */
function poseArch(cat: Cat, hiss: number) {
  const b = cat.bones;
  const s = cat.proportions.scale;
  const c = 0.33;
  const apply = (th: number) => {
    b.hips.position.copy(cat.rest.hips);
    b.hips.rotation.x = th;
    b.spine1.rotation.x = c;
    b.spine2.rotation.x = c;
    b.spine3.rotation.x = c;
    b.chest.rotation.x = c * 0.6;
    const chestW = th + c * 3.6;
    foldHind(cat, th, 0.1, 0.04, 0.1); // 발끝으로 서듯 다리를 편다
    for (const sd of ['.L', '.R']) {
      b['scapula' + sd].rotation.x = -chestW * 0.5;
      b['upperArm' + sd].rotation.x = -chestW * 0.5 - 0.05;
      b['forearm' + sd].rotation.x = 0.05;
    }
    // 머리는 낮추고 앞을 노려본다
    b.neck1.rotation.x = -chestW * 0.2 + 0.1;
    b.neck2.rotation.x = -chestW * 0.3;
    b.head.rotation.x = -chestW * 0.5 + 0.1;
    b.hips.position.y += PAW_H * s - worldY(cat, 'hindPaw.L');
    return worldY(cat, 'frontPaw.L') - PAW_H * s;
  };
  const th = bisect(apply, -1.0, 0.3);
  apply(th);
  // 꼬리: 뿌리에서 세웠다가 끝이 뒤로 넘어간다
  b.tail1.rotation.x = 1.5 - th;
  b.tail2.rotation.x = 0.5;
  b.tail3.rotation.x = 0.3;
  for (let i = 4; i <= TAIL_BONES; i++) b[`tail${i}`].rotation.x = -0.16;
  b.jaw.rotation.x = 0.16 + 0.14 * hiss; // 하악
  face.earBack = 0.55;
}

/** 하품: 앉아서 고개를 들고 입을 크게 벌린다. a = 0..1 벌린 정도 */
function poseYawn(cat: Cat, a: number) {
  poseSit(cat);
  const b = cat.bones;
  b.neck2.rotation.x -= 0.12 * a;
  b.head.rotation.x -= 0.3 * a;
  b.jaw.rotation.x = 0.62 * a;
  cat.setTongue(0.35 * smooth01(a * 1.4 - 0.4)); // 다 벌렸을 때 혀가 조금 나온다
  face.blink = smooth01(a * 1.6); // 눈은 입보다 먼저 감긴다
  face.earBack = 0.4 * a;
}

/** 야옹: 앉아서 이쪽을 보며 운다. a = 0..1 입 벌린 정도 */
function poseMeow(cat: Cat, a: number) {
  poseSit(cat);
  cat.bones.jaw.rotation.x = 0.3 * a;
  cat.setTongue(0.12 * a);
  face.blink = 0.3 * a; // 울 때 눈을 살짝 찡그린다
}

// ---------------- 시선 ----------------
const gF = new THREE.Vector3(), gD = new THREE.Vector3(), gP = new THREE.Vector3(), gQ = new THREE.Quaternion();
// [본, 남은 각도 가운데 이 마디가 맡는 비율, 이 마디가 돌 수 있는 한도]. 목에서 먼저 돌고 머리가 나머지를 맡는다
const GAZE_CHAIN: [string, number, number][] = [['neck1', 0.22, 0.4], ['neck2', 0.42, 0.55], ['head', 1, 0.9]];
/** 목·머리·눈을 돌려 target(월드 좌표)을 바라보게 한다. 몸 뒤쪽은 돌아보지 못하고 가는 데까지만 본다 */
function gazeAt(cat: Cat, target: THREE.Vector3, weight: number) {
  const b = cat.bones;
  let k = weight;
  for (let n = 0; n < GAZE_CHAIN.length; n++) {
    const [name, frac, max] = GAZE_CHAIN[n];
    cat.group.updateMatrixWorld(true);
    b.head.getWorldPosition(gP);
    gF.set(0, 0, 1).applyQuaternion(b.head.getWorldQuaternion(qA)); // 얼굴이 향한 쪽
    gD.copy(target).sub(gP);
    if (gD.lengthSq() < 1e-8) return;
    const ang = gF.angleTo(gD.normalize());
    if (n === 0) k *= 1 - smooth01((ang - 2.2) / 0.6); // 거의 등 뒤면 돌아보기를 포기한다
    if (ang < 1e-4 || k < 1e-3) break;
    qD.setFromUnitVectors(gF, gD);
    gQ.identity().slerp(qD, (Math.min(ang * frac, max) / ang) * k);
    const bone = b[name];
    bone.getWorldQuaternion(qA);
    bone.parent!.getWorldQuaternion(qB);
    bone.quaternion.copy(qB.invert().multiply(gQ.multiply(qA)));
  }
  // 머리가 못 다 돌린 만큼은 눈알이 맡는다
  cat.group.updateMatrixWorld(true);
  gD.copy(target).sub(b.head.getWorldPosition(gP)).applyQuaternion(b.head.getWorldQuaternion(qA).invert());
  const yaw = Math.atan2(gD.x, gD.z), pitch = -Math.atan2(gD.y, Math.hypot(gD.x, gD.z));
  for (const e of ['eye.L', 'eye.R']) {
    b[e].rotation.y = Math.max(-0.32, Math.min(0.32, yaw)) * k;
    b[e].rotation.x = Math.max(-0.22, Math.min(0.22, pitch)) * k;
  }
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

interface GaitFit { rest: Cat['rest']; A: number; hk: number; stride: number; miss: number; ys: Float32Array; touchdown: number[] }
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
  return cat.group.worldToLocal(cat.bones[name].getWorldPosition(tmp)).z;
}

const gaitCache = new Map<Gait, GaitFit>();
/** 체형에 맞춘 보행 값. 앞발과 뒷발의 보폭을 같게 하고, 걷기는 뒷발이 앞발 자국에 내려오도록 각도를 구한다 */
function gaitParams(cat: Cat, G: Gait): GaitFit {
  const P = cat.proportions;
  const hit = gaitCache.get(G);
  if (hit?.rest === cat.rest) return hit;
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
  const touchdown = PAWS.map((paw, i) => zAt(A, m.hk, G.off[i], paw));
  const out: GaitFit = { rest: cat.rest, A, ...m, ys, touchdown };
  cat.resetPose();
  gaitCache.set(G, out);
  return out;
}

function poseGait(cat: Cat, G: Gait, t: number, speed: number) {
  const fit = gaitParams(cat, G);
  const rate = G.rate * speed;
  setGaitPose(cat, G, fit.A, fit.hk, t * rate, fit.ys);
  if (!G.run) plantWalkPaws(cat, G, fit, t * rate);
  gait.amp = fit.A;
  gait.miss = fit.miss;
  gait.speed = (fit.stride / G.beta) * rate;
}

const legRoot = new THREE.Vector3(), knee = new THREE.Vector3(), foot = new THREE.Vector3();
const targetFoot = new THREE.Vector3(), legAxis = new THREE.Vector3(), bendAxis = new THREE.Vector3();
const targetKnee = new THREE.Vector3(), fromJoint = new THREE.Vector3(), toJoint = new THREE.Vector3();
const localFoot = new THREE.Vector3();
const jointRotation = new THREE.Quaternion(), parentRotation = new THREE.Quaternion(), pawRotation = new THREE.Quaternion();
const localRotation = new THREE.Quaternion();

function rotateTowards(bone: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3) {
  jointRotation.setFromUnitVectors(from.normalize(), to.normalize());
  bone.parent!.getWorldQuaternion(parentRotation);
  bone.quaternion.premultiply(localRotation.copy(parentRotation).invert().multiply(jointRotation).multiply(parentRotation));
}

function plantWalkPaws(cat: Cat, G: Gait, fit: GaitFit, cycle: number) {
  const P = cat.proportions;
  // 무릎과 팔꿈치가 뻗을 여유를 주고, 발 끝점은 두 마디의 길이를 유지하며 바닥을 따라간다.
  cat.bones.hips.position.y -= (cat.genome.shortLegs ? 0.052 : 0.04) * P.scale * P.legLength;
  for (const [i, name] of PAWS.entries()) {
    const phase = cycle - G.off[i] - Math.floor(cycle - G.off[i]);
    const swing = Math.max(0, (phase - G.beta) / (1 - G.beta));
    const blend = 1 - pulse(swing, 0, 0.22, 0.78, 1);
    const side = name.slice(-2);
    const front = name.startsWith('front');
    const upper = cat.bones[(front ? 'upperArm' : 'thigh') + side];
    const lower = cat.bones[(front ? 'forearm' : 'shin') + side];
    const paw = cat.bones[name];
    paw.getWorldPosition(foot);
    paw.getWorldQuaternion(pawRotation);
    const stanceZ = fit.touchdown[i] - fit.stride * Math.min(phase / G.beta, 1);
    const plantedZ = swing > 0.5 ? fit.touchdown[i] : stanceZ;
    const floorY = cat.group.position.y + PAW_H * P.scale;
    cat.group.worldToLocal(localFoot.copy(foot));
    targetFoot.set(localFoot.x, PAW_H * P.scale, plantedZ);
    cat.group.localToWorld(targetFoot).lerp(foot, 1 - blend);
    const clearance = 0.025 * P.scale * Math.sin(Math.PI * swing);
    targetFoot.y = Math.max(targetFoot.y, floorY + clearance);
    if (front) {
      // 디딘 앞발은 발허리(손목~발)를 거의 세운다 (팔뚝을 따라 눕히면 손목이 뒤로 꺾여 보인다). 발 위치가 바뀌므로 몇 번 되풀이한다
      const goal = targetFoot.clone();
      for (let n = 0; n < 3; n++) {
        cat.group.updateMatrixWorld(true);
        solvePaw(upper, lower, paw, goal);
        aimBlend(cat, 'carpus' + side, name, 0, -1, 0.3, blend);
      }
    } else solvePaw(upper, lower, paw, targetFoot);
    paw.parent!.getWorldQuaternion(parentRotation);
    paw.quaternion.copy(parentRotation.invert().multiply(pawRotation));
  }
}

function solvePaw(upper: THREE.Bone, lower: THREE.Bone, paw: THREE.Bone, target: THREE.Vector3) {
  upper.getWorldPosition(legRoot);
  lower.getWorldPosition(knee);
  paw.getWorldPosition(foot);
  const a = knee.distanceTo(legRoot), b = foot.distanceTo(knee);
  legAxis.subVectors(target, legRoot);
  const distance = THREE.MathUtils.clamp(legAxis.length(), Math.abs(a - b) + 1e-5, a + b - 1e-5);
  legAxis.normalize();
  bendAxis.subVectors(knee, legRoot);
  bendAxis.addScaledVector(legAxis, -bendAxis.dot(legAxis)).normalize();
  const along = (a * a - b * b + distance * distance) / (2 * distance);
  targetKnee.copy(legRoot).addScaledVector(legAxis, along).addScaledVector(bendAxis, Math.sqrt(Math.max(0, a * a - along * along)));
  targetFoot.copy(legRoot).addScaledVector(legAxis, distance);
  rotateTowards(upper, fromJoint.subVectors(knee, legRoot), toJoint.subVectors(targetKnee, legRoot));
  lower.getWorldPosition(knee);
  paw.getWorldPosition(foot);
  rotateTowards(lower, fromJoint.subVectors(foot, knee), toJoint.subVectors(targetFoot, knee));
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
  qD.setFromUnitVectors(v.normalize(), vC.set(x, y, z).applyQuaternion(cat.group.quaternion).normalize());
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
    vC.set(side * Math.sin(a), 0, -Math.cos(a)).applyQuaternion(cat.group.quaternion).setLength(Math.sqrt(len * len - dy * dy)).setY(dy);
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

// 시선을 돌리지 않는 자세 (제 할 일이 있거나 눈을 감고 있다)
const NO_GAZE: ReadonlySet<AnimMode> = new Set<AnimMode>(['groom', 'yawn', 'sleep', 'run', 'arch', 'crouch', 'eat', 'curl', 'scratch', 'groinGroom', 'hairball', 'bat', 'pounce', 'drink']);
const ALWAYS_GAZE: ReadonlySet<AnimMode> = new Set<AnimMode>(['look', 'meow']);

/**
 * 자세를 만든다. dt(초)를 주면 자세가 바뀔 때 이전 자세에서 새 자세로 부드럽게 넘어간다 (화면용).
 * dt 를 주지 않으면 그 자세 그대로 (촬영·측정용).
 */
export function animateCat(cat: Cat, mode: AnimMode, t: number, speed = 1, overlay = true, gaze: Gaze | null = null, dt?: number) {
  cat.resetPose();
  gait.speed = 0;
  const target = gaze && (gaze.on || ALWAYS_GAZE.has(mode)) && !NO_GAZE.has(mode) ? gaze.target : null;
  if (mode !== 'rest') {
    animatePose(cat, mode, t, speed, overlay, !!target);
    clampTail(cat);
  }
  if (target) {
    gazeAt(cat, target, mode === 'walk' ? 0.7 : 1);
    if (mode === 'look' && overlay) {
      // 가끔 고개를 갸웃한다
      const x = (t % 9) / 9;
      cat.bones.head.rotateZ(0.3 * pulse(x, 0.3, 0.36, 0.58, 0.66) - 0.22 * pulse(x, 0.8, 0.85, 0.93, 0.98));
    }
  }
  if (dt !== undefined) blendPose(cat, `${mode}${target ? '+gaze' : ''}`, dt);
}

// ---------------- 자세 사이 넘어가기 ----------------
// 자세가 바뀐 순간의 본 상태(직전 화면)를 기억해 두고, 새 자세를 계산한 뒤 그 위에 섞는다.
// 바닥에 눕거나 일어나는 자세는 더 천천히 넘어간다.
const LYING: ReadonlySet<string> = new Set(['loaf', 'belly', 'side', 'sleep', 'curl', 'stretch', 'groinGroom']);
const QUICK: ReadonlySet<string> = new Set(['walk', 'idle', 'run', 'bat', 'pounce']);
interface Blend { key: string; from: Float32Array; last: Float32Array; age: number; dur: number; bones: THREE.Bone[] }
const blends = new WeakMap<Cat, Blend>();
const STRIDE = 10; // 쿼터니언 4 + 위치 3 + 크기 3
const bq = new THREE.Quaternion();
function blendDuration(from: string, to: string) {
  const a = from.split('+')[0], b = to.split('+')[0];
  if (a === b) return 0.45; // 시선만 켜고 꺼짐
  if (LYING.has(a) || LYING.has(b)) return 0.9;
  if (QUICK.has(a) && QUICK.has(b)) return 0.28;
  return 0.5;
}
function storePose(bones: THREE.Bone[], out: Float32Array) {
  bones.forEach((bone, i) => {
    const o = i * STRIDE;
    bone.quaternion.toArray(out, o);
    bone.position.toArray(out, o + 4);
    bone.scale.toArray(out, o + 7);
  });
}
function blendPose(cat: Cat, key: string, dt: number) {
  const bones = Object.values(cat.bones);
  let s = blends.get(cat);
  if (!s || s.bones.length !== bones.length) {
    s = { key, from: new Float32Array(bones.length * STRIDE), last: new Float32Array(bones.length * STRIDE), age: 1, dur: 0, bones };
    blends.set(cat, s);
    storePose(bones, s.last);
    return;
  }
  s.bones = bones; // 다시 만들어진 고양이도 같은 순서의 본을 갖는다
  if (key !== s.key) {
    s.from.set(s.last);
    s.dur = blendDuration(s.key, key);
    s.age = 0;
    s.key = key;
  }
  s.age += Math.min(dt, 0.1);
  if (s.age < s.dur) {
    const w = smooth01(s.age / s.dur);
    const f = s.from;
    bones.forEach((bone, i) => {
      const o = i * STRIDE;
      bq.fromArray(f, o);
      bone.quaternion.copy(bq.slerp(bone.quaternion, w));
      bone.position.set(
        f[o + 4] + (bone.position.x - f[o + 4]) * w,
        f[o + 5] + (bone.position.y - f[o + 5]) * w,
        f[o + 6] + (bone.position.z - f[o + 6]) * w,
      );
      bone.scale.set(
        f[o + 7] + (bone.scale.x - f[o + 7]) * w,
        f[o + 8] + (bone.scale.y - f[o + 8]) * w,
        f[o + 9] + (bone.scale.z - f[o + 9]) * w,
      );
    });
  }
  storePose(bones, s.last);
}

function animatePose(cat: Cat, mode: AnimMode, t: number, speed: number, overlay: boolean, gazing: boolean) {
  const b = cat.bones;
  // 자기 머리 움직임이 있는 자세
  const posed = NO_GAZE.has(mode) || mode === 'belly' || mode === 'side' || mode === 'stretch';
  const still = !(mode === 'idle' || mode === 'walk' || mode === 'run');
  const mv = overlay ? 1 : 0;
  const moving = mode === 'walk' || mode === 'run';
  face.blink = 0;
  face.earBack = 0;
  if (moving) poseGait(cat, mode === 'run' ? RUN : WALK, t, speed);
  if (mode === 'sit' || mode === 'look') poseSit(cat);
  if (mode === 'loaf') poseLoaf(cat);
  if (mode === 'groom') poseGroom(cat, mv * (0.5 + 0.5 * Math.sin(t * 7)));
  if (mode === 'belly') poseBelly(cat, mv * Math.sin(t * 1.3));
  if (mode === 'side') poseSide(cat);
  if (mode === 'sleep') poseSide(cat, true);
  if (mode === 'curl') poseCurl(cat);
  if (mode === 'scratch') poseScratch(cat, overlay ? 0.5 + 0.5 * Math.sin(t * 24) : 0.75);
  if (mode === 'groinGroom') poseGroinGroom(cat, overlay ? pulse((t % 1.2) / 1.2, 0.1, 0.35, 0.53, 0.8) : 0.8);
  if (mode === 'hairball') poseHairball(cat, overlay ? pulse(t % 3.1, 0.05, 0.25, 0.31, 0.61) + pulse(t % 3.1, 0.78, 1, 1.14, 1.48) : 1);
  if (mode === 'bat' || mode === 'pounce') posePlay(cat, mode, t);
  if (mode === 'stretch') poseStretch(cat);
  if (mode === 'stand') poseStand(cat, mv * Math.sin(t * 0.8));
  if (mode === 'arch') poseArch(cat, mv * (0.5 + 0.5 * Math.sin(t * 3.1)));
  if (mode === 'crouch') {
    // 가만히 노리다가 몇 초에 한 번 엉덩이를 빠르게 흔든다
    const x = (t % 4.2) / 4.2;
    poseCrouch(cat, mv * pulse(x, 0.5, 0.58, 0.86, 0.95) * Math.sin(t * 15));
  }
  if (mode === 'eat' || mode === 'drink') poseEat(cat, t, mode === 'drink');
  // 정지 촬영(overlay 없음)에서는 가장 크게 벌린 순간을 보여 준다
  if (mode === 'yawn') poseYawn(cat, overlay ? pulse((t % 6.5) / 6.5, 0.3, 0.5, 0.68, 0.82) : 1);
  if (mode === 'meow') poseMeow(cat, overlay ? pulse((t % 3.4) / 3.4, 0.55, 0.63, 0.8, 0.9) : 1);

  // 귀: 좌우가 따로 소리 나는 쪽으로 천천히 돌고(레이더처럼), 가끔 움찔한다. 달리거나 그루밍할 때는 뒤로 눕는다
  const twitch = (phase: number) => {
    const x = (t * 0.35 + phase) % 1;
    return x < 0.06 ? mv * Math.sin((x / 0.06) * Math.PI) : 0;
  };
  const swivel = (ph: number) => (mode === 'sleep' ? 0.2 : 1) * mv * (Math.sin(t * 0.53 + ph) * 0.6 + Math.sin(t * 1.31 + ph * 2.7) * 0.4);
  const back = Math.max(face.earBack, mode === 'run' ? 0.32 : mode === 'groom' ? 0.18 : 0);
  b['ear.L'].rotation.y = 0.35 * twitch(0.1) + 0.16 * swivel(0.4) + back * 0.8;
  b['ear.R'].rotation.y = -0.35 * twitch(0.63) - 0.16 * swivel(2.9) - back * 0.8;
  b['ear.L'].rotation.x = -back + 0.04 * swivel(1.7);
  b['ear.R'].rotation.x = -back + 0.04 * swivel(4.1);
  b['earTip.L'].rotation.x = -0.2 * twitch(0.1);
  b['earTip.R'].rotation.x = -0.2 * twitch(0.63);
  cat.setBlink(face.blink);
  if (!overlay) return; // 정지 자세만 (비교/촬영용)

  // 공통(자세 위에 더해짐): 호흡, 꼬리 흔들기
  const asleep = mode === 'sleep' || mode === 'curl';
  const breath = Math.sin(t * (asleep ? 1.3 : 2.2));
  b.spine3.scale.x *= 1 + (asleep ? 0.03 : 0.012) * breath;
  b.spine3.scale.y *= 1 + (asleep ? 0.03 : 0.012) * breath;
  for (let i = 1; i <= TAIL_BONES; i++) {
    const k = i / TAIL_BONES;
    // 사냥 자세·등 세우기에서는 꼬리 끝이 신경질적으로 떤다
    const amp = asleep ? 0 : mode === 'crouch' ? 0.2 * k * k * k : still ? 0.05 * k * k : 0.16 * k;
    b[`tail${i}`].rotation.y += amp * Math.sin(t * (mode === 'crouch' ? 6 : 1.7) - i * 0.55) + (still ? 0 : 0.1 * Math.sin(t * 0.6));
    if (!still) b[`tail${i}`].rotation.x += moving ? 0.03 * Math.sin(t * 3 - i * 0.4) : 0.03 * Math.sin(t * 0.9 - i * 0.3);
  }
  // 눈 깜빡임: 4~5초에 한 번 빠르게, 가끔 느린 깜빡임(졸린 눈). 식빵 자세에서는 눈을 가늘게 뜬다
  const bt = (t + 0.9 * Math.sin(t * 0.37)) % 4.6;
  let blink = bt < 0.17 ? Math.sin((bt / 0.17) * Math.PI) : 0;
  const st = t % 19;
  if (st > 11 && st < 12.4) blink = Math.max(blink, Math.sin(((st - 11) / 1.4) * Math.PI) ** 0.6);
  if (mode === 'loaf') blink = Math.max(blink, 0.42 + 0.08 * Math.sin(t * 0.5));
  cat.setBlink(Math.max(blink, face.blink));

  if (posed || moving || gazing) return; // 머리를 두리번거리지 않는다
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
