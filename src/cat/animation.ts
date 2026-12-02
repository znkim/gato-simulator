// 리깅 검증용 절차적 애니메이션/자세. 본 회전만 사용하므로 나이/체형과 무관하게 동작한다.
// 회전 규칙: 본은 rest 에서 월드 축 정렬. rotation.x 양수 = 아래로 뻗은 다리가 뒤로 감(= 코가 아래로).
// 자세는 "월드 기준 목표 각도"로 적고, 부모 각도를 빼서 로컬 회전을 구한다. (같은 X축 회전은 더해진다)

import * as THREE from 'three';
import { PAW_H, TAIL_BONES } from './rig';
import type { Cat } from './Cat';

export type AnimMode = 'rest' | 'idle' | 'walk' | 'sit' | 'loaf';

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
  const curve = 0.17;
  const apply = (th: number) => {
    b.hips.position.copy(cat.rest.hips);
    b.hips.rotation.x = th;
    // 앉으면 엉덩이·배가 옆으로 퍼진다 (서양배 모양). 가슴에서 원래 폭으로 되돌린다
    b.hips.scale.x = 1.4;
    b.spine3.scale.x = 0.88;
    b.chest.scale.x = 1 / (1.4 * 0.88);
    b.spine1.rotation.x = curve;
    b.spine2.rotation.x = curve;
    b.spine3.rotation.x = curve;
    b.chest.rotation.x = curve * 0.5;
    const chestW = th + curve * 3.5;
    foldHind(cat, th, -1.0, 0.2, -1.08, 0.17);
    for (const sd of ['.L', '.R']) {
      // 앞다리는 수직으로 버틴다
      b['scapula' + sd].rotation.x = -chestW * 0.5;
      b['upperArm' + sd].rotation.x = -chestW * 0.5 - 0.1;
      b['forearm' + sd].rotation.x = 0.1;
    }
    b.neck1.rotation.x = -chestW * 0.35;
    b.neck2.rotation.x = -chestW * 0.3;
    b.head.rotation.x = -chestW * 0.35;
    b.hips.position.y += PAW_H * s - worldY(cat, 'hindPaw.L');
    return worldY(cat, 'frontPaw.L') - PAW_H * s;
  };
  const th = bisect(apply, -1.4, 0.2);
  apply(th);
  layTail(cat, th, [0.55, 0.35, 0.1], 0.36);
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
    foldHind(cat, th, -0.45, 0.4, -1.08, 0.1);
    for (const sd of ['.L', '.R']) {
      const sg = sd === '.L' ? 1 : -1;
      // 팔꿈치를 뒤로 빼고 앞발을 가슴 밑으로 접어 넣는다
      b['scapula' + sd].rotation.x = -chestW * 0.5;
      b['upperArm' + sd].rotation.x = 0.02 - chestW * 0.5;
      b['forearm' + sd].rotation.x = -1.43 - 0.02;
      b['forearm' + sd].rotation.z = -sg * 0.45;
      b['carpus' + sd].rotation.x = 2.3;
      b['carpus' + sd].rotation.z = -sg * 0.3;
      b['frontPaw' + sd].rotation.x = 0.3;
    }
    // 목을 세워 머리를 몸 쪽으로 당긴다
    b.neck1.rotation.x = -0.5 - chestW * 0.6;
    b.neck2.rotation.x = -chestW * 0.4;
    b.head.rotation.x = 0.5;
    b.hips.position.y += PAW_H * s - worldY(cat, 'hindPaw.L');
    return worldY(cat, 'carpus.L') - 0.024 * s;
  };
  const th = bisect(apply, -0.6, 0.6);
  apply(th);
  layTail(cat, th, [0.95, 0.75, 0.35, 0.05], 0.42);
}

