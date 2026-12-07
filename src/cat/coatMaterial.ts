// 털 무늬 머티리얼: 텍스처 없이 "표준 체형 좌표(aCanon)" 위에서 무늬를 절차적으로 계산한다.
// 좌표가 본에 고정되어 있어 새끼→성체로 자라도 같은 무늬가 유지된다.

import * as THREE from 'three';
import { coatColors, type Genome } from './genome';
import { tune } from './tune';

const COMMON = /* glsl */ `
uniform vec3 uHeadC;
uniform vec2 uEyeC; // 눈 중심 (머리 단위)
uniform vec3 uMuz; // 주둥이 높이 오프셋, 코 크기 배율, 주둥이 폭 배율
uniform vec3 uNose; // 코 높이 오프셋, 코 폭 배율, 둥글기(0 역삼각형 .. 1 타원)
uniform vec4 uNoseT; // T자 정도, 윗막대 말림, 윗막대 두께, 기둥 폭
uniform vec4 uMouth; // 인중 길이, 입 폭, 입선 처짐, 입꼬리
uniform vec4 uMouth2; // 인중 굵기, 인중 벌어짐, 선 굵기, 선 진하기
uniform vec3 uRing; // 눈 주위 밝은 털: 넓이, 퍼짐, 밝기
uniform float uNoseLen; // 코 아래로 길이 배율
uniform vec4 uTearL; // 눈물 자국 선: 시작점 (x, y), 끝점 (x, y). 머리 단위
uniform vec2 uTear; // 눈물 자국: 진하기, 굵기
uniform float uLiner, uLinerW; // 눈 테두리 진하기, 두께(머리 단위)
uniform float uShell, uFurFreq;
varying float vFurLen;
uniform vec3 uGround, uMark, uGround2, uMark2, uNoseCol, uPadCol, uEarCol, uSeed;
uniform vec4 uWhiteD; // 흰색 퍼짐: 주둥이, 이마 줄, 가슴, 다리·배 (1 이 보통)
uniform float uWhiteN; // 흰색 경계의 불규칙함
uniform float uWhiteT; // 흰색 퍼짐: 목 앞쪽 (1 이 보통)
uniform float uPattern, uContrast, uContrast2, uTortie, uTortieScale, uWhite, uPoint, uPointAmt, uCounter, uTick;
varying vec3 vCanon;
varying vec4 vPartA;
varying vec4 vPartB;
varying vec2 vInner;
uniform float uJaw; // 턱이 벌어진 각도 (rad)
float gInner = 0.0; // 입 안쪽 점막
float gNose = 0.0; // 코의 분홍 부분 (털 셸을 지우고 윤기를 내는 데 쓴다)
float gPad = 0.0; // 발바닥 젤리
uniform vec4 uPaw; // 기준 좌표의 앞발 (x, z), 뒷발 (x, z)
float padEll(vec2 d, vec2 c, vec2 r){ return length((d - c) / r); }

float h13(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h13(i), h13(i+vec3(1,0,0)), f.x), mix(h13(i+vec3(0,1,0)), h13(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i+vec3(0,0,1)), h13(i+vec3(1,0,1)), f.x), mix(h13(i+vec3(0,1,1)), h13(i+vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p){ float a = 0.5, s = 0.0; for(int i=0;i<4;i++){ s += a*vnoise(p); p = p*2.03 + 7.1; a *= 0.5; } return s; }
float band(float s, float w){ return smoothstep(w, w + 0.28, 0.5 + 0.5*sin(s)); }

vec3 catCoat(){
  vec3 p = vCanon;
  vec3 q = p + uSeed;
  float legW = vPartA.x, tailW = vPartA.y, headW = vPartA.z, pawW = vPartA.w;
  float torsoW = clamp(1.0 - legW - tailW - headW - pawW, 0.0, 1.0);
  float hy = p.y - uHeadC.y, hz = p.z - uHeadC.z;
  float n1 = fbm(q*18.0) - 0.47;
  float n2 = fbm(q*7.0 + 3.3) - 0.47;

  // --- 몸통 줄무늬 ---
  float sb = 0.0;
  if (uPattern < 0.5) {
    sb = band(p.z*290.0 + p.y*45.0 + n1*11.0 + n2*8.0, 0.56) * (0.55 + 0.6*vnoise(q*vec3(40.0, 26.0, 40.0)));
  } else if (uPattern < 1.5) {
    float r = length((p.zy - vec2(-0.02, 0.205))*vec2(1.0, 1.35));
    float swirl = band(r*210.0 + n2*7.0, 0.42);
    float broad = band(p.z*120.0 + p.y*70.0 + n2*15.0 + n1*4.0, 0.4);
    sb = mix(swirl, broad, smoothstep(0.05, 0.1, r));
  } else if (uPattern < 2.5) {
    sb = smoothstep(0.6, 0.69, vnoise(q*vec3(62.0, 62.0, 50.0)) + 0.25*n2);
  }
  float fade = uPattern > 2.5 ? 0.55 : 1.0;
  float sl = band(p.y*330.0 + n1*5.0, 0.5) * fade;
  float st = band(p.z*210.0 + p.y*130.0 + n1*3.0, 0.5) * fade;
  // 이마의 세로줄(M 무늬)과 볼 줄무늬
  float top = smoothstep(0.008, 0.027, hy);
  float sh = band(abs(p.x)*620.0 + p.z*50.0 + n1*4.0, 0.5) * top;
  float cheek = band(p.y*520.0 - abs(p.x)*260.0 + n1*3.0, 0.6) * smoothstep(0.02, 0.03, abs(p.x)) * (1.0 - top) * (1.0 - smoothstep(0.011, 0.031, hz));
  sh = max(sh, cheek) * fade;
  // 허벅지/어깨는 몸통 줄무늬가 이어지고, 아랫다리만 고리 무늬
  float upper = smoothstep(0.12, 0.19, p.y);
  float stripe = sb*(torsoW + legW*upper) + sl*legW*(1.0 - upper) + st*tailW + sh*headW;
  // 등줄기
  stripe = max(stripe, torsoW * (1.0 - smoothstep(0.004, 0.017, abs(p.x))) * smoothstep(0.222, 0.25, p.y));
  // 꼬리 끝은 진하게
  stripe = max(stripe, tailW * (1.0 - smoothstep(-0.50, -0.455, p.z)));

  // --- 바탕색 + 배 쪽 밝기 ---
  float under = torsoW * (1.0 - smoothstep(0.17, 0.215, p.y)) + headW * (1.0 - smoothstep(-0.046, -0.026, hy)) + legW * 0.35;
  // 눈 주위의 밝은 테두리 털
  float rr0 = 0.015 * uRing.x, rrw = 0.004 * uRing.y;
  float eyeRing = headW * (1.0 - smoothstep(rr0 - rrw, rr0 + rrw, length(vec2(abs(p.x) - uEyeC.x, (hy - uEyeC.y)*1.25)))) * smoothstep(0.015, 0.03, hz);
  float ringK = clamp(0.8*uRing.z, 0.0, 1.0);
  under = clamp(under + ringK*eyeRing, 0.0, 1.0);
  stripe *= 1.0 - ringK*eyeRing;
  vec3 c1 = mix(uGround, uMark, stripe*uContrast);
  c1 = mix(c1, mix(uGround, vec3(1.0), 0.5), under*uCounter*(1.0 - 0.6*stripe*uContrast));
  vec3 c2 = mix(uGround2, uMark2, stripe*uContrast2);
  c2 = mix(c2, mix(uGround2, vec3(1.0), 0.5), under*0.5*(1.0 - 0.6*stripe));
  float tort = uTortie * smoothstep(0.455, 0.5, fbm(q*uTortieScale + 11.0));
  vec3 coat = mix(c1, c2, tort);

  // 털결/틱킹
  float grain = vnoise(p*vec3(1500.0, 1500.0, 520.0));
  float grain2 = vnoise(p*vec3(380.0, 380.0, 140.0) + 5.0);
  coat *= 0.86 + (0.16 + uTick)*grain + 0.12*grain2;

  // --- 컬러포인트 (얼굴/귀/다리/꼬리만 진함) ---
  float face = headW * smoothstep(0.001, 0.046, hz) * (1.0 - 0.55*smoothstep(0.02, 0.042, abs(p.x)));
  float pm = max(max(legW*(1.0 - smoothstep(0.05, 0.19, p.y)), pawW), max(tailW, max(vPartB.x, face)));
  vec3 pale = mix(coat, vec3(0.93, 0.88, 0.8), 0.86);
  coat = mix(coat, mix(pale, coat, clamp(pm, 0.0, 1.0)*uPointAmt), uPoint);

  // --- 흰색 얼룩: 발→배→가슴→주둥이 순으로 퍼짐 ---
  float white = 0.0;
  if (uWhite > 0.01) {
    // 부위별 퍼짐: 값이 1 보다 작으면 그 부위는 흰색이 늦게(또는 전혀) 오고, 크면 먼저 온다
    float wf = (1.0 - smoothstep(0.0, 0.3, p.y)) * (1.0 - headW) * (0.55 + 0.45*uWhiteD.w);
    float chest = 0.92 * smoothstep(0.1, 0.19, p.z) * (1.0 - smoothstep(0.2, 0.3, p.y)) * (1.0 - headW) * (0.4 + 0.6*uWhiteD.z) * (1.0 - 0.45*smoothstep(0.03, 0.075, abs(p.x)));
    // 목 앞쪽: 턱 밑에서 가슴까지 가운데를 따라 내려가는 띠. 주둥이의 흰색과 가슴의 흰색을 잇는다
    float throatW = 0.01 + 0.028*uWhiteT;
    float throat = (1.0 - smoothstep(throatW*0.5, throatW, abs(p.x))) * smoothstep(0.11, 0.17, p.z) * smoothstep(0.17, 0.22, p.y)
      * ((1.0 - headW) + headW*(1.0 - smoothstep(-0.03, -0.014, hy))) * min(1.0, 0.25 + 0.75*uWhiteT);
    float muzzle = headW * smoothstep(0.011, 0.046, hz) * (1.0 - smoothstep(-0.018, 0.017, hy)) * (0.35 + 0.65*uWhiteD.x);
    // 이마 줄: 콧등에서 이마로 올라간다. 퍼짐 값으로 시작하는 시점과 폭이 같이 변한다
    float blaze = smoothstep(0.75 - 0.3*uWhiteD.y, 1.0 - 0.3*uWhiteD.y, uWhite + 0.0001) * headW * 0.8 * min(uWhiteD.y, 1.2) * (1.0 - smoothstep(0.0, 0.004 + 0.032*uWhite*uWhiteD.y, abs(p.x))) * smoothstep(0.001, 0.031, hz);
    wf = max(max(wf, chest), max(max(muzzle, throat), blaze));
    wf -= 0.25*tailW*smoothstep(-0.47, -0.3, p.z);
    wf += uWhiteN * (0.42*(fbm(q*6.0 + 21.0) - 0.47) + 0.05*n1);
    float th = 1.12 - 1.4*pow(uWhite, 1.6);
    white = uWhite > 0.998 ? 1.0 : smoothstep(th - 0.012, th + 0.012, wf);
  }
  coat = mix(coat, vec3(0.93, 0.92, 0.89)*(0.94 + 0.06*grain), white);

  // --- 피부: 코, 발바닥 젤리, 귀 안쪽, 눈가 ---
  vec3 pink = vec3(0.72, 0.36, 0.36);
  // 코: 분홍 부분의 그림 모양. 꽉 찬 역삼각형/타원에서 T자(윗막대 + 가운데 기둥)까지
  float hm = hy - uMuz.x; // 주둥이를 옮기면 코·입선도 따라간다
  // 윗변은 고정하고 아래로 늘어난다
  float nH = 0.0082 * uMuz.y * uNoseLen;
  float nTop = uNose.x - 0.0198 + 0.0038*uMuz.y;
  float nb = nTop - nH + 0.0008; // 코 아래 끝 (인중이 시작하는 곳)
  float ny = (hm - (nTop - nH)) / nH;
  float nyc = clamp(ny, 0.0, 1.0);
  float nW = 0.0068 * uMuz.y * uNose.y; // 코 반폭
  float nu = abs(p.x) / nW; // 0 가운데 .. 1 코 가장자리
  // 꽉 찬 모양의 반폭: 역삼각형(아래로 갈수록 좁음)과 타원 사이
  float fullHW = mix(nyc, 0.97*sqrt(max(0.0, 1.0 - (2.0*nyc - 1.0)*(2.0*nyc - 1.0))), uNose.z);
  // T자의 기둥: 아래로 갈수록 가늘다
  float stemHW = uNoseT.w * (0.14 + 0.3*nyc);
  float bodyHW = mix(fullHW, stemHW, uNoseT.x);
  // 윗변: 양끝이 아래로 말린다
  float topY = 1.0 - 0.6*uNoseT.y*nu*nu;
  float below = 1.0 - smoothstep(topY - 0.06, topY + 0.08, ny);
  float body = smoothstep(0.0, 0.14, ny) * (1.0 - smoothstep(bodyHW - 0.07, bodyHW + 0.07, nu));
  // 윗막대: 윗변을 따라가는 띠. 끝으로 갈수록 얇아진다
  float barT = 0.36 * uNoseT.z * (1.0 - 0.45*nu*nu);
  float bar = smoothstep(topY - barT - 0.07, topY - barT + 0.07, ny) * (1.0 - smoothstep(0.93, 1.05, nu)) * smoothstep(0.0, 0.2, uNoseT.x);
  float tri = max(body, bar) * below;
  float upperW = headW * (1.0 - vPartB.z); // 아래턱 덩어리에는 코·인중을 그리지 않는다
  float noseMask = tri * upperW * smoothstep(0.028, 0.036, hz);
  gNose = noseMask;
  coat = mix(coat, mix(uNoseCol, pink, white*0.35), noseMask);
  // 발바닥 젤리: 가운데 큰 젤리 하나와 발가락 젤리 넷. 번지는 그라데이션이 아니라 또렷한 모양으로 그린다
  vec2 pawC = p.z > 0.0 ? uPaw.xy : uPaw.zw;
  vec2 pd = vec2(abs(p.x) - pawC.x, p.z - pawC.y);
  float padE = padEll(pd, vec2(0.0, 0.0065), vec2(0.0088, 0.0058));
  padE = min(padE, padEll(pd, vec2(0.0, 0.0105), vec2(0.0052, 0.0042))); // 큰 젤리 앞쪽 볼록
  padE = min(padE, min(padEll(pd, vec2(-0.0122, 0.0182), vec2(0.0037, 0.0049)), padEll(pd, vec2(0.0122, 0.0182), vec2(0.0037, 0.0049))));
  padE = min(padE, min(padEll(pd, vec2(-0.0042, 0.0238), vec2(0.0037, 0.0049)), padEll(pd, vec2(0.0042, 0.0238), vec2(0.0037, 0.0049))));
  float pad = pawW * (1.0 - smoothstep(0.9, 1.0, padE)) * (1.0 - smoothstep(0.0065, 0.0085, p.y));
  gPad = pad;
  coat = mix(coat, mix(uPadCol, pink, white*0.9), pad);
  // 귀 안쪽 살은 분홍, 거기서 자라는 털(셸)은 몸 털보다 밝은 색
  if (uShell > 0.0) coat = mix(coat, mix(coat, vec3(0.93, 0.91, 0.87), 0.55), vPartB.y);
  else coat = mix(coat, mix(uEarCol, coat, 0.25), vPartB.y*0.9);
  // 눈 바로 옆의 어두운 테두리(아이라인): 실제 눈 구멍 가장자리까지의 거리(정점에 저장됨)로 그린다
  float eyeDist = (1.0 - vPartB.w) * 0.006; // 머리 단위
  float liner = (1.0 - smoothstep(0.45*uLinerW, uLinerW, eyeDist)) * step(0.001, vPartB.w);
  coat = mix(coat, mix(uMark*0.12, vec3(0.045, 0.035, 0.035), 0.6), clamp(liner * uLiner, 0.0, 1.0));
  // 눈물 자국: 안쪽 눈구석에서 콧대 옆을 따라 내려가는 어두운 선. 눈구석 쪽이 진하고 코 쪽으로 가며 옅어진다
  if (uTear.x > 0.01) {
    vec2 tp = vec2(abs(p.x), hy), ta = uTearL.xy, tb = uTearL.zw;
    float tt = clamp(dot(tp - ta, tb - ta) / dot(tb - ta, tb - ta), 0.0, 1.0);
    float td = length(tp - mix(ta, tb, tt));
    float tw = 0.0052 * uTear.y * (1.0 - 0.45*tt);
    float tear = (1.0 - smoothstep(0.3*tw, tw, td)) * (1.0 - 0.6*tt) * headW * smoothstep(0.018, 0.028, hz);
    coat = mix(coat, mix(coat*0.1, vec3(0.04, 0.022, 0.016), 0.5), clamp(tear * uTear.x * 2.0, 0.0, 1.0)); // 선형 색이라 꽤 어두워야 눈에 보인다
  }
  // 눈 구멍 안쪽 벽은 항상 어둡다
  coat = mix(coat, vec3(0.05, 0.035, 0.035), smoothstep(0.985, 1.0, vPartB.w) * 0.9);
  // 인중: 코 밑에서 윗입술 갈라진 곳까지. 입 자체는 형상(윗입술·아랫입)으로 만들고 여기서는 그리지 않는다
  float my0 = -0.0242 - 0.0076*uMouth.x; // 윗입술 갈라진 곳의 높이
  float pt = clamp((nb - hm) / max(0.0005, nb - my0), 0.0, 1.0);
  float pw = uMouth2.x * (1.0 + 2.5*uMouth2.y*pt*pt);
  float phil = (1.0 - smoothstep(0.0004*pw, 0.001*pw, abs(p.x))) * smoothstep(my0 - 0.0017, my0 + 0.0003, hm) * (1.0 - smoothstep(nb - 0.0006, nb + 0.0009, hm));
  coat = mix(coat, coat*0.22, phil * upperW * smoothstep(0.018, 0.028, hz) * clamp(0.6*uMouth2.w, 0.0, 1.0));
  // 입 안: 닫았을 때 서로 파묻혀 있던 면은 털이 아니라 점막이다. 목구멍 쪽으로 갈수록 어둡다
  gInner = max(smoothstep(0.12, 0.5, vInner.x), smoothstep(vInner.y - 0.03, vInner.y + 0.05, uJaw));
  vec3 lining = mix(vec3(0.1, 0.022, 0.03), vec3(0.56, 0.24, 0.26), smoothstep(0.02, 0.05, hz));
  coat = mix(coat, lining, gInner);
  return coat;
}
`;

