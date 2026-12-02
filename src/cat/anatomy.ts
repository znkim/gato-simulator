// 고양이 해부학: 관절 위치와 비율로부터 SDF 프리미티브(근육/뼈 덩어리)를 배치한다.

import { BONE_INDEX as B, TAIL_BONES, headLayout, lerp, type HeadLayout, type Proportions, type V3 } from './rig';
import { PART_HEAD, PART_LEG, PART_NONE, PART_PAW, PART_TAIL, cone, ell, type Prim } from './sdf';

export interface Anatomy {
  prims: Prim[]; // add 먼저, sub 나중
  head: HeadLayout;
}

const add = (a: V3, x: number, y: number, z: number): V3 => [a[0] + x, a[1] + y, a[2] + z];
const mid = (a: V3, b: V3, t = 0.5): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export function buildAnatomy(P: Proportions, J: Record<string, V3>): Anatomy {
  const prims: Prim[] = [];
  const subs: Prim[] = [];
  const g = P.girth;
  const l = P.limb;
  const f = P.fluff;
  const bl = P.bodyLength;
  const push = (p: Prim, tag = '') => {
    p.tag = tag;
    prims.push(p);
    return p;
  };

  // ---------- 몸통: 척추 마디마다 타원체 ----------
  const torso = (bone: string, c: V3, rx: number, ry: number, rz: number, k = 0.03) => {
    // 관절은 등 표면 근처에 있으므로 타원체 윗면이 관절보다 살짝 위에 오도록 내린다
    push(ell(B[bone], PART_NONE, [0, c[1] + 0.008 - ry, c[2]], [rx + f, ry + f * 0.8, rz], k));
  };
  const zr = 0.088 * bl; // 마디 간격보다 충분히 길게 겹쳐야 등/배 선이 매끈하다
  torso('spine2', mid(J.spine2, J.spine3), 0.052 * g, 0.065 * g + P.belly * 0.018, zr);
  torso('spine3', mid(J.spine3, J.chest), 0.054 * g, 0.068 * g + P.belly * 0.012, zr);
  torso('chest', mid(J.chest, J.neck1), 0.053 * g, 0.067 * g, 0.066 * bl);
  torso('spine1', mid(J.spine1, J.spine2), 0.05 * g, 0.06 * g + P.belly * 0.016, zr);
  torso('hips', mid(J.hips, J.spine1), 0.049 * g, 0.057 * g + P.belly * 0.008, 0.07 * bl);
  torso('hips', add(J.hips, 0, -0.004, -0.008), 0.041 * g, 0.045 * g, 0.036);
  // 앞가슴(흉골)
  push(ell(B.chest, PART_NONE, [0, J.chest[1] - 0.062 * g, J.neck1[2] - 0.02], [0.036 * g + f * 1.4, 0.038 * g + f * 1.2, 0.034 + f], 0.025));

  // ---------- 목 ----------
  const nk = lerp(1, P.headScale, 0.55) * lerp(1, g, 0.6);
  const n1 = add(J.neck1, 0, -0.036 * nk, 0);
  const n2 = add(J.neck2, 0, -0.03 * nk, 0.004);
  const n3 = add(J.head, 0, -0.016 * nk, 0.012);
  push(cone(B.neck1, PART_NONE, n1, n2, 0.048 * nk + f * 1.3, 0.044 * nk + f * 1.3, 0.025));
  push(cone(B.neck2, PART_NONE, n2, n3, 0.044 * nk + f * 1.3, 0.038 * nk + f * 1.1, 0.02));

  // ---------- 머리 ----------
  const L = headLayout(P, J.head);
  const hs = L.hs;
  const C = L.C;
  const ml = L.ml;
  const hp = (x: number, y: number, z: number): V3 => [x * hs, C[1] + y * hs, C[2] + z * hs];
  const hr = (x: number, y: number, z: number): V3 => [x * hs, y * hs, z * hs];
  const hk = (k: number) => k * hs;
  const ch = P.cheeks;
  push(ell(B.head, PART_HEAD, hp(0, 0, 0), [L.crx * hs + f * 0.4, 0.041 * hs + f * 0.3, 0.047 * hs], hk(0.012)));
  push(ell(B.head, PART_HEAD, hp(0, 0.01, 0.025), hr(0.03, 0.02, 0.022), hk(0.012))); // 이마
  push(ell(B.head, PART_HEAD, hp(0.023, -0.009, 0.012), [(0.0145 + ch * 0.006) * hs + f * 1.2, (0.015 + ch * 0.004) * hs + f * 0.6, 0.022 * hs], hk(0.014))); // 광대/볼
  push(ell(B.head, PART_HEAD, hp(0.019, 0.0145, 0.029), hr(0.012, 0.0045, 0.009), hk(0.008), { roll: 0.2 })); // 눈두덩
  push(cone(B.head, PART_HEAD, hp(0, 0, 0.034), hp(0, -0.011, 0.053 + ml), 0.014 * hs, 0.0088 * hs, hk(0.012))); // 콧등
  push(ell(B.head, PART_HEAD, hp(0.0078, -0.018, 0.049 + ml), hr(0.0105, 0.0082, 0.0098), hk(0.005))); // 수염 패드
  push(ell(B.head, PART_HEAD, hp(0, -0.0115, 0.0598 + ml), hr(0.0048, 0.0032, 0.003), hk(0.003)), 'nose'); // 코
  push(cone(B.jaw, PART_HEAD, hp(0.013, -0.027, 0.004), hp(0.004, -0.0275, 0.03 + ml * 0.8), 0.013 * hs, 0.007 * hs, hk(0.01))); // 아래턱
  push(ell(B.jaw, PART_HEAD, hp(0, -0.027, 0.035 + ml * 0.85), hr(0.0068, 0.0058, 0.0068), hk(0.005))); // 턱끝

  // 귀 밑동: 귀 셸이 두개골에서 자연스럽게 솟도록 받쳐 준다
  {
    const e = L.earC, rb = L.earRb;
    push(ell(B['ear.L'], PART_HEAD, [e[0] - 0.003 * hs, e[1] - 0.007 * hs, e[2] - 0.004 * hs], [rb * 0.62, 0.01 * hs, rb * 0.5], hk(0.012)));
  }

  // 눈구멍 (아몬드형으로 깎아냄)
  const ew = 0.0105 * P.eyeSize;
  const eh = lerp(0.0092, 0.0072, P.eyeShape) * P.eyeSize;
  const eye = ell(B.head, PART_HEAD, hp(0.0185, 0.004, L.eyeSurfZ - 0.004), hr(ew, eh, 0.011), hk(0.0025), {
    roll: lerp(0.14, 0.36, P.eyeShape),
    yaw: 0.22,
  });
  eye.sub = true;
  eye.tag = 'eye';
  subs.push(eye);

  // ---------- 꼬리 ----------
  const tb = 0.0135 * P.tailThick;
  const ft = f * 2.0;
  push(cone(B.hips, PART_NONE, add(J.hips, 0, -0.016, -0.026), J.tail1, 0.023 * g, tb * 1.4 + ft * 0.6, 0.03));
  for (let i = 0; i < TAIL_BONES; i++) {
    const a = J[`tail${i + 1}`];
    const b = i === TAIL_BONES - 1 ? J.tailEnd : J[`tail${i + 2}`];
    const t0 = i / TAIL_BONES, t1 = (i + 1) / TAIL_BONES;
    const rad = (t: number) => tb * lerp(1.32, 0.6, Math.pow(t, 0.7)) + ft * (0.6 + 0.6 * Math.sin(Math.PI * Math.min(1, t * 1.15)));
    push(cone(B[`tail${i + 1}`], PART_TAIL, a, b, rad(t0), rad(t1), 0.002));
  }

  // ---------- 앞다리 ----------
  const sc = J['scapula.L'], ua = J['upperArm.L'], fa = J['forearm.L'], ca = J['carpus.L'], fp = J['frontPaw.L'];
  const fl = f * 0.35;
  push(ell(B['scapula.L'], PART_NONE, add(mid(sc, ua, 0.52), 0.006, 0, -0.006), [0.019 * l, 0.04 * l, 0.03 * l], 0.025, { pitch: -0.35 }));
  push(cone(B['upperArm.L'], PART_LEG, ua, fa, 0.027 * l + fl, 0.0195 * l + fl, 0.022));
  push(ell(B['upperArm.L'], PART_LEG, add(mid(ua, fa, 0.55), 0, 0.006, -0.016), [0.017 * l, 0.034 * l, 0.021 * l], 0.02, { pitch: 0.5 })); // 삼두근
  push(ell(B['forearm.L'], PART_LEG, add(fa, 0, 0.003, -0.011), [0.0115 * l, 0.0125 * l, 0.0125 * l], 0.01)); // 팔꿈치
  push(cone(B['forearm.L'], PART_LEG, fa, ca, 0.0175 * l + fl, 0.0125 * l + fl * 0.6, 0.012));
  push(cone(B['carpus.L'], PART_LEG, ca, add(fp, 0, 0, -0.002), 0.0125 * l + fl * 0.6, 0.0122 * l + fl * 0.4, 0.01));
  paw(B['frontPaw.L'], fp, 0.019);

  // ---------- 뒷다리 ----------
  const th = J['thigh.L'], sh = J['shin.L'], hk2 = J['hock.L'], hpw = J['hindPaw.L'];
  push(cone(B['thigh.L'], PART_LEG, th, sh, 0.036 * l + f * 0.6, 0.024 * l + fl, 0.03));
  // 옆구리 주름: 배에서 무릎으로 이어지는 피부
  const bellyY = J.spine1[1] + 0.008 - 2 * (0.06 * g + P.belly * 0.016);
  push(cone(B['thigh.L'], PART_NONE, [0.03 * g, bellyY + 0.032, mid(J.spine1, J.spine2)[2]], add(sh, -0.008, 0.022, -0.008), 0.026 * g, 0.017 * l, 0.03));
  push(ell(B['thigh.L'], PART_LEG, add(mid(th, sh, 0.36), -0.002, 0.006, -0.013), [0.027 * l + f * 0.6, 0.054 * l, 0.04 * l + f * 0.8], 0.035, { pitch: 0.5 })); // 허벅지 근육
  push(cone(B['shin.L'], PART_LEG, sh, hk2, 0.021 * l + fl, 0.0115 * l + fl * 0.6, 0.018));
  push(ell(B['shin.L'], PART_LEG, add(mid(sh, hk2, 0.3), 0, 0, -0.006), [0.0135 * l, 0.03 * l, 0.017 * l], 0.015, { pitch: -0.9 })); // 종아리
  push(ell(B['hock.L'], PART_LEG, add(hk2, 0, 0.002, -0.004), [0.0105 * l, 0.012 * l, 0.012 * l], 0.008)); // 뒤꿈치
  push(cone(B['hock.L'], PART_LEG, hk2, add(hpw, 0, 0, -0.003), 0.0112 * l + fl * 0.5, 0.012 * l + fl * 0.4, 0.01));
  paw(B['hindPaw.L'], hpw, 0.021);

  function paw(bone: number, at: V3, len: number) {
    push(ell(bone, PART_PAW, add(at, 0, -0.003, 0.011), [0.0152 * l, 0.011, len * lerp(1, l, 0.5)], 0.008));
    const tx = [-0.0108, -0.0038, 0.0038, 0.0108];
    for (let i = 0; i < 4; i++) {
      const fwd = i === 1 || i === 2 ? 0.0295 : 0.0245;
      push(ell(bone, PART_PAW, add(at, tx[i] * l, -0.0068, fwd * lerp(1, l, 0.5)), [0.0062 * l, 0.0068, 0.0085 * l], 0.004));
    }
  }

  // 큰 프리미티브를 먼저 평가하면 경계 구 기각이 잘 듣는다
  prims.sort((a, b) => b.br - a.br);
  return { prims: [...prims, ...subs], head: L };
}