export function animateCat(cat: Cat, mode: AnimMode, t: number, speed = 1, overlay = true) {
  cat.resetPose();
  if (mode === 'rest') return;
  const b = cat.bones;
  const s = cat.proportions.scale;
  const still = mode === 'sit' || mode === 'loaf';
  if (mode === 'sit') poseSit(cat);
  if (mode === 'loaf') poseLoaf(cat);
  if (!overlay) return; // 정지 자세만 (비교/촬영용)

  // 공통(자세 위에 더해짐): 호흡, 꼬리 흔들기, 귀 움찔
  const breath = Math.sin(t * 2.2);
  b.spine3.scale.x *= 1 + 0.012 * breath;
  b.spine3.scale.y *= 1 + 0.012 * breath;
  for (let i = 1; i <= TAIL_BONES; i++) {
    const k = i / TAIL_BONES;
    const amp = still ? 0.05 * k * k : 0.16 * k;
    b[`tail${i}`].rotation.y += amp * Math.sin(t * 1.7 - i * 0.55) + (still ? 0 : 0.1 * Math.sin(t * 0.6));
    if (!still) b[`tail${i}`].rotation.x += mode === 'walk' ? -0.09 + 0.05 * Math.sin(t * 3 - i * 0.4) : 0.03 * Math.sin(t * 0.9 - i * 0.3);
  }
  const twitch = (phase: number) => {
    const x = (t * 0.35 + phase) % 1;
    return x < 0.06 ? Math.sin((x / 0.06) * Math.PI) : 0;
  };
  b['ear.L'].rotation.y = 0.35 * twitch(0.1);
  b['ear.R'].rotation.y = -0.35 * twitch(0.63);
  b['earTip.L'].rotation.x = -0.2 * twitch(0.1);
  b['earTip.R'].rotation.x = -0.2 * twitch(0.63);

  if (mode !== 'walk') {
    const look = Math.sin(t * 0.45) * 0.5 + Math.sin(t * 0.21 + 1) * 0.25;
    b.neck1.rotation.y = look * 0.2;
    b.neck2.rotation.y = look * 0.3;
    b.head.rotation.y = look * 0.4;
    b.head.rotation.x += 0.08 * Math.sin(t * 0.33);
    b.head.rotation.z = 0.1 * Math.sin(t * 0.27 + 2);
    b['eye.L'].rotation.y = b['eye.R'].rotation.y = look * 0.25;
    if (!still) b.hips.position.y += 0.002 * s * breath;
    return;
  }

  // 걷기: 4박자 lateral sequence (왼뒤 → 왼앞 → 오른뒤 → 오른앞)
  const cyc = t * 1.25 * speed;
  const A = 0.4;
  const leg = (offset: number) => {
    const ph = (cyc + offset) * TAU;
    return { swing: A * Math.cos(ph), lift: Math.max(0, -Math.sin(ph)) };
  };
  const front = (sd: string, offset: number) => {
    const { swing, lift } = leg(offset);
    b['scapula' + sd].rotation.x = -swing * 0.3;
    b['upperArm' + sd].rotation.x = -swing * 0.75 + lift * 0.3;
    b['forearm' + sd].rotation.x = -lift * 0.95;
    b['carpus' + sd].rotation.x = lift * 1.1 + Math.max(0, -swing) * 0.5;
    b['frontPaw' + sd].rotation.x = lift * 0.5;
  };
  const hind = (sd: string, offset: number) => {
    const { swing, lift } = leg(offset);
    b['thigh' + sd].rotation.x = -swing * 0.8 - lift * 0.25;
    b['shin' + sd].rotation.x = lift * 0.9 + Math.max(0, -swing) * 0.15;
    b['hock' + sd].rotation.x = -lift * 0.8 - Math.max(0, -swing) * 0.35;
    b['hindPaw' + sd].rotation.x = lift * 0.6 + Math.max(0, -swing) * 0.3;
  };
  hind('.L', 0);
  front('.L', 0.25);
  hind('.R', 0.5);
  front('.R', 0.75);

  const ph = cyc * TAU;
  b.hips.position.y += 0.004 * s * Math.sin(ph * 2);
  b.hips.rotation.y = 0.07 * Math.sin(ph);
  b.hips.rotation.z = 0.03 * Math.sin(ph + 0.5);
  b.spine1.rotation.y = -0.05 * Math.sin(ph);
  b.spine3.rotation.y = -0.06 * Math.sin(ph + 0.6);
  b.chest.rotation.y = 0.04 * Math.sin(ph + 1.2);
  b.neck1.rotation.x = 0.1 + 0.03 * Math.sin(ph * 2);
  b.head.rotation.x = -0.06 - 0.03 * Math.sin(ph * 2);
  b.head.rotation.y = -0.03 * Math.sin(ph);
}