export interface CoatMaterial extends THREE.MeshPhysicalMaterial {
  userData: { uniforms: Record<string, THREE.IUniform> };
}

/** 같은 무늬를 조명 없이 UV 평면에 그린다. RGB는 PNG에 담을 sRGB 값이다. */
export function createCoatBakeMaterial(coat: CoatMaterial) {
  return new THREE.ShaderMaterial({
    uniforms: { ...coat.userData.uniforms, uJaw: { value: 0 } },
    vertexShader: `
      attribute vec2 bakeUv;
      ${FUR_VERT}
      void main() {
        vCanon = aCanon; vPartA = aPartA; vPartB = aPartB; vInner = aInner;
        vFurLen = furLength();
        gl_Position = vec4(bakeUv * 2.0 - 1.0, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      ${COMMON}
      void main() {
        vec3 color = clamp(catCoat(), 0.0, 1.0);
        gl_FragColor = sRGBTransferOETF(vec4(color, 1.0));
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}

// 털 가닥: 표준 좌표의 3D 셀마다 한 가닥. 위층으로 갈수록 가늘어지고, 뒤·아래로 눕는다
const SHELL_FRAG = /* glsl */ `{
   if (vFurLen < 0.0004) discard;
   vec3 fp = (vCanon + vec3(0.0, 0.25, 0.45) * uShell * vFurLen) * uFurFreq;
   float rnd = h13(floor(fp));
   float rad = length(fract(fp) - 0.5);
   if (rnd < uShell * uShell * 0.78 || rad > 0.68 * (1.0 - 0.62 * uShell)) discard;
 }`;
const SHELL_TINT = /* glsl */ `if (gNose > 0.4 || gPad > 0.4 || gInner > 0.05) discard; diffuseColor.rgb *= mix(0.62, 1.06, uShell);`;
const BASE_FRAG = /* glsl */ `diffuseColor.rgb *= mix(1.0, 0.7, smoothstep(0.004, 0.02, vFurLen) * (1.0 - gInner));`;

const FUR_VERT = /* glsl */ `
uniform vec4 uPetContact, uPetTrail;
uniform vec3 uPetDirection, uPetTrailDirection;
attribute vec3 aCanon; attribute vec4 aPartA; attribute vec4 aPartB; attribute vec2 aInner;
uniform vec4 uEyeP; // 왼눈 안구 중심 (rest 좌표) xyz, 반지름
uniform float uBlink; // 눈 감기 0..1
uniform vec2 uEarFur; // 귀 뒷면 털, 귀 안쪽 털 (배율)
uniform vec3 uEarTipAxis;
varying vec3 vCanon; varying vec4 vPartA; varying vec4 vPartB; varying float vFurLen; varying vec2 vInner;
uniform vec3 uHeadC; uniform float uShell, uFurLen, uScale;
uniform vec4 uFurD; // 장모 정도, 갈기, 꼬리 술, 배·바지 (뒤 셋은 1 이 보통)
// 부위별 털 길이 (성체 기준 m): 몸통·꼬리·목덜미는 길고 얼굴·발은 짧다
float furLength(){
  float legW = aPartA.x, tailW = aPartA.y, headW = aPartA.z, pawW = aPartA.w;
  float torsoW = clamp(1.0 - legW - tailW - headW - pawW, 0.0, 1.0);
  float hz = aCanon.z - uHeadC.z, hy = aCanon.y - uHeadC.y;
  float upper = smoothstep(0.09, 0.2, aCanon.y);
  float ruff = smoothstep(0.012, -0.03, hz) + 0.6*smoothstep(0.018, 0.04, abs(aCanon.x))*(1.0 - smoothstep(-0.012, 0.012, hy));
  // 장모: 온몸이 똑같이 길지 않다. 등은 눕고 짧은 편이고 목 갈기·가슴·배·뒷다리(바지)·꼬리가 풍성하며, 얼굴 앞쪽과 아랫다리는 짧다
  float lng = uFurD.x;
  float low = 1.0 - smoothstep(0.17, 0.245, aCanon.y); // 몸통 아래쪽 (배)
  float front = smoothstep(0.08, 0.16, aCanon.z); // 앞가슴·목 쪽
  float hind = 1.0 - smoothstep(-0.2, -0.1, aCanon.z); // 엉덩이·뒷다리 쪽
  float torsoL = 1.0 + lng*(-0.22 + 0.55*uFurD.w*low + 0.75*uFurD.y*front + 0.3*uFurD.w*hind);
  float legL = mix(0.22, 0.9, upper) * (1.0 + lng*upper*(0.5*uFurD.w*hind + 0.25*uFurD.y*front));
  float faceL = 0.14*(1.0 - 0.35*lng*smoothstep(0.012, 0.04, hz)) + (0.7 + 0.6*lng*uFurD.y)*clamp(ruff, 0.0, 1.0);
  float l = torsoW*torsoL + tailW*(1.25 + 0.9*lng*uFurD.z) + legW*legL + pawW*0.12 + headW*faceL;
  // 귀: 뒷면은 짧은 털로 덮여 있고(맨 판처럼 보이지 않게), 안쪽은 맨살이지만 밑동·가장자리에서 긴 털이 자라 나온다
  float earOut = aPartB.x * (1.0 - aPartB.y);
  l *= 1.0 - earOut * (1.0 - 0.42*uEarFur.x);
  float earTuft = max(0.0, aInner.y - 2.0);
  float tip = clamp(-aInner.x, 0.0, 1.0);
  // 양면의 끝자락에 짧은 털을 이어 붙여, 안쪽 털 다발이 옅어지는 곳에서도 윤곽이 드러난다.
  float tipFur = (0.0017 + 0.07*uFurLen) * mix(uEarFur.x, 0.65*uEarFur.y, aPartB.y);
  // 코 덩어리 전체가 아니라 분홍으로 칠해진 부분만 털이 없다 (프래그먼트에서 지운다)
  l *= (1.0 - aPartB.y) * (1.0 - smoothstep(0.55, 0.95, aPartB.w)); // 눈 가장자리로 갈수록 털이 짧아진다
  // 귀 안쪽 털은 몸 털 길이와 상관없이 일정한 길이가 있다 (단모도 귀 털은 있다)
  float fur = uFurLen * l + aPartB.y * earTuft * uEarFur.y * (0.013 + 0.6*uFurLen);
  return mix(fur, max(fur, tipFur), tip);
}`;

/** shared 가 주어지면 그 uniform 을 공유하는 털 셸(껍질 층) 머티리얼을 만든다. shell = 0..1 높이 */
export function createCoatMaterial(shared?: Record<string, THREE.IUniform>, shell = 0): CoatMaterial {
  const isShell = !!shared;
  const mat = new THREE.MeshPhysicalMaterial({
    roughness: 0.82,
    metalness: 0,
    sheen: 0.6,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(0.5, 0.48, 0.45),
  }) as CoatMaterial;
  const u: Record<string, THREE.IUniform> = shared ? { ...shared, uShell: { value: shell } } : {
    uShell: { value: 0 },
    uPetContact: { value: new THREE.Vector4(0, 0, 0, 0) },
    uPetTrail: { value: new THREE.Vector4(0, 0, 0, 0) },
    uPetDirection: { value: new THREE.Vector3() },
    uPetTrailDirection: { value: new THREE.Vector3() },
    uJaw: { value: 0 },
    uFurD: { value: new THREE.Vector4(0, 1, 1, 1) },
    uEarFur: { value: new THREE.Vector2(1, 1) },
    uEarTipAxis: { value: new THREE.Vector3(0, 1, 0) },
    uEyeP: { value: new THREE.Vector4(0, 0, 0, 0.01) },
    uBlink: { value: 0 },
    uFurLen: { value: 0.004 },
    uFurFreq: { value: 1100 },
    uScale: { value: 1 },
    uGround: { value: new THREE.Color() },
    uMark: { value: new THREE.Color() },
    uGround2: { value: new THREE.Color() },
    uMark2: { value: new THREE.Color() },
    uNoseCol: { value: new THREE.Color() },
    uPadCol: { value: new THREE.Color() },
    uPaw: { value: new THREE.Vector4(0.04, 0.14, 0.045, -0.2) },
    uEarCol: { value: new THREE.Color() },
    uSeed: { value: new THREE.Vector3() },
    uHeadC: { value: new THREE.Vector3() },
    uEyeC: { value: new THREE.Vector2(0.0152, 0.001) },
    uMuz: { value: new THREE.Vector3(0, 1, 1) },
    uNose: { value: new THREE.Vector3(0, 1, 0) },
    uNoseT: { value: new THREE.Vector4(0, 0.3, 1, 1) },
    uMouth: { value: new THREE.Vector4(1, 1, 1, 0) },
    uMouth2: { value: new THREE.Vector4(1, 0, 1, 1) },
    uRing: { value: new THREE.Vector3(1, 1, 1) },
    uNoseLen: { value: 1 },
    uLiner: { value: 1 },
    uTearL: { value: new THREE.Vector4(0.008, 0, 0.01, -0.012) },
    uTear: { value: new THREE.Vector2(0, 1) },
    uLinerW: { value: 0.0012 },
    uPattern: { value: 0 },
    uContrast: { value: 1 },
    uContrast2: { value: 1 },
    uTortie: { value: 0 },
    uTortieScale: { value: 20 },
    uWhite: { value: 0 },
    uWhiteD: { value: new THREE.Vector4(1, 1, 1, 1) },
    uWhiteN: { value: 1 },
    uWhiteT: { value: 1 },
    uPoint: { value: 0 },
    uPointAmt: { value: 1 },
    uCounter: { value: 0.5 },
    uTick: { value: 0 },
  };
  mat.userData.uniforms = u;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>' + FUR_VERT,
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vCanon = aCanon; vPartA = aPartA; vPartB = aPartB; vInner = aInner; vFurLen = furLength();
 // 눈 감기: 따로 달린 눈꺼풀이 아니라 눈 둘레의 살이 위아래에서 모여 눈을 덮는다. 눈 구멍 가장자리(aPartB.w = 1)가 감기는 선으로 모이고, 주변 살은 거리에 따라 덜 따라온다
 if (uBlink > 0.001 && aPartB.w > 0.0) {
   float bm = uBlink * smoothstep(0.0, 0.8, aPartB.w);
   vec3 ec = vec3(sign(transformed.x) * uEyeP.x, uEyeP.y - 0.22 * uEyeP.w, uEyeP.z); // 윗살이 더 많이 내려와 가운데보다 조금 아래에서 만난다
   float ny = mix(transformed.y, ec.y, bm);
   vec2 dd = vec2(transformed.x - ec.x, ny - uEyeP.y);
   float rr = uEyeP.w * 1.05;
   float zs = ec.z + sqrt(max(rr * rr - dot(dd, dd), 0.0)); // 눈알 위를 덮도록 앞으로 나온다
   transformed.y = ny;
   transformed.z = mix(transformed.z, max(transformed.z, zs), bm);
 }
 vec3 tipAxis = vec3(sign(aCanon.x) * uEarTipAxis.x, uEarTipAxis.yz);
 float tip = clamp(-aInner.x, 0.0, 1.0);
 vec3 lay = mix(vec3(0.0, -0.45, -0.35), tipAxis * 0.65, tip);
 transformed += (normal * uShell + lay * uShell * uShell) * (vFurLen * uScale);`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
 if (uShell > 0.0 && max(uPetContact.w, uPetTrail.w) > 0.001) {
   float radius = 0.052 * uScale;
   float brush = uPetContact.w * (1.0 - smoothstep(0.0, radius, distance(transformed, uPetContact.xyz)));
   float trail = uPetTrail.w * (1.0 - smoothstep(0.0, radius, distance(transformed, uPetTrail.xyz)));
   vec3 n = normalize(objectNormal);
   vec3 stroke = brush * uPetDirection + trail * uPetTrailDirection;
   vec3 tangent = stroke - n * dot(stroke, n);
   transformed += (tangent * 0.65 - n * max(brush, trail) * 0.7) * (vFurLen * uScale * uShell);
 }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}`)
      // 셸은 가닥이 아닌 픽셀을 먼저 버려서 무늬 계산(fbm 여러 번)을 건너뛴다
      .replace('#include <color_fragment>', `#include <color_fragment>\n ${isShell ? SHELL_FRAG : ''} diffuseColor.rgb = catCoat(); ${isShell ? SHELL_TINT : BASE_FRAG}`)
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.38, max(max(gNose, gPad), max(gInner, smoothstep(0.93, 1.0, vPartB.w))));`,
      );
  };
  mat.customProgramCacheKey = () => (isShell ? 'cat-coat-shell-v22' : 'cat-coat-v22');
  return mat;
}

export function applyCoat(mat: CoatMaterial, g: Genome, age: number, headC: [number, number, number], scale: number, paws?: [number, number, number, number]): string {
  const c = coatColors(g);
  const u = mat.userData.uniforms;
  (u.uHeadC.value as THREE.Vector3).set(headC[0], headC[1], headC[2]);
  (u.uGround.value as THREE.Color).set(c.ground);
  (u.uMark.value as THREE.Color).set(c.mark);
  (u.uGround2.value as THREE.Color).set(c.ground2);
  (u.uMark2.value as THREE.Color).set(c.mark2);
  (u.uNoseCol.value as THREE.Color).set(c.nose);
  (u.uPadCol.value as THREE.Color).set(c.pad);
  if (paws) (u.uPaw.value as THREE.Vector4).set(paws[0], paws[1], paws[2], paws[3]);
  (u.uEarCol.value as THREE.Color).set(c.earInner);
  const s = g.patternSeed;
  (u.uSeed.value as THREE.Vector3).set((s % 97) * 0.731, (s % 89) * 0.577, (s % 83) * 0.419);
  u.uPattern.value = c.pattern;
  u.uContrast.value = c.contrast;
  u.uContrast2.value = c.contrast2;
  u.uTortie.value = c.tortie;
  u.uTortieScale.value = c.tortieScale;
  u.uWhite.value = c.white;
  (u.uWhiteD.value as THREE.Vector4).set(g.whiteMuzzle * 2, g.whiteBlaze * 2, g.whiteChest * 2, g.whiteLegs * 2);
  u.uWhiteN.value = g.whiteNoise * 2;
  u.uWhiteT.value = g.whiteThroat * 2;
  u.uPoint.value = c.point;
  // 포인트 색은 태어날 때 옅고 자라면서 진해진다
  u.uPointAmt.value = 0.3 + 0.7 * Math.min(1, age * 1.4);
  u.uCounter.value = c.counter;
  // 털 길이: 단모 약 4mm ~ 장모 약 4cm. 새끼는 짧고 솜털이 있다
  const a = Math.min(1, Math.max(0, age));
  u.uFurLen.value = (0.0035 + 0.036 * g.furLength * g.furLength) * (0.6 + 0.4 * a) + 0.004 * (1 - a);
  u.uFurFreq.value = 1250 - 500 * g.furLength;
  u.uScale.value = scale;
  (u.uFurD.value as THREE.Vector4).set(g.furLength, g.furRuff * 2, g.furTail * 2, g.furBelly * 2);
  (u.uEyeC.value as THREE.Vector2).set(0.0152 * tune.eyeGap, 0.001 + tune.eyeY);
  (u.uMuz.value as THREE.Vector3).set(tune.muzzleY, tune.noseSize, tune.muzzleW);
  (u.uNose.value as THREE.Vector3).set(tune.noseY, tune.noseW, tune.noseRound);
  (u.uNoseT.value as THREE.Vector4).set(tune.noseT, tune.noseCurl, tune.noseBar, tune.noseStem);
  (u.uMouth.value as THREE.Vector4).set(tune.philLen + tune.lipDrop / 0.0076, 1, 1, 0);
  (u.uMouth2.value as THREE.Vector4).set(tune.philW, tune.philFlare, 1, tune.mouthDark);
  u.uNoseLen.value = tune.noseLen;
  u.uLinerW.value = 0.0009 * tune.linerW; // 눈꺼풀 가장자리(드러난 눈 둘레)에만 붙는 가는 선
  u.uLiner.value = tune.linerDark;
  {
    // 형상의 눈물고랑(anatomy.ts)과 같은 자리: 안쪽 눈구석 → 콧대 옆
    const ex = 0.0152 * tune.eyeGap, ey = 0.001 + tune.eyeY;
    const wi = 0.0078 * tune.eyeW + 0.0022 * tune.eyeInner, drop = 0.0072 * tune.eyeH * 0.36 * tune.canthus;
    const ax = ex - wi * 0.95, ay = ey - drop - 0.0005;
    const bx = ex * 0.42 + 0.0026, by = ey - 0.0165 + tune.muzzleY * 0.4;
    (u.uTearL.value as THREE.Vector4).set(ax, ay, ax + (bx - ax) * tune.tearLen, ay + (by - ay) * tune.tearLen);
    (u.uTear.value as THREE.Vector2).set(tune.tearDark, tune.tearLineW);
  }
  (u.uRing.value as THREE.Vector3).set(tune.ringSize, tune.ringSoft, tune.ringAmt);
  (u.uEarFur.value as THREE.Vector2).set(tune.earFurBack, tune.earFurIn);
  u.uTick.value = c.pattern === 3 && c.contrast > 0.5 ? 0.28 : 0;
  mat.sheenColor.set(c.ground).lerp(new THREE.Color(1, 1, 1), 0.5);
  mat.sheen = 0.45 + 0.4 * g.furLength;
  return c.name;
}
