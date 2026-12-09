// 고양이 한 마리: 유전자 + 나이 → 스킨드 메시, 골격, 눈, 수염.

import * as THREE from 'three';
import { buildAnatomy } from './anatomy';
import { buildMouth, type MouthPart } from './mouth';
import { QUALITY_FULL, QUALITY_PREVIEW, buildCatMesh, type CatMeshData } from './buildMesh';
import type { MeshRequest } from './mesh.worker';
import { applyCoat, createCoatMaterial, type CoatMaterial } from './coatMaterial';
import { canonGenome, coatColors, mulberry32, type Genome } from './genome';
import { buildNose } from './nose';
import { tune } from './tune';
import { BONE_DEFS, computeJoints, computeProportions, type HeadLayout, type Proportions, type V3 } from './rig';

// 무늬 좌표의 기준이 되는 표준 체형(표준 유전자의 성체)
const CANON_P = computeProportions(canonGenome(), 1);
const CANON_JOINTS = computeJoints(CANON_P);
// 표준 좌표에서 머리는 '머리 단위'(headScale 1)로 정규화된다
const CANON_PAWS: [number, number, number, number] = [CANON_JOINTS['frontPaw.L'][0], CANON_JOINTS['frontPaw.L'][2], CANON_JOINTS['hindPaw.L'][0], CANON_JOINTS['hindPaw.L'][2]];
const CANON_HEAD_C: V3 = [0, CANON_JOINTS.head[1] + 0.01, CANON_JOINTS.head[2] + 0.04];

const EYE_FRAG = /* glsl */ `
uniform vec3 uIris; uniform vec3 uIrisInner; uniform float uDilate; uniform float uIrisR;
varying vec3 vEyePos;
vec3 eyeColor(){
  vec3 n = normalize(vEyePos);
  float r = n.z > 0.0 ? length(n.xy) : 2.0;
  float irisR = uIrisR;
  float rr = r / irisR;
  vec2 pp = n.xy / (vec2(mix(0.07, 0.6, uDilate), 0.58) * irisR);
  float pupil = 1.0 - smoothstep(0.9, 1.06, length(pp));
  float ang = atan(n.y, n.x);
  float streak = 0.5 + 0.5*sin(ang*46.0 + sin(ang*9.0)*2.0);
  vec3 iris = mix(uIrisInner, uIris, smoothstep(0.1, 0.75, rr));
  iris *= 0.78 + 0.3*streak*smoothstep(0.1, 0.5, rr);
  iris *= 0.62 * (1.0 - 0.75*smoothstep(0.72, 1.0, rr));
  vec3 col = mix(iris, vec3(0.62, 0.58, 0.54), smoothstep(0.98, 1.03, rr));
  col = mix(col, vec3(0.004), pupil);
  // 윗눈꺼풀 그림자
  return col * mix(1.0, 0.6, smoothstep(0.2, 0.75, n.y));
}`;

