// 리깅 검증용 절차적 애니메이션. 본 회전만 사용하므로 나이/체형과 무관하게 동작한다.
// 회전 규칙: 본은 rest 에서 월드 축 정렬. rotation.x 양수 = 아래로 뻗은 다리가 뒤로 감.

import { TAIL_BONES } from './rig';
import type { Cat } from './Cat';

export type AnimMode = 'rest' | 'idle' | 'walk';

const TAU = Math.PI * 2;

export function animateCat(cat: Cat, mode: AnimMode, t: number, speed = 1) {
  cat.resetPose();
  if (mode === 'rest') return;
  const b = cat.bones;
  const s = cat.proportions.scale;

  // 공통: 호흡, 꼬리 흔들기, 귀 움찔
  const breath = Math.sin(t * 2.2);
  b.spine3.scale.set(1 + 0.012 * breath, 1 + 0.012 * breath, 1);
  for (let i = 1; i <= TAIL_BONES; i++) {
    const k = i / TAIL_BONES;
    b[`tail${i}`].rotation.y = 0.16 * k * Math.sin(t * 1.7 - i * 0.55) + 0.1 * Math.sin(t * 0.6);
    b[`tail${i}`].rotation.x = mode === 'walk' ? -0.09 + 0.05 * Math.sin(t * 3 - i * 0.4) : 0.03 * Math.sin(t * 0.9 - i * 0.3);
  }
  const twitch = (phase: number) => {
    const x = (t * 0.35 + phase) % 1;
    return x < 0.06 ? Math.sin((x / 0.06) * Math.PI) : 0;
  };
  b['ear.L'].rotation.y = 0.35 * twitch(0.1);
  b['ear.R'].rotation.y = -0.35 * twitch(0.63);
  b['earTip.L'].rotation.x = -0.2 * twitch(0.1);
  b['earTip.R'].rotation.x = -0.2 * twitch(0.63);

  if (mode === 'idle') {
    const look = Math.sin(t * 0.45) * 0.5 + Math.sin(t * 0.21 + 1) * 0.25;
    b.neck1.rotation.y = look * 0.2;
    b.neck2.rotation.y = look * 0.3;
    b.head.rotation.y = look * 0.4;
    b.head.rotation.x = 0.08 * Math.sin(t * 0.33);
    b.head.rotation.z = 0.1 * Math.sin(t * 0.27 + 2);
    b['eye.L'].rotation.y = b['eye.R'].rotation.y = look * 0.25;
    b.jaw.rotation.x = 0.0;
    b.hips.position.y += 0.002 * s * breath;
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
