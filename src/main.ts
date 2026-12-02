// 고양이 생성기 뷰어: 유전자/나이를 조절하며 모델과 리깅을 확인한다.

import GUI from 'lil-gui';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { animateCat, type AnimMode } from './cat/animation';
import { Cat } from './cat/Cat';
import { defaultGenome, randomGenome, type Genome } from './cat/genome';
import { exportCatGLB } from './export';

const app = document.getElementById('app')!;
const info = document.getElementById('info')!;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#cfd6dc');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.01, 50);
camera.position.set(0.75, 0.38, 0.85);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.17, 0);
controls.enableDamping = true;
controls.minDistance = 0.12;
controls.maxDistance = 4;

const sun = new THREE.DirectionalLight(0xfff4e6, 2.4);
sun.position.set(0.9, 1.6, 1.1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = sun.shadow.camera.bottom = -0.7;
sun.shadow.camera.right = sun.shadow.camera.top = 0.7;
sun.shadow.camera.near = 0.1;
sun.shadow.camera.far = 5;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.004;
scene.add(sun);
scene.add(new THREE.HemisphereLight(0xdfe9f5, 0x8a7f72, 0.5));

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(1.6, 64),
  new THREE.MeshStandardMaterial({ color: '#b9c0c4', roughness: 0.95 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// ---------------- 상태 ----------------
const genome: Genome = defaultGenome();
const view = {
  age: 1,
  seed: 1,
  animation: 'idle' as AnimMode,
  speed: 1,
  skeleton: false,
  wireframe: false,
  pupil: 0.35,
  autoFrame: true,
};

const cat = new Cat(genome, view.age);
scene.add(cat.group);
let skeletonHelper: THREE.SkeletonHelper | null = null;

function refreshHelpers() {
  if (skeletonHelper) {
    scene.remove(skeletonHelper);
    skeletonHelper.dispose();
    skeletonHelper = null;
  }
  if (view.skeleton && cat.mesh) {
    skeletonHelper = new THREE.SkeletonHelper(cat.mesh);
    (skeletonHelper.material as THREE.LineBasicMaterial).depthTest = false;
    skeletonHelper.renderOrder = 10;
    scene.add(skeletonHelper);
  }
  cat.material.wireframe = view.wireframe;
}

function ageLabel(a: number) {
  const months = 1 + a * 11;
  return a >= 0.999 ? '성체 (12개월+)' : months < 2 ? `새끼 (약 ${Math.round(months * 4.3)}주)` : `${months.toFixed(1)}개월`;
}

function updateInfo() {
  const s = cat.stats;
  info.innerHTML =
    `<b>${cat.coatName}</b><br>` +
    `${ageLabel(view.age)} · 어깨높이 약 ${(25 * cat.proportions.scale * cat.proportions.legLength).toFixed(0)}cm<br>` +
    `정점 ${s.vertices.toLocaleString()} · 삼각형 ${s.triangles.toLocaleString()} · 본 ${s.bones} · 생성 ${s.ms}ms`;
}

function frameCamera() {
  if (!view.autoFrame) return;
  const s = cat.proportions.scale;
  const dir = camera.position.clone().sub(controls.target).normalize();
  controls.target.set(0, 0.17 * s, -0.03 * s);
  camera.position.copy(controls.target).addScaledVector(dir, 1.25 * s + 0.12);
}

let fullTimer = 0;
function rebuild(preview: boolean) {
  cat.age = view.age;
  cat.rebuild(preview);
  refreshHelpers();
  frameCamera();
  updateInfo();
}
/** 형태가 바뀌는 변경: 즉시 저해상도 미리보기, 잠시 뒤 고해상도 */
function shapeChanged() {
  rebuild(true);
  clearTimeout(fullTimer);
  fullTimer = window.setTimeout(() => rebuild(false), 220);
}
function coatChanged() {
  cat.updateCoat();
  updateInfo();
}

// ---------------- GUI ----------------
const gui = new GUI({ title: '고양이 생성기', width: 310 });
const actions = {
  random: () => {
    view.seed = Math.floor(Math.random() * 1e6);
    Object.assign(genome, randomGenome(view.seed));
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
    shapeChanged();
  },
  reset: () => {
    Object.assign(genome, defaultGenome());
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
    shapeChanged();
  },
  exportGLB: () => exportCatGLB(cat, `cat-${genome.seed}-age${view.age.toFixed(2)}.glb`),
};
gui.add(actions, 'random').name('🎲 랜덤 고양이');
gui.add(actions, 'reset').name('기본 고양이로');
gui.add(view, 'age', 0, 1, 0.01).name('나이 (새끼 → 성체)').onChange(shapeChanged);

const fBody = gui.addFolder('체형 / 골격');
fBody.add(genome, 'size', 0, 1, 0.01).name('크기').onChange(shapeChanged);
fBody.add(genome, 'bodyLength', 0, 1, 0.01).name('몸 길이').onChange(shapeChanged);
fBody.add(genome, 'legLength', 0, 1, 0.01).name('다리 길이').onChange(shapeChanged);
fBody.add(genome, 'shortLegs').name('짧은 다리 (먼치킨)').onChange(shapeChanged);
fBody.add(genome, 'build', 0, 1, 0.01).name('골격 (날씬 ↔ 다부짐)').onChange(shapeChanged);
fBody.add(genome, 'weight', 0, 1, 0.01).name('체중 (마름 ↔ 통통)').onChange(shapeChanged);

const fHead = gui.addFolder('머리 / 얼굴');
fHead.add(genome, 'headShape', 0, 1, 0.01).name('머리형 (둥근 ↔ 쐐기)').onChange(shapeChanged);
fHead.add(genome, 'muzzle', 0, 1, 0.01).name('주둥이 길이').onChange(shapeChanged);
fHead.add(genome, 'cheeks', 0, 1, 0.01).name('볼살').onChange(shapeChanged);
fHead.add(genome, 'eyeSize', 0, 1, 0.01).name('눈 크기').onChange(shapeChanged);
fHead.add(genome, 'eyeShape', 0, 1, 0.01).name('눈 모양 (둥근 ↔ 아몬드)').onChange(shapeChanged);
fHead.addColor(genome, 'eyeColorL').name('눈 색 (왼쪽)').onChange(coatChanged);
fHead.addColor(genome, 'eyeColorR').name('눈 색 (오른쪽)').onChange(coatChanged);

const fEar = gui.addFolder('귀 / 꼬리');
fEar.add(genome, 'earSize', 0, 1, 0.01).name('귀 크기').onChange(shapeChanged);
fEar.add(genome, 'earSet', 0, 1, 0.01).name('귀 간격').onChange(shapeChanged);
fEar.add(genome, 'earType', { 일반: 'straight', '접힌 귀 (폴드)': 'fold', '말린 귀 (컬)': 'curl' }).name('귀 형태').onChange(shapeChanged);
fEar.add(genome, 'tailLength', 0, 1, 0.01).name('꼬리 길이 (밥테일 ↔ 긴)').onChange(shapeChanged);
fEar.add(genome, 'tailThickness', 0, 1, 0.01).name('꼬리 굵기').onChange(shapeChanged);

const fCoat = gui.addFolder('털 / 무늬');
fCoat.add(genome, 'furLength', 0, 1, 0.01).name('털 길이 (단모 ↔ 장모)').onChange(shapeChanged);
fCoat.add(genome, 'eumelanin', { 블랙: 'black', 초콜릿: 'chocolate', 시나몬: 'cinnamon' }).name('기본 색소').onChange(coatChanged);
fCoat.add(genome, 'dilute').name('희석 (블루/크림)').onChange(coatChanged);
fCoat.add(genome, 'orange', { 없음: 'none', '오렌지(치즈)': 'orange', '카오스/삼색': 'tortie' }).name('오렌지 유전자').onChange(coatChanged);
fCoat.add(genome, 'agouti').name('태비 무늬 발현').onChange(coatChanged);
fCoat.add(genome, 'tabby', { 고등어: 'mackerel', 클래식: 'classic', 스팟: 'spotted', 틱: 'ticked' }).name('태비 종류').onChange(coatChanged);
fCoat.add(genome, 'silver').name('실버').onChange(coatChanged);
fCoat.add(genome, 'white', 0, 1, 0.01).name('흰색 얼룩').onChange(coatChanged);
fCoat.add(genome, 'colorpoint').name('컬러포인트 (샴)').onChange(coatChanged);
fCoat.add(genome, 'patternSeed', 0, 99999, 1).name('무늬 시드').onChange(coatChanged);

const fView = gui.addFolder('리깅 / 보기');
fView.add(view, 'animation', { '바인드 포즈': 'rest', 대기: 'idle', 걷기: 'walk' }).name('애니메이션');
fView.add(view, 'speed', 0.2, 2.5, 0.05).name('걷기 속도');
fView.add(view, 'pupil', 0, 1, 0.01).name('동공 크기').onChange((v: number) => cat.setPupil(v));
fView.add(view, 'skeleton').name('골격 표시').onChange(refreshHelpers);
fView.add(view, 'wireframe').name('와이어프레임').onChange(refreshHelpers);
fView.add(view, 'autoFrame').name('카메라 자동 맞춤');
fView.add(actions, 'exportGLB').name('GLB 내보내기 (메시+리그)');
fBody.close();
fHead.close();
fEar.close();

// URL 파라미터로 초기 상태 지정 (?seed=123&age=0.2&anim=walk)
const params = new URLSearchParams(location.search);
if (params.has('seed')) {
  view.seed = Number(params.get('seed'));
  Object.assign(genome, randomGenome(view.seed));
}
if (params.has('age')) view.age = Number(params.get('age'));
if (params.has('anim')) view.animation = params.get('anim') as AnimMode;
if (params.has('seed') || params.has('age')) {
  gui.controllersRecursive().forEach((c) => c.updateDisplay());
  rebuild(false);
}
frameCamera();
// 디버그용 카메라: ?cam=x,y,z,dist,targetY (방향 벡터, 거리 배율, 목표 높이)
if (params.has('cam')) {
  const [x, y, z, d = 1, ty = 0.17, tz = -0.03] = params.get('cam')!.split(',').map(Number);
  const s = cat.proportions.scale;
  controls.target.set(0, ty * s, tz * s);
  camera.position.copy(controls.target).addScaledVector(new THREE.Vector3(x, y, z).normalize(), d * (1.25 * s + 0.12));
  view.autoFrame = false;
}
if (params.get('ui') === '0') gui.hide();
updateInfo();
Object.assign(window, { cat, view, genome, camera, controls, rebuild });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const t = clock.getElapsedTime();
  animateCat(cat, view.animation, t, view.speed);
  controls.update();
  renderer.render(scene, camera);
});
