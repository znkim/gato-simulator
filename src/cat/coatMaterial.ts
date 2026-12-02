// 털 무늬 머티리얼: 텍스처 없이 "표준 체형 좌표(aCanon)" 위에서 무늬를 절차적으로 계산한다.
// 좌표가 본에 고정되어 있어 새끼→성체로 자라도 같은 무늬가 유지된다.

import * as THREE from 'three';
import { coatColors, type Genome } from './genome';

const COMMON = /* glsl */ `
uniform vec3 uHeadC;
uniform float uShell, uFurFreq;
varying float vFurLen;
uniform vec3 uGround, uMark, uGround2, uMark2, uNoseCol, uPadCol, uEarCol, uSeed;
uniform float uPattern, uContrast, uContrast2, uTortie, uTortieScale, uWhite, uPoint, uPointAmt, uCounter, uTick;
varying vec3 vCanon;
varying vec4 vPartA;
varying vec4 vPartB;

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
  float eyeRing = headW * (1.0 - smoothstep(0.011, 0.019, length(vec2(abs(p.x) - 0.0152, (hy - 0.001)*1.25)))) * smoothstep(0.015, 0.03, hz);
  under = clamp(under + 0.8*eyeRing, 0.0, 1.0);
  stripe *= 1.0 - 0.8*eyeRing;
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
    float wf = 1.0 - smoothstep(0.0, 0.3, p.y);
    float chest = 0.92 * smoothstep(0.1, 0.19, p.z) * (1.0 - smoothstep(0.2, 0.3, p.y)) * (1.0 - headW);
    float muzzle = headW * smoothstep(0.011, 0.046, hz) * (1.0 - smoothstep(-0.018, 0.017, hy));
    float blaze = smoothstep(0.45, 0.7, uWhite) * headW * 0.8 * (1.0 - smoothstep(0.0, 0.006 + 0.03*uWhite, abs(p.x))) * smoothstep(0.001, 0.031, hz);
    wf = max(max(wf, chest), max(muzzle, blaze));
    wf -= 0.25*tailW*smoothstep(-0.47, -0.3, p.z);
    wf += 0.42*(fbm(q*6.0 + 21.0) - 0.47) + 0.05*n1;
    float th = 1.12 - 1.4*pow(uWhite, 1.6);
    white = uWhite > 0.998 ? 1.0 : smoothstep(th - 0.012, th + 0.012, wf);
  }
  coat = mix(coat, vec3(0.93, 0.92, 0.89)*(0.94 + 0.06*grain), white);

  // --- 피부: 코, 발바닥 젤리, 귀 안쪽, 눈가 ---
  vec3 pink = vec3(0.72, 0.36, 0.36);
  // 코: 역삼각형 (위가 넓고 아래가 뾰족)
  float ny = (hy + 0.0162) / 0.0082;
  float tri = smoothstep(0.0, 0.14, ny) * (1.0 - smoothstep(0.9, 1.04, ny)) * (1.0 - smoothstep(0.0062*ny - 0.0005, 0.0062*ny + 0.0005, abs(p.x)));
  float noseMask = tri * headW * smoothstep(0.028, 0.036, hz);
  coat = mix(coat, mix(uNoseCol, pink, white*0.35), noseMask);
  float pad = pawW * (1.0 - smoothstep(0.0022, 0.0042, p.y));
  coat = mix(coat, mix(uPadCol, pink, white*0.9), pad);
  coat = mix(coat, mix(uEarCol, coat, 0.25), vPartB.y*0.9);
  coat = mix(coat, mix(uMark*0.25, vec3(0.25, 0.12, 0.11), white), vPartB.w*0.92);
  // 입선과 인중
  float mx = abs(p.x);
  float ym = -0.0243 - 0.003*sin(3.14159*clamp(mx/0.012, 0.0, 1.0));
  float mouth = (1.0 - smoothstep(0.0005, 0.0013, abs(hy - ym))) * (1.0 - smoothstep(0.0095, 0.0125, mx));
  float phil = (1.0 - smoothstep(0.0004, 0.001, mx)) * smoothstep(-0.0255, -0.0235, hy) * (1.0 - smoothstep(-0.016, -0.0145, hy));
  coat = mix(coat, coat*0.22, max(mouth, phil) * headW * smoothstep(0.018, 0.028, hz) * 0.85);
  return coat;
}
`;

export interface CoatMaterial extends THREE.MeshPhysicalMaterial {
  userData: { uniforms: Record<string, THREE.IUniform> };
}

// 털 가닥: 표준 좌표의 3D 셀마다 한 가닥. 위층으로 갈수록 가늘어지고, 뒤·아래로 눕는다
const SHELL_FRAG = /* glsl */ `{
   if (vFurLen < 0.0004) discard;
   vec3 fp = (vCanon + vec3(0.0, 0.25, 0.45) * uShell * vFurLen) * uFurFreq;
   float rnd = h13(floor(fp));
   float rad = length(fract(fp) - 0.5);
   if (rnd < uShell * uShell * 0.78 || rad > 0.68 * (1.0 - 0.62 * uShell)) discard;
   diffuseColor.rgb *= mix(0.62, 1.06, uShell);
 }`;
