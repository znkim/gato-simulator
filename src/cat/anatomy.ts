// 고양이 해부학: 관절 위치와 비율로부터 SDF 프리미티브(근육/뼈 덩어리)를 배치한다.

import { BONE_INDEX as B, TAIL_BONES, eyeShapeParams, headLayout, lerp, type HeadLayout, type Proportions, type V3 } from './rig';
import { tune as T } from './tune';
import { PART_HEAD, PART_LEG, PART_NONE, PART_PAW, PART_TAIL, cone, ell, lens, type Prim } from './sdf';

export interface Anatomy {
  prims: Prim[]; // add 먼저, sub 나중
  lip: Prim[]; // 아랫입: 몸과 합치지 않고 따로 메시로 만든다 (jaw 본)
  head: HeadLayout;
}

const add = (a: V3, x: number, y: number, z: number): V3 => [a[0] + x, a[1] + y, a[2] + z];
const mid = (a: V3, b: V3, t = 0.5): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export function buildAnatomy(P: Proportions, J: Record<string, V3>): Anatomy {
  const prims: Prim[] = [];
  const subs: Prim[] = [];
  const lip: Prim[] = []; // 아래턱·아랫입 (jaw 본)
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
  torso('spine2', mid(J.spine2, J.spine3), 0.057 * g, 0.065 * g + P.belly * 0.018, zr);
  torso('spine3', mid(J.spine3, J.chest), 0.051 * g, 0.068 * g + P.belly * 0.012, zr);
  torso('chest', mid(J.chest, J.neck1), 0.047 * g, 0.067 * g, 0.066 * bl);
  torso('spine1', mid(J.spine1, J.spine2), 0.056 * g, 0.06 * g + P.belly * 0.016, zr);
  torso('hips', mid(J.hips, J.spine1), 0.049 * g, 0.057 * g + P.belly * 0.008, 0.07 * bl);
  torso('hips', add(J.hips, 0, -0.006, -0.014), 0.044 * g, 0.052 * g, 0.044);
  // 앞가슴(흉골)
  push(ell(B.chest, PART_NONE, [0, J.chest[1] - 0.062 * g, J.neck1[2] - 0.02], [0.036 * g + f * 1.4, 0.038 * g + f * 1.2, 0.034 + f], 0.025));

  // ---------- 목 ----------
  const nk = lerp(1, P.headScale / T.headSize, 0.55) * lerp(1, g, 0.6) * 0.86 * T.neckW; // 머리통 크기 조정은 목 굵기에 영향을 주지 않는다
  const n1 = add(J.neck1, 0, -0.036 * nk, 0);
  const n2 = add(J.neck2, 0, -0.03 * nk, 0.004);
  const n3 = add(J.head, 0, -0.016 * nk, 0.012);
  push(cone(B.neck1, PART_NONE, n1, n2, 0.048 * nk + f * 1.3, 0.045 * nk + f * 1.3, 0.025));
  push(cone(B.neck2, PART_NONE, n2, n3, 0.045 * nk + f * 1.3, 0.04 * nk + f * 1.1, 0.02));

  // ---------- 머리 ----------
  const L = headLayout(P, J.head);
  const hs = L.hs;
  const C = L.C;
  const ml = L.ml;
  const hp = (x: number, y: number, z: number): V3 => [x * hs, C[1] + y * hs, C[2] + z * hs];
  const hr = (x: number, y: number, z: number): V3 => [x * hs, y * hs, z * hs];
  const hk = (k: number) => k * hs;
  const ch = P.cheeks;
  const mY = T.muzzleY, mZ = T.muzzleZ;
  const jw = lerp(1, T.jawW, 0.45); // 아래턱 굵기는 완만하게만 변한다
  // 윗입술(수염 패드) 중심 높이와 아랫변. 인중이 길어지면 같이 내려간다
  const padY = -0.0265 + mY - 0.0076 * (T.philLen - 1) - T.lipDrop;
  const lipBottom = padY - 0.007 * T.lipFull;
  push(ell(B.head, PART_HEAD, hp(0, 0, 0), [L.crx * hs + f * 0.4, 0.04 * T.headH * hs + f * 0.3, 0.04 * T.headL * hs], hk(0.012)));
  push(ell(B.head, PART_HEAD, hp(0, 0.009 * T.headH + 0.003 * T.forehead, 0.016 * T.headL + 0.006 * T.forehead), hr(0.03 * T.headW, 0.018, 0.022), hk(0.012))); // 이마
  push(ell(B.head, PART_HEAD, hp(0.027 * T.headW, -0.014, 0.009), [(0.014 + ch * 0.005) * T.cheekW * hs + f * 1.2, (0.015 + ch * 0.004) * hs + f * 0.6, 0.022 * hs], hk(0.014))); // 광대/볼
  push(cone(B.head, PART_HEAD, hp(0, 0.003, 0.031 * T.headL), hp(0, -0.018 + mY + T.noseY * 0.5, 0.046 + ml + mZ + T.noseZ * 0.5 + T.bridgeH), 0.0108 * T.bridgeW * hs, 0.0102 * T.bridgeW * T.bridgeTip * hs, hk(0.009))); // 콧대: 눈 사이에서 코끝까지
  push(ell(B.head, PART_HEAD, hp(L.ex, L.ey + 0.0115, L.eyeSurfZ - 0.0073), hr(0.0125 * T.brow, 0.0055 * T.brow, 0.009 * T.brow), hk(0.008), { roll: -0.12 })); // 눈썹뼈
  // 주둥이 바탕: 콧등·볼에서 수염 패드까지 완만하게 이어 준다 (패드가 공처럼 따로 붙어 보이지 않게)
  push(ell(B.head, PART_HEAD, hp(0, -0.021 + mY, 0.033 + ml * 0.5 + mZ), hr(0.0175 * T.muzzleW, 0.011, 0.0135), hk(0.012)));
  push(ell(B.head, PART_HEAD, hp(0.0072 * T.muzzleW, padY, 0.0425 + ml + mZ), hr(0.0092 * T.muzzleW, 0.007 * T.lipFull, 0.0084 * lerp(1, T.lipFull, 0.6)), hk(0.0065))); // 수염 패드 = 윗입술
  push(ell(B.head, PART_HEAD, hp(0, -0.0198 + mY + T.noseY - 0.0038 * T.noseSize * (T.noseLen - 1), 0.0535 + ml + mZ + T.noseZ - 0.0012 * (T.noseLen - 1)), hr(0.0064 * T.noseSize * T.noseW, 0.0038 * T.noseSize * T.noseLen, 0.0032 * T.noseSize * T.noseBulge), hk(0.004)), 'nose'); // 코
  // 입꼬리 앞쪽의 아래턱만 lip 묶음(따로 떨어진 폴리곤)에 넣는다. 머리와 매끈하게 합쳐지지 않아야 입이 벌어진다
  // 좌우 두 덩어리로 만들면 엉덩이처럼 갈라져 보이고 아랫입을 파묻는다. 가운데에 놓인 덩어리들로 뒤가 넓고 앞이 좁은 쐐기 하나를 만든다
  // 아래턱 뒤쪽(목과 만나는 넓은 부분)은 머리에 고정한다. 여기까지 턱 본에 붙이면 입을 벌릴 때 목까지 같이 벌어진다
  push(ell(B.head, PART_HEAD, hp(0, -0.0285, 0.004), hr(0.031, 0.0125 * jw, 0.02), hk(0.009)));
  lip.push(ell(B.jaw, PART_HEAD, hp(0, -0.0305 + mY * 0.3, 0.019 + ml * 0.4 + mZ * 0.5), hr(0.013, 0.0058 * jw, 0.012), hk(0.007))); // 아래턱 가운데. 고양이는 아래턱이 작다: 윗턱보다 좁고 얇다

  // 턱살: 턱 밑 가운데 덩어리. 배율 1 에서는 아래턱 속에 숨어 있고, 키우면 이중턱처럼 전체가 아래로 불어난다. 머리에 고정
  push(ell(B.head, PART_HEAD, hp(0, -0.027, 0.01), hr(0.022 * T.jawW, 0.014 * T.jawW, 0.02 * T.jawW), hk(0.012)));

  // 귀 밑동: 귀 셸이 두개골에서 자연스럽게 솟도록 받쳐 준다
  {
    const e = L.earC, rb = L.earRb;
    push(ell(B['ear.L'], PART_HEAD, [e[0] - 0.003 * hs, e[1] - 0.01 * hs, e[2] - 0.004 * hs], [rb * 0.6, 0.008 * hs, rb * 0.45], hk(0.012)));
  }

  // ---------- 눈: 안와 → 눈물고랑 → 눈매 ----------
  const E = eyeShapeParams(P);
  const cut = (p: Prim, tag: string) => {
    p.sub = true;
    p.tag = tag;
    subs.push(p);
  };
  // 안와: 눈보다 넓고 얕은 그릇을 먼저 판다. 눈알이 얼굴 면에 붙은 단추가 아니라 뼈 속에 들어앉아 보이게 한다.
  // 그릇은 바깥·아래쪽으로 조금 치우친다 (위는 눈썹뼈, 안쪽은 콧등이 막고 있다)
  if (T.orbit > 0.02) {
    const os = T.orbitSize * lerp(1, E.es, 0.7), rz = 0.012;
    cut(ell(B.head, PART_HEAD, hp(L.ex + 0.0006, L.ey - 0.0008, L.eyeSurfZ + rz - 0.0024 * T.orbit), hr(0.0138 * os, 0.0112 * os, rz), hk(0.007), { roll: E.roll + 0.1, yaw: 0.3 }), 'orbit');
  }
  // 눈물고랑: 안쪽 눈구석에서 콧등 옆을 따라 내려가는 얕은 골. 눈과 코를 잇는 T존의 세로선이 된다
  if (T.tearTrough > 0.02) {
    const a = hp(L.ex - E.wi * 0.95, L.ey - E.drop - 0.0005, L.eyeSurfZ + 0.0052);
    const b = hp(L.ex * 0.5 + 0.0028, L.ey - 0.0125 + mY * 0.4, L.eyeSurfZ + 0.0125 + ml * 0.3);
    const r = 0.0034 * lerp(0.6, 1, Math.min(T.tearTrough, 1.5));
    const lift = hs * 0.0019 * (1.6 - Math.min(T.tearTrough, 1.5)); // 고랑을 얕게 하려면 깎는 막대를 표면 밖으로 띄운다
    cut(cone(B.head, PART_HEAD, add(a, 0, 0, lift), add(b, 0, 0, lift), r * hs, r * 0.7 * hs, hk(0.005)), 'orbit');
  }
  // 눈매: 윗꺼풀·아랫꺼풀 선으로 둘러싼 구멍. 양 끝이 뾰족하게 모이고 안쪽 눈구석은 코 쪽으로 처진다
  cut(lens(B.head, PART_HEAD, hp(L.ex, L.ey, L.eyeSurfZ - 0.004), { wi: E.wi * hs, wo: E.wo * hs, hu: E.hu * hs, hl: E.hl * hs, pi: E.pi, po: E.po, peak: E.peak, drop: E.drop * hs, depth: 0.0105 * hs }, hk(0.0026), { roll: E.roll, yaw: 0.22 }), 'eye');

  // ---------- 입 ----------
  // 윗입술: 수염 패드 두 개가 눕힌 3자(ω)의 두 볼록이고, 가운데를 파서 갈라진 곳을 만든다 (head 본)
  if (T.lipCleft > 0.02) {
    const c = ell(B.head, PART_HEAD, hp(0, lipBottom + 0.0012, 0.0475 + ml + mZ), hr(0.002 * T.lipCleft, 0.0042 * T.lipCleft, 0.0065), hk(0.003));
    c.sub = true;
    c.tag = 'cleft';
    subs.push(c);
  }
  // 아랫입: 아래턱과 함께 몸 메시와 합치지 않고 따로 만든 폴리곤 (jaw 본). 윗입술 밑으로 살짝 들어가 있어 닫으면 맞물리고, 턱을 돌리면 벌어진다
  {
    const lw = T.lowLipW * T.chin, lh = T.lowLipH * T.chin, ld = T.lowLipD * T.chin;
    const top = lipBottom + 0.0022 + T.lowLipY; // 아랫입 윗면 (윗입술 밑에 숨는 높이)
    const zc = 0.032 + ml * 0.85 + mZ + T.lowLipZ; // 윗입술보다 뒤로 물러나 있다
    const chin = ell(B.jaw, PART_HEAD, [0, C[1] + (top - 0.005 * lh) * hs, C[2] + zc * hs], hr(0.0075 * lw, 0.005 * lh, 0.0075 * ld), hk(0.004));
    // 가운데 입술 둔덕: 윗입술의 갈라진 곳을 아래에서 받친다 (뒤집은 모양)
    const bump = ell(B.jaw, PART_HEAD, [0, C[1] + (top - 0.0026 * lh) * hs, C[2] + (zc + 0.0036 * ld) * hs], hr(0.0045 * lw, 0.0027 * lh * T.lowLipBump, 0.0046 * ld * T.lowLipBump), hk(0.004));
    // 뒤쪽은 아래턱 속으로 이어진다
    const root = cone(B.jaw, PART_HEAD, [0, C[1] + (top - 0.0055 * lh) * hs, C[2] + (zc - 0.004) * hs], [0, C[1] + (top - 0.0065 * lh) * hs, C[2] + (zc - 0.02) * hs], 0.0055 * lw * hs, 0.0065 * lw * hs, hk(0.005));
    lip.push(chin, bump, root);
  }

  // ---------- 꼬리 ----------
  const tb = 0.0155 * P.tailThick;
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
  push(ell(B['scapula.L'], PART_NONE, add(mid(sc, ua, 0.62), 0.004, 0, -0.006), [0.017 * l, 0.032 * l, 0.028 * l], 0.025, { pitch: -0.35 }));
  push(cone(B['upperArm.L'], PART_LEG, ua, fa, 0.024 * l + fl, 0.0195 * l + fl, 0.022));
  push(ell(B['upperArm.L'], PART_LEG, add(mid(ua, fa, 0.55), 0, 0.006, -0.016), [0.014 * l, 0.034 * l, 0.021 * l], 0.02, { pitch: 0.5 })); // 삼두근
  push(ell(B['forearm.L'], PART_LEG, add(fa, 0, 0.003, -0.011), [0.0115 * l, 0.0125 * l, 0.0125 * l], 0.01)); // 팔꿈치
  push(cone(B['forearm.L'], PART_LEG, fa, ca, 0.0185 * l + fl, 0.0155 * l + fl * 0.6, 0.012));
  push(cone(B['carpus.L'], PART_LEG, ca, add(fp, 0, 0, -0.002), 0.0155 * l + fl * 0.6, 0.015 * l + fl * 0.4, 0.01));
  paw(B['frontPaw.L'], fp, 0.0165);

  // ---------- 뒷다리 ----------
  const th = J['thigh.L'], sh = J['shin.L'], hk2 = J['hock.L'], hpw = J['hindPaw.L'];
  push(cone(B['thigh.L'], PART_LEG, th, sh, 0.034 * l + f * 0.6, 0.025 * l + fl, 0.03));
  push(ell(B['thigh.L'], PART_LEG, add(mid(th, sh, 0.42), -0.004, 0.004, -0.012), [0.024 * l + f * 0.6, 0.06 * l, 0.052 * l + f * 0.8], 0.035, { pitch: 0.5 })); // 허벅지 근육
  push(cone(B['shin.L'], PART_LEG, sh, hk2, 0.022 * l + fl, 0.0135 * l + fl * 0.6, 0.018));
  push(ell(B['shin.L'], PART_LEG, add(mid(sh, hk2, 0.3), 0, 0, -0.006), [0.0135 * l, 0.03 * l, 0.017 * l], 0.015, { pitch: -0.9 })); // 종아리
  push(ell(B['hock.L'], PART_LEG, add(hk2, 0, 0.002, -0.004), [0.0105 * l, 0.012 * l, 0.012 * l], 0.008)); // 뒤꿈치
  push(cone(B['hock.L'], PART_LEG, hk2, add(hpw, 0, 0, -0.003), 0.0135 * l + fl * 0.5, 0.014 * l + fl * 0.4, 0.01));
  paw(B['hindPaw.L'], hpw, 0.0175);

  // 발은 발목에서 앞으로 조금만 나온 둥근 덩어리다 (길면 장화처럼 보인다. 2026-12-05 사용자 지적으로 줄임)
  function paw(bone: number, at: V3, len: number) {
    push(ell(bone, PART_PAW, add(at, 0, -0.003, 0.0055), [0.0172 * l, 0.012, len * lerp(1, l, 0.5)], 0.008));
    const tx = [-0.0122, -0.0042, 0.0042, 0.0122];
    for (let i = 0; i < 4; i++) {
      const fwd = i === 1 || i === 2 ? 0.023 : 0.0175; // 셰이더의 발가락 젤리 위치(coatMaterial.ts)와 맞춘다
      push(ell(bone, PART_PAW, add(at, tx[i] * l, -0.0068, fwd * lerp(1, l, 0.5)), [0.0072 * l, 0.0074, 0.0098 * l], 0.004));
    }
  }

  // 큰 프리미티브를 먼저 평가하면 경계 구 기각이 잘 듣는다
  prims.sort((a, b) => b.br - a.br);
  return { prims: [...prims, ...subs], head: L, lip };
}