export class Cat {
  readonly group = new THREE.Group();
  readonly material: CoatMaterial = createCoatMaterial();
  genome: Genome;
  age: number;
  mesh: THREE.SkinnedMesh | null = null;
  bones: Record<string, THREE.Bone> = {};
  rest: Record<string, THREE.Vector3> = {};
  proportions!: Proportions;
  coatName = '';
  stats = { vertices: 0, triangles: 0, bones: BONE_DEFS.length, ms: 0 };
  pupil = 0.42;
  private eyeMats: THREE.MeshPhysicalMaterial[] = [];
  private eyeUniforms: { uIris: THREE.IUniform; uIrisInner: THREE.IUniform; uDilate: THREE.IUniform; uIrisR: THREE.IUniform }[] = [];
  private furGroup = new THREE.Group();
  private shellMats: CoatMaterial[] = [];
  furVisible = true;
  /** 털 렌더링 품질: layers = 털 겹 수 배율(겹이 많을수록 털이 부드럽고 무겁다), density = 가닥 밀도 배율(높을수록 가늘고 촘촘하다) */
  furQuality = { layers: 1, density: 1 };
  private furPreview = false;
  private whiskers: THREE.LineSegments | null = null;
  private whiskerMat = new THREE.LineBasicMaterial({ color: 0xf2efe8, transparent: true, opacity: 0.38 });
  private tongueMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0.78, 0.36, 0.4), roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  private toothMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0.9, 0.87, 0.78), roughness: 0.3, clearcoat: 0.5 });
  private noseMat = new THREE.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.35, vertexColors: true });
  private tongue: THREE.Mesh | null = null;
  private tongueRest = new THREE.Vector3();
  private tongueReach = 0;

  constructor(genome: Genome, age = 1) {
    this.genome = genome;
    this.age = age;
    for (const sideName of ['L', 'R']) {
      const uniforms = {
        uIris: { value: new THREE.Color() },
        uIrisInner: { value: new THREE.Color() },
        uDilate: { value: 0.42 },
        uIrisR: { value: 0.9 },
      };
      const m = new THREE.MeshPhysicalMaterial({ roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
      m.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vEyePos;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n vEyePos = position;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\n${EYE_FRAG}`)
          .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = eyeColor();');
      };
      m.customProgramCacheKey = () => 'cat-eye2-' + sideName;
      this.eyeMats.push(m);
      this.eyeUniforms.push(uniforms);
    }
    this.rebuild();
  }

  /** 메시·골격을 다시 만든다. preview=true 면 낮은 해상도로 빠르게. */
  rebuild(preview = false) {
    const P = computeProportions(this.genome, this.age);
    const J = computeJoints(P);
    const anat = buildAnatomy(P, J);
    const data = buildCatMesh(anat, P, J, CANON_JOINTS, preview ? QUALITY_PREVIEW : QUALITY_FULL);
    this.applyMesh(P, J, anat, data, preview);
  }

  /** SDF 샘플링을 UI 스레드 밖에서 처리한다. */
  async rebuildInWorker(age: number, preview: boolean, signal: AbortSignal) {
    const P = computeProportions(this.genome, age);
    const J = computeJoints(P);
    const anat = buildAnatomy(P, J);
    const worker = new Worker(new URL('./mesh.worker.ts', import.meta.url), { type: 'module' });
    const request: MeshRequest = { proportions: P, joints: J, canonJoints: CANON_JOINTS, tune: { ...tune }, preview };
    const stop = () => worker.terminate();
    signal.addEventListener('abort', stop, { once: true });
    try {
      const data = await new Promise<CatMeshData | null>((resolve, reject) => {
        signal.addEventListener('abort', () => resolve(null), { once: true });
        worker.onmessage = ({ data }: MessageEvent<CatMeshData>) => resolve(data);
        worker.onerror = (error) => { error.preventDefault(); reject(new Error(error.message)); };
        worker.onmessageerror = () => reject(new Error('The mesh worker returned unreadable data'));
        worker.postMessage(request);
      });
      if (!data || signal.aborted) return false;
      this.age = age;
      this.applyMesh(P, J, anat, data, preview);
      return true;
    } finally {
      signal.removeEventListener('abort', stop);
      worker.terminate();
    }
  }

  private applyMesh(P: Proportions, J: Record<string, V3>, anat: ReturnType<typeof buildAnatomy>, data: CatMeshData, preview: boolean) {
    this.proportions = P;
    this.disposeMesh();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(data.skinIndex, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(data.skinWeight, 4));
    geo.setAttribute('aCanon', new THREE.BufferAttribute(data.canon, 3));
    geo.setAttribute('aPartA', new THREE.BufferAttribute(data.partA, 4));
    geo.setAttribute('aPartB', new THREE.BufferAttribute(data.partB, 4));
    geo.setAttribute('aInner', new THREE.BufferAttribute(data.inner, 2));
    geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
    geo.userData.earIndexStart = data.earIndexStart;
    geo.computeBoundingSphere();
    geo.computeBoundingBox();

    // 골격: 모든 본은 rest 에서 회전이 없는(월드 축 정렬) 상태
    const s = P.scale;
    this.bones = {};
    this.rest = {};
    const list: THREE.Bone[] = [];
    for (const [name, parent] of BONE_DEFS) {
      const bone = new THREE.Bone();
      bone.name = name;
      const j = J[name], pj: V3 = parent ? J[parent] : [0, 0, 0];
      bone.position.set((j[0] - pj[0]) * s, (j[1] - pj[1]) * s, (j[2] - pj[2]) * s);
      this.rest[name] = bone.position.clone();
      if (parent) this.bones[parent].add(bone);
      this.bones[name] = bone;
      list.push(bone);
    }
    const mesh = new THREE.SkinnedMesh(geo, this.material);
    mesh.name = 'Cat';
    mesh.add(this.bones.root);
    mesh.bind(new THREE.Skeleton(list));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.onBeforeRender = this.syncJaw;
    this.mesh = mesh;
    this.group.add(mesh);
    (this.material.userData.uniforms.uEarTipAxis.value as THREE.Vector3).fromArray(data.earTipAxis);
    this.buildFur(geo, mesh, preview);

    this.buildEyes(anat.head, s);
    this.buildWhiskers(anat.head, J.head, s);
    this.buildMouthParts(buildMouth(anat), J, anat.head.hs, s);
    this.buildNoseMesh(buildNose(anat), J.head, s);
    this.updateCoat();
    this.stats.vertices = data.positions.length / 3;
    this.stats.triangles = data.indices.length / 3;
    this.stats.ms = Math.round(data.buildMs);
  }

  /** 색/무늬만 갱신 (메시 재생성 없음) */
  updateCoat() {
    this.coatName = applyCoat(this.material, this.genome, this.age, CANON_HEAD_C, this.proportions.scale, CANON_PAWS);
    this.applyFurDensity();
    const cc = coatColors(this.genome);
    this.noseMat.color.set(cc.nose);
    const kitten = new THREE.Color('#6f93bd'); // 새끼 고양이의 푸른 눈
    const t = THREE.MathUtils.smoothstep(this.age, 0.08, 0.38);
    [this.genome.eyeColorL, this.genome.eyeColorR].forEach((hex, i) => {
      const c = kitten.clone().lerp(new THREE.Color(hex), t);
      (this.eyeUniforms[i].uIris.value as THREE.Color).copy(c);
      (this.eyeUniforms[i].uIrisInner.value as THREE.Color).copy(c).offsetHSL(0.04, 0.05, 0.14);
      this.eyeUniforms[i].uDilate.value = this.pupil;
      this.eyeUniforms[i].uIrisR.value = Math.min(1.1, 0.9 * tune.irisSize);
    });
  }

  setPupil(v: number) {
    this.pupil = v;
    for (const u of this.eyeUniforms) u.uDilate.value = v;
  }

  createEyeBakeMaterial(side: 'L' | 'R') {
    return new THREE.ShaderMaterial({
      uniforms: this.eyeUniforms[side === 'L' ? 0 : 1],
      vertexShader: `
        varying vec2 eyeUv;
        void main() {
          eyeUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: EYE_FRAG.replace('varying vec3 vEyePos;', 'varying vec2 eyeUv; vec3 vEyePos;') + `
        void main() {
          float phi = eyeUv.x * 6.28318530718;
          float theta = (1.0 - eyeUv.y) * 3.14159265359;
          vEyePos = vec3(-cos(phi) * sin(theta), cos(theta), sin(phi) * sin(theta));
          gl_FragColor = sRGBTransferOETF(vec4(eyeColor(), 1.0));
        }
      `,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
  }

  resetPose() {
    for (const name in this.bones) {
      const b = this.bones[name];
      b.position.copy(this.rest[name]);
      b.quaternion.identity();
      b.scale.set(1, 1, 1);
    }
    this.setTongue(0);
    this.setBlink(0);
  }

  /** 턱이 벌어진 각도를 셰이더에 알린다: 턱이 지나간 자리의 털이 입 안 색으로 바뀐다 */
  private syncJaw = () => {
    this.material.userData.uniforms.uJaw.value = this.bones.jaw ? this.bones.jaw.rotation.x : 0;
  };

  /** 혀 내밀기 0..1 (그루밍·하품용). 혀는 jaw 본에 붙어 있어 턱과 같이 움직인다 */
  setTongue(out: number) {
    const t = this.tongue;
    if (!t) return;
    t.position.copy(this.tongueRest);
    t.position.z += out * this.tongueReach;
    t.position.y += out * this.tongueReach * 0.14; // 아랫니 위로 넘어간다
    t.rotation.x = -out * 0.05;
  }

  /** 코 가죽: head 본에 붙인 보통 메시 */
  private buildNoseMesh(n: ReturnType<typeof buildNose>, head: V3, s: number) {
    if (!n.indices.length) return;
    const pos = new Float32Array(n.positions.length);
    for (let i = 0; i < pos.length; i += 3) {
      pos[i] = (n.positions[i] - head[0]) * s;
      pos[i + 1] = (n.positions[i + 1] - head[1]) * s;
      pos[i + 2] = (n.positions[i + 2] - head[2]) * s;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(n.colors, 3));
    geo.setIndex(n.indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.noseMat);
    mesh.name = 'nose';
    mesh.receiveShadow = true;
    this.bones.head.add(mesh);
  }

  /** 혀·이빨: 본에 붙인 보통 메시 (눈알과 같은 방식) */
  private buildMouthParts(m: ReturnType<typeof buildMouth>, J: Record<string, V3>, hs: number, s: number) {
    const make = (part: MouthPart, bone: string, mat: THREE.Material, name: string, pivot?: V3) => {
      if (!part.indices.length) return null;
      const o = pivot ?? J[bone];
      const pos = new Float32Array(part.positions.length);
      for (let i = 0; i < pos.length; i += 3) {
        pos[i] = (part.positions[i] - o[0]) * s;
        pos[i + 1] = (part.positions[i + 1] - o[1]) * s;
        pos[i + 2] = (part.positions[i + 2] - o[2]) * s;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setIndex(part.indices);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = name;
      mesh.receiveShadow = true;
      mesh.position.set((o[0] - J[bone][0]) * s, (o[1] - J[bone][1]) * s, (o[2] - J[bone][2]) * s);
      this.bones[bone].add(mesh);
      return mesh;
    };
    // 혀는 뿌리(뒤쪽 끝)를 축으로 돌도록 원점을 거기에 둔다
    const tp = m.tongue.positions;
    let root: V3 | undefined;
    if (tp.length) {
      let zMin = Infinity, y = 0;
      for (let i = 0; i < tp.length; i += 3) if (tp[i + 2] < zMin) { zMin = tp[i + 2]; y = tp[i + 1]; }
      root = [0, y, zMin];
    }
    this.tongue = make(m.tongue, 'jaw', this.tongueMat, 'tongue', root);
    if (this.tongue) this.tongueRest.copy(this.tongue.position);
    this.tongueReach = 0.011 * hs * s;
    make(m.lowerTeeth, 'jaw', this.toothMat, 'teeth.lower');
    make(m.upperTeeth, 'head', this.toothMat, 'teeth.upper');
  }

  private buildEyes(L: HeadLayout, s: number) {
    const geo = new THREE.SphereGeometry(L.eyeR * L.hs * s, 28, 20);
    ['eye.L', 'eye.R'].forEach((name, i) => {
      const eye = new THREE.Mesh(geo, this.eyeMats[i]);
      eye.name = name + '.mesh';
      eye.rotation.y = (i === 0 ? -1 : 1) * tune.gaze; // 바깥으로 돌리면 사시처럼 보인다
      this.bones[name].add(eye);
    });
    // 눈 감기는 셰이더에서 눈 둘레 살을 모아 덮는다 (coatMaterial 의 uBlink). 여기서는 눈 위치만 알려 준다
    (this.material.userData.uniforms.uEyeP.value as THREE.Vector4).set(L.eye[0] * s, L.eye[1] * s, L.eye[2] * s, L.eyeR * L.hs * s);
  }

  /** 눈 감기 0..1 (깜빡임): 눈 둘레 살이 위아래에서 모인다 */
  setBlink(v: number) {
    this.material.userData.uniforms.uBlink.value = Math.min(1, Math.max(0, v));
  }

  private buildWhiskers(L: HeadLayout, head: V3, s: number) {
    const rnd = mulberry32(this.genome.seed * 31 + 7);
    const pts: number[] = [];
    const hs = L.hs;
    const local = (x: number, y: number, z: number): V3 => [x * hs * s, (L.C[1] - head[1] + y * hs) * s, (L.C[2] - head[2] + z * hs) * s];
    const strand = (from: V3, dir: V3, len: number, droop: number) => {
      const SEG = 6;
      let prev = from;
      for (let i = 1; i <= SEG; i++) {
        const t = i / SEG;
        const p: V3 = [from[0] + dir[0] * len * t, from[1] + dir[1] * len * t - droop * len * t * t, from[2] + dir[2] * len * t - 0.25 * len * t * t];
        pts.push(...prev, ...p);
        prev = p;
      }
    };
    for (const sgn of [1, -1]) {
      for (let row = 0; row < 3; row++) {
        for (let i = 0; i < 4; i++) {
          const from = local(sgn * (0.0095 + i * 0.002) * tune.muzzleW, -0.0235 - row * 0.003 + tune.muzzleY, 0.051 + L.ml + tune.muzzleZ - i * 0.0026);
          const yaw = 0.95 + i * 0.1 + rnd() * 0.12;
          const pitch = 0.22 - row * 0.2 + (rnd() - 0.5) * 0.1;
          const dir: V3 = [sgn * Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
          strand(from, dir, (0.05 + i * 0.008 + rnd() * 0.008) * hs * s * (0.7 + 0.3 * this.age), 0.18);
        }
      }
      for (let i = 0; i < 3; i++) {
        const from = local(sgn * (L.ex - 0.0012 + i * 0.004), L.ey + 0.011 + i * 0.001, L.eyeSurfZ - 0.0068 - i * 0.002);
        const dir: V3 = [sgn * (0.25 + i * 0.2), 0.85, 0.35];
        const dl = Math.hypot(...dir);
        strand(from, [dir[0] / dl, dir[1] / dl, dir[2] / dl], (0.026 + rnd() * 0.008) * hs * s, 0.1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const lines = new THREE.LineSegments(geo, this.whiskerMat);
    lines.name = 'whiskers';
    lines.visible = this.furVisible;
    this.whiskers = lines;
    this.bones.head.add(lines);
  }

  /** 털: 같은 메시를 노멀 방향으로 여러 겹 띄우고 가닥 모양으로 뚫어 그린다 (셸 퍼) */
  private buildFur(geo: THREE.BufferGeometry, mesh: THREE.SkinnedMesh, preview: boolean) {
    this.furGroup.clear();
    this.group.add(this.furGroup);
    const MAX = 32;
    while (this.shellMats.length < MAX) {
      this.shellMats.push(createCoatMaterial(this.material.userData.uniforms, 0));
    }
    this.furPreview = preview;
    // 털을 끄면 셸을 아예 만들지 않는다 (그리는 비용도 없다)
    const n = preview || !this.furVisible ? 0 : Math.min(MAX, Math.max(2, Math.round((6 + 14 * this.genome.furLength) * this.furQuality.layers)));
    for (let i = 1; i <= n; i++) {
      const mat = this.shellMats[i - 1];
      mat.userData.uniforms.uShell.value = i / n;
      const shell = new THREE.SkinnedMesh(geo, mat);
      shell.bind(mesh.skeleton, mesh.bindMatrix);
      shell.frustumCulled = false;
      shell.receiveShadow = true;
      shell.onBeforeRender = this.syncJaw;
      this.furGroup.add(shell);
    }
    this.furGroup.visible = this.furVisible;
  }

  private furFreq = 0;
  /** 가닥 밀도: 털색을 다시 입힐 때 정해진 기본 빈도에 배율을 곱한다 */
  private applyFurDensity() {
    const u = this.material.userData.uniforms.uFurFreq;
    this.furFreq = u.value; // applyCoat 가 막 정한 기본값
    u.value = this.furFreq * this.furQuality.density;
  }

  /** 털 품질을 바꾼다. 겹 수가 바뀌면 털 셸을 다시 만든다 */
  setFurQuality(layers: number, density: number) {
    const rebuild = layers !== this.furQuality.layers;
    this.furQuality.layers = layers;
    this.furQuality.density = density;
    this.material.userData.uniforms.uFurFreq.value = this.furFreq * density;
    if (rebuild && this.mesh && this.furVisible && !this.furPreview) this.buildFur(this.mesh.geometry, this.mesh, false);
  }

  setFurVisible(v: boolean) {
    this.furVisible = v;
    this.furGroup.visible = v;
    if (this.whiskers) this.whiskers.visible = v;
    if (v && this.mesh && !this.furPreview && this.furGroup.children.length === 0) this.buildFur(this.mesh.geometry, this.mesh, false);
    if (!v) this.furGroup.clear();
  }

  private disposeMesh() {
    this.furGroup.clear();
    if (!this.mesh) return;
    this.group.remove(this.mesh);
    this.mesh.traverse((o) => {
      const g = (o as THREE.Mesh).geometry;
      if (g) g.dispose();
    });
    this.mesh.skeleton.dispose();
    this.mesh = null;
  }

  dispose() {
    this.disposeMesh();
    this.material.dispose();
    this.shellMats.forEach((m) => m.dispose());
    this.eyeMats.forEach((m) => m.dispose());
    this.whiskerMat.dispose();
    this.tongueMat.dispose();
    this.noseMat.dispose();
    this.toothMat.dispose();
  }
}