const BASE_FRAG = /* glsl */ `diffuseColor.rgb *= mix(1.0, 0.7, smoothstep(0.004, 0.02, vFurLen));`;

const FUR_VERT = /* glsl */ `
attribute vec3 aCanon; attribute vec4 aPartA; attribute vec4 aPartB;
varying vec3 vCanon; varying vec4 vPartA; varying vec4 vPartB; varying float vFurLen;
uniform vec3 uHeadC; uniform float uShell, uFurLen, uScale;
// 부위별 털 길이 (성체 기준 m): 몸통·꼬리·목덜미는 길고 얼굴·발은 짧다
float furLength(){
  float legW = aPartA.x, tailW = aPartA.y, headW = aPartA.z, pawW = aPartA.w;
  float torsoW = clamp(1.0 - legW - tailW - headW - pawW, 0.0, 1.0);
  float hz = aCanon.z - uHeadC.z, hy = aCanon.y - uHeadC.y;
  float upper = smoothstep(0.09, 0.2, aCanon.y);
  float ruff = smoothstep(0.012, -0.03, hz) + 0.6*smoothstep(0.018, 0.04, abs(aCanon.x))*(1.0 - smoothstep(-0.012, 0.012, hy));
  float l = torsoW + tailW*1.25 + legW*mix(0.22, 0.9, upper) + pawW*0.12 + headW*(0.14 + 0.7*clamp(ruff, 0.0, 1.0));
  l *= 1.0 - 0.88*aPartB.x;
  l *= (1.0 - aPartB.y) * (1.0 - smoothstep(0.2, 0.5, aPartB.z)) * (1.0 - aPartB.w);
  return uFurLen * l;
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
    uFurLen: { value: 0.004 },
    uFurFreq: { value: 1100 },
    uScale: { value: 1 },
    uGround: { value: new THREE.Color() },
    uMark: { value: new THREE.Color() },
    uGround2: { value: new THREE.Color() },
    uMark2: { value: new THREE.Color() },
    uNoseCol: { value: new THREE.Color() },
    uPadCol: { value: new THREE.Color() },
    uEarCol: { value: new THREE.Color() },
    uSeed: { value: new THREE.Vector3() },
    uHeadC: { value: new THREE.Vector3() },
    uPattern: { value: 0 },
    uContrast: { value: 1 },
    uContrast2: { value: 1 },
    uTortie: { value: 0 },
    uTortieScale: { value: 20 },
    uWhite: { value: 0 },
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
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vCanon = aCanon; vPartA = aPartA; vPartB = aPartB; vFurLen = furLength(); transformed += (normal * uShell + vec3(0.0, -0.45, -0.35) * uShell * uShell) * (vFurLen * uScale);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n diffuseColor.rgb = catCoat(); ${isShell ? SHELL_FRAG : BASE_FRAG}`)
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.38, max(smoothstep(0.35, 0.6, vPartB.z), vPartB.w));`,
      );
  };
  mat.customProgramCacheKey = () => (isShell ? 'cat-coat-shell-v1' : 'cat-coat-v1');
  return mat;
}

export function applyCoat(mat: CoatMaterial, g: Genome, age: number, headC: [number, number, number], scale: number): string {
  const c = coatColors(g);
  const u = mat.userData.uniforms;
  (u.uHeadC.value as THREE.Vector3).set(headC[0], headC[1], headC[2]);
  (u.uGround.value as THREE.Color).set(c.ground);
  (u.uMark.value as THREE.Color).set(c.mark);
  (u.uGround2.value as THREE.Color).set(c.ground2);
  (u.uMark2.value as THREE.Color).set(c.mark2);
  (u.uNoseCol.value as THREE.Color).set(c.nose);
  (u.uPadCol.value as THREE.Color).set(c.pad);
  (u.uEarCol.value as THREE.Color).set(c.earInner);
  const s = g.patternSeed;
  (u.uSeed.value as THREE.Vector3).set((s % 97) * 0.731, (s % 89) * 0.577, (s % 83) * 0.419);
  u.uPattern.value = c.pattern;
  u.uContrast.value = c.contrast;
  u.uContrast2.value = c.contrast2;
  u.uTortie.value = c.tortie;
  u.uTortieScale.value = c.tortieScale;
  u.uWhite.value = c.white;
  u.uPoint.value = c.point;
  // 포인트 색은 태어날 때 옅고 자라면서 진해진다
  u.uPointAmt.value = 0.3 + 0.7 * Math.min(1, age * 1.4);
  u.uCounter.value = c.counter;
  // 털 길이: 단모 약 4mm ~ 장모 약 4cm. 새끼는 짧고 솜털이 있다
  const a = Math.min(1, Math.max(0, age));
  u.uFurLen.value = (0.0035 + 0.036 * g.furLength * g.furLength) * (0.6 + 0.4 * a) + 0.004 * (1 - a);
  u.uFurFreq.value = 1250 - 500 * g.furLength;
  u.uScale.value = scale;
  u.uTick.value = c.pattern === 3 && c.contrast > 0.5 ? 0.28 : 0;
  mat.sheenColor.set(c.ground).lerp(new THREE.Color(1, 1, 1), 0.5);
  mat.sheen = 0.45 + 0.4 * g.furLength;
  return c.name;
}
