// 고양이 생성기 뷰어: 유전자/나이를 조절하며 모델과 리깅을 확인한다.

import GUI from 'lil-gui';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { animateCat, gait, type AnimMode } from './cat/animation';
import { applyPreset, applyPresetData, deletePreset, loadPresets, makePreset, resetTune, savePreset, saveTune, tune, setBaseToCurrent, clearBase, tuneBase } from './cat/tune';
import { Cat } from './cat/Cat';
import { coatColors, defaultGenome, randomGenome, type Genome } from './cat/genome';
import { exportCatGLB } from './export';

const app = document.getElementById('app')!;
const info = document.getElementById('info')!;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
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
// 왼쪽 드래그 = 회전, 휠 굴리기 = 확대/축소, 휠(가운데 버튼)·오른쪽 드래그 = 화면 이동
controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
controls.screenSpacePanning = true;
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

// ---------------- 바닥 무늬 ----------------
// 그림 파일 없이 캔버스에 그려서 만든다. 지름 3.2m 바닥에 repeat 번 되풀이된다
type FloorKind = 'plain' | 'wood' | 'darkwood' | 'carpet' | 'rug';
const FLOORS: [FloorKind, string][] = [['plain', '기본'], ['wood', '원목'], ['darkwood', '어두운 원목'], ['carpet', '어두운 카펫'], ['rug', '밝은 러그']];
const floorTex = new Map<FloorKind, THREE.Texture>();
function makeFloorTexture(kind: FloorKind): THREE.Texture {
  const S = 1024;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d')!;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  if (kind === 'wood' || kind === 'darkwood') {
    const dark = kind === 'darkwood';
    const ROWS = 8, h = S / ROWS;
    for (let r = 0; r < ROWS; r++) {
      // 널빤지: 줄마다 이음매 위치를 어긋나게 둔다
      let x = -rnd() * S * 0.5;
      while (x < S) {
        const w = S * (0.45 + rnd() * 0.4);
        const hue = 26 + rnd() * 8, sat = 38 + rnd() * 14, lit = (dark ? 19 : 52) + rnd() * (dark ? 7 : 10);
        g.fillStyle = `hsl(${hue} ${sat}% ${lit}%)`;
        g.fillRect(x, r * h, w, h);
        // 나뭇결: 길게 흐르는 가는 선
        for (let i = 0; i < 26; i++) {
          const y = r * h + rnd() * h, amp = 1 + rnd() * 3, ph = rnd() * 6;
          g.strokeStyle = `hsla(${hue - 4} ${sat}% ${lit + (rnd() < 0.5 ? -9 : 6)}% / ${0.12 + rnd() * 0.2})`;
          g.lineWidth = 0.6 + rnd() * 1.4;
          g.beginPath();
          for (let px = 0; px <= w; px += 16) g.lineTo(x + px, y + Math.sin(px * 0.012 + ph) * amp);
          g.stroke();
        }
        g.fillStyle = 'rgba(0, 0, 0, 0.45)';
        g.fillRect(x + w - 1.5, r * h, 2.5, h); // 이음매
        x += w;
      }
      g.fillStyle = 'rgba(0, 0, 0, 0.5)';
      g.fillRect(0, r * h, S, 2.5);
    }
  } else {
    // 카펫·러그: 짧은 털의 얼룩덜룩한 알갱이와 희미한 짜임
    const dark = kind === 'carpet';
    g.fillStyle = dark ? '#2b3039' : '#c9bca8';
    g.fillRect(0, 0, S, S);
    const img = g.getImageData(0, 0, S, S);
    for (let i = 0; i < img.data.length; i += 4) {
      const px = (i / 4) % S, py = Math.floor(i / 4 / S);
      const weave = ((px >> 2) + (py >> 2)) % 2 ? 3 : -3;
      const n = (rnd() - 0.5) * (dark ? 26 : 30) + weave;
      img.data[i] += n;
      img.data[i + 1] += n;
      img.data[i + 2] += n;
    }
    g.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const rep = kind === 'wood' || kind === 'darkwood' ? 6 : 7; // 널빤지 폭 약 7cm
  tex.repeat.set(rep, rep);
  tex.anisotropy = 8;
  return tex;
}
function applyFloor() {
  const kind = FLOORS.some((f) => f[0] === view.floor) ? (view.floor as FloorKind) : 'plain';
  const mat = ground.material;
  if (kind === 'plain') {
    mat.map = null;
    mat.color.set('#b9c0c4');
    mat.roughness = 0.95;
  } else {
    if (!floorTex.has(kind)) floorTex.set(kind, makeFloorTexture(kind));
    mat.map = floorTex.get(kind)!;
    mat.color.set('#ffffff');
    mat.roughness = kind === 'wood' || kind === 'darkwood' ? 0.62 : 1;
  }
  mat.needsUpdate = true;
}

// ---------------- 상태 ----------------
const genome: Genome = defaultGenome();
const view = {
  age: 1,
  seed: 873105,
  animation: 'stretch' as AnimMode,
  speed: 1,
  skeleton: false,
  wireframe: false,
  pupil: 0.326,
  autoPupil: true,
  fur: true,
  light: 0.67,
  refOpacity: 0.35,
  refScale: 1,
  refYaw: 0,
  refX: 0,
  refY: 0,
  refZ: 0,
  hideCat: false,
  autoFrame: true,
  jawOpen: 0, // 입 벌려 보기 (0..1)
  tongueOut: 0, // 혀 내밀어 보기 (0..1)
  blink: 0, // 눈 감아 보기 (0..1)
  gaze: true, // 카메라 보기: 어느 자세에서든 고양이가 카메라를 쳐다본다
  floor: 'carpet', // 바닥 무늬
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
  cat.setFurVisible(view.fur && !view.wireframe);
}

function ageLabel(a: number) {
  const months = 1 + a * 11;
  return a >= 0.999 ? '성체 (12개월+)' : months < 2 ? `새끼 (약 ${Math.round(months * 4.3)}주)` : `${months.toFixed(1)}개월`;
}

function updateInfo() {
  noseUi.color = '#' + new THREE.Color(coatColors(genome).nose).getHexString();
  noseColorCtrl.updateDisplay();
  const cc = coatColors(genome);
  coatUi.ground = '#' + new THREE.Color(cc.ground).getHexString();
  coatUi.mark = '#' + new THREE.Color(cc.mark).getHexString();
  groundCtrl.updateDisplay();
  markCtrl.updateDisplay();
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
let lastScale = cat.proportions.scale;
function rebuild(preview: boolean) {
  cat.age = view.age;
  cat.rebuild(preview);
  refreshHelpers();
  // 보던 화면을 유지한다. 고양이 크기(나이·체격)가 바뀔 때만 같은 부위가 같은 크기로 보이게 비율대로 따라간다
  const s = cat.proportions.scale;
  if (view.autoFrame && Math.abs(s - lastScale) > 1e-6) {
    const k = s / lastScale;
    controls.target.multiplyScalar(k);
    camera.position.multiplyScalar(k);
  }
  lastScale = s;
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

function applyLight() {
  const l = view.light;
  sun.intensity = 0.1 + 3.2 * l;
  scene.environmentIntensity = 0.08 + 0.65 * l;
  (scene.background as THREE.Color).set('#cfd6dc').multiplyScalar(0.12 + 1.25 * l);
}
/** 밝으면 세로로 가늘게, 어두우면 동그랗게 */
const pupilForLight = (l: number) => THREE.MathUtils.lerp(0.97, 0.1, Math.pow(l, 0.75));

// ---------------- GUI ----------------
// ---------------- 아이콘 (SVG) ----------------
const ICONS: Record<string, string> = {
  body: '<ellipse cx="11" cy="11" rx="7.5" ry="4.5"/><path d="M6 14.5V20M10 15.5V20M14 15.5V20M17 14V20M18.5 9.5c2.5-.5 3-3 2-5"/>',
  face: '<path d="M4 4.5l4.2 3.3a8.3 8.3 0 0 1 7.6 0L20 4.5v8.3a8 8 0 0 1-16 0z"/><path d="M9 12.5v.4M15 12.5v.4M10.7 16.2l1.3 1 1.3-1"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/>',
  eye: '<path d="M2.5 12s3.8-6.5 9.5-6.5S21.5 12 21.5 12s-3.8 6.5-9.5 6.5S2.5 12 2.5 12z"/><ellipse cx="12" cy="12" rx="1.6" ry="4.2"/>',
  muzzle: '<circle cx="8.3" cy="13.5" r="4.6"/><circle cx="15.7" cy="13.5" r="4.6"/><path d="M10.2 7.5h3.6L12 9.8z"/><path d="M6.3 12.4v.2M8.3 14.6v.2M17.7 12.4v.2M15.7 14.6v.2"/>',
  nose: '<path d="M7 7.5c0-1 1-1.5 2-1.5h6c1 0 2 .5 2 1.5 0 2.5-3 5-5 6.5-2-1.5-5-4-5-6.5z"/><path d="M12 14v4.5"/>',
  philtrum: '<path d="M9.5 4.5h5L12 7.5z"/><path d="M12 7.5v8"/><path d="M6 14.5c1 3 4.5 3.3 6 1 1.5 2.3 5 2 6-1" opacity=".45"/>',
  mouth: '<path d="M4.5 10c1.2 4 6 4.6 7.5 1.4 1.5 3.2 6.3 2.6 7.5-1.4"/><path d="M8.3 16.2c2.2 2.6 5.2 2.6 7.4 0"/>',
  ear: '<path d="M4.5 20.5L9.5 4l10 13.5"/><path d="M9.8 9.5l5.7 9"/>',
  bone: '<path d="M8.2 15.8l7.6-7.6"/><circle cx="6" cy="15.2" r="2.2"/><circle cx="8.8" cy="18" r="2.2"/><circle cx="15.2" cy="6" r="2.2"/><circle cx="18" cy="8.8" r="2.2"/>',
  tail: '<path d="M4 20.5c0-6 2.5-9 6.5-9.5s7-2 7-5.5c0-1.5 1.3-2.2 2.5-1.5" stroke-width="3"/>',
  coat: '<path d="M4 6.5c2.5 2 5.5 2 8 0s5.5-2 8 0M4 12c2.5 2 5.5 2 8 0s5.5-2 8 0M4 17.5c2.5 2 5.5 2 8 0s5.5-2 8 0"/>',
  camera: '<path d="M3.5 8.5a2 2 0 0 1 2-2h2.3l1.4-2h5.6l1.4 2h2.3a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.8" r="3.4"/>',
  ref: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
  fur: '<path d="M5 20c0-6 1-10 3-14M10.5 20c0-7 .5-11 1.5-16M16 20c0-6-.500-10 1.5-14"/>',
  pose: '<path d="M7 20h8.5c2 0 3.5-1.5 3.5-3.5 0-3-2.5-4-4-6.5-.800-1.3-.500-3-.500-4.5l-2.5 2-2.5-2c0 3 .200 4 -1 6-1 1.7-1.5 3-1.5 8.5z"/><path d="M17.5 19.5c2.5 0 3.5-1.5 3-3.5"/>',
  save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
};
ICONS.dice = '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 9v.2M15 15v.2M15 9v.2M9 15v.2M12 12v.2"/>';
ICONS.grid = '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l16 9M20 7.5l-16 9M12 3v18"/>';
ICONS.down = '<path d="M5 9l7 7 7-7"/>';
ICONS.chevron = '<path d="M9 5l7 7-7 7"/>';
const iconEl = (name: string) => {
  const span = document.createElement('span');
  span.className = 'ico';
  span.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return span;
};
/** 묶음 제목 앞에 부위 아이콘을 붙인다 */
const withIcon = (folder: GUI, name: string) => {
  folder.$title.prepend(iconEl(name));
  return folder;
};

const gui = new GUI({ title: '고양이 생성기', width: 320, container: document.getElementById('card')! });
const actions = {
  random: () => {
    view.seed = Math.floor(Math.random() * 1e6);
    Object.assign(genome, randomGenome(view.seed));
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
    shapeChanged();
    commitHistory();
  },
  reset: () => {
    Object.assign(genome, defaultGenome());
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
    shapeChanged();
    commitHistory();
  },
  exportGLB: () => exportCatGLB(cat, `cat-${genome.seed}-age${view.age.toFixed(2)}.glb`),
};
const fGen = withIcon(gui.addFolder('기본 설정'), 'dice');
fGen.add(actions, 'random').name('랜덤 고양이');
fGen.add(actions, 'reset').name('기본 고양이로');
fGen.add(view, 'age', 0, 1, 0.01).name('나이 (새끼 → 성체)').onChange(shapeChanged);

const fBody = withIcon(gui.addFolder('체형 / 골격'), 'body');
fBody.add(genome, 'size', 0, 1, 0.01).name('크기').onChange(shapeChanged);
fBody.add(genome, 'bodyLength', 0, 1, 0.01).name('몸 길이').onChange(shapeChanged);
fBody.add(genome, 'legLength', 0, 1, 0.01).name('다리 길이').onChange(shapeChanged);
fBody.add(genome, 'shortLegs').name('짧은 다리 (먼치킨)').onChange(shapeChanged);
fBody.add(genome, 'build', 0, 1, 0.01).name('골격 (날씬 ↔ 다부짐)').onChange(shapeChanged);
fBody.add(genome, 'weight', 0, 1, 0.01).name('체중 (마름 ↔ 통통)').onChange(shapeChanged);

const fHead = withIcon(gui.addFolder('머리 / 얼굴'), 'face');
fHead.add(genome, 'headShape', 0, 1, 0.01).name('머리형 (둥근 ↔ 쐐기)').onChange(shapeChanged);
fHead.add(genome, 'muzzle', 0, 1, 0.01).name('주둥이 길이').onChange(shapeChanged);
fHead.add(genome, 'cheeks', 0, 1, 0.01).name('볼살').onChange(shapeChanged);
fHead.add(genome, 'eyeSize', 0, 1, 0.01).name('눈 크기').onChange(shapeChanged);
fHead.add(genome, 'eyeShape', 0, 1, 0.01).name('눈 모양 (둥근 ↔ 아몬드)').onChange(shapeChanged);
fHead.addColor(genome, 'eyeColorL').name('눈 색 (왼쪽)').onChange(coatChanged);
fHead.addColor(genome, 'eyeColorR').name('눈 색 (오른쪽)').onChange(coatChanged);

// ---- 얼굴 미세 조정: 유전자와 별개로 기본 얼굴 형상을 직접 맞춘다 (값은 브라우저에 저장됨) ----
const fTune = withIcon(gui.addFolder('부위별 미세 조정'), 'sliders');
const tuneChanged = () => {
  saveTune();
  shapeChanged();
};
const mm = 0.0005; // 길이 슬라이더 한 칸 (머리 단위)
const tuneActions = {
  copy: () => {
    const text = JSON.stringify(tune, null, 1); // 전체 항목
    console.log('얼굴 조정값', text);
    navigator.clipboard?.writeText(text).catch(() => {});
    info.innerHTML = `<b>조정값 전체(${Object.keys(tune).length}개)를 복사했습니다</b>`;
  },
  setBase: () => {
    setBaseToCurrent();
    recenterSliders();
    info.innerHTML = '<b>지금 값을 기준으로 잡았습니다</b><br>모든 슬라이더가 이 값을 가운데에 두고 양쪽으로 움직입니다';
  },
  clearBase: () => {
    clearBase();
    recenterSliders();
    info.innerHTML = '<b>기준값을 처음 상태로 되돌렸습니다</b> (지금 조정값은 그대로)';
  },
  reset: () => {
    resetTune();
    fTune.controllersRecursive().forEach((c) => c.updateDisplay());
    shapeChanged();
    commitHistory();
  },
};
fGen.add(tuneActions, 'copy').name('부위 조정값 전체 복사');
fGen.add(tuneActions, 'reset').name('부위 조정값을 기준값으로 되돌리기');
fGen.add(tuneActions, 'setBase').name('지금 값을 기준(슬라이더 가운데)으로 잡기');
fGen.add(tuneActions, 'clearBase').name('기준값을 처음 상태로');

const tEye = withIcon(fTune.addFolder('눈'), 'eye');
tEye.add(view, 'blink', 0, 1, 0.01).name('눈 감아 보기 (확인용)');
tEye.add(tune, 'eyeGap', 0.6, 1.5, 0.01).name('미간 거리').onChange(tuneChanged);
tEye.add(tune, 'eyeY', -0.012, 0.012, mm).name('눈 높이').onChange(tuneChanged);
tEye.add(tune, 'eyeW', 0.5, 1.8, 0.01).name('눈 가로 크기').onChange(tuneChanged);
tEye.add(tune, 'eyeH', 0.4, 1.8, 0.01).name('눈 세로 크기').onChange(tuneChanged);
tEye.add(tune, 'eyeTilt', -0.4, 0.4, 0.01).name('눈꼬리 기울기').onChange(tuneChanged);
tEye.add(tune, 'eyeInner', 0, 2, 0.01).name('안쪽 눈구석 길이 · 뾰족함').onChange(tuneChanged);
tEye.add(tune, 'eyeOuter', 0, 2, 0.01).name('바깥 눈구석 길이 · 뾰족함').onChange(tuneChanged);
tEye.add(tune, 'canthus', -0.5, 1.5, 0.01).name('안쪽 눈구석 처짐 (코 쪽)').onChange(tuneChanged);
tEye.add(tune, 'lidUp', 0.4, 1.6, 0.01).name('윗꺼풀 높이').onChange(tuneChanged);
tEye.add(tune, 'lidPeak', -0.5, 0.5, 0.01).name('윗꺼풀 꼭짓점 (+ 코 쪽)').onChange(tuneChanged);
tEye.add(tune, 'lidLow', 0.4, 1.6, 0.01).name('아랫꺼풀 깊이').onChange(tuneChanged);
tEye.add(tune, 'orbit', 0, 2, 0.01).name('안와 깊이').onChange(tuneChanged);
tEye.add(tune, 'orbitSize', 0.6, 1.6, 0.01).name('안와 넓이').onChange(tuneChanged);
tEye.add(tune, 'tearTrough', 0, 1.5, 0.01).name('눈물고랑 (눈 → 코 옆)').onChange(tuneChanged);
tEye.add(tune, 'irisSize', 0.55, 1.2, 0.01).name('눈동자(홍채) 크기').onChange(tuneChanged);
tEye.add(tune, 'gaze', -0.2, 0.2, 0.005).name('시선 모음 (+ 안쪽)').onChange(tuneChanged);
tEye.add(tune, 'eyeDepth', -0.004, 0.004, 0.0002).name('눈알 앞뒤').onChange(tuneChanged);
tEye.add(tune, 'brow', 0.2, 1.8, 0.01).name('눈썹뼈').onChange(tuneChanged);
tEye.add(tune, 'ringSize', 0.4, 2.5, 0.01).name('눈 주위 밝은 털: 넓이').onChange(tuneChanged);
tEye.add(tune, 'ringSoft', 0.1, 3, 0.01).name('눈 주위 밝은 털: 퍼짐').onChange(tuneChanged);
tEye.add(tune, 'ringAmt', 0, 1.25, 0.01).name('눈 주위 밝은 털: 밝기').onChange(tuneChanged);
tEye.add(tune, 'tearDark', 0, 1.5, 0.01).name('눈물 자국 (눈 → 콧대 옆): 진하기').onChange(tuneChanged);
tEye.add(tune, 'tearLineW', 0.3, 3, 0.01).name('눈물 자국: 굵기').onChange(tuneChanged);
tEye.add(tune, 'tearLen', 0.2, 1.6, 0.01).name('눈물 자국: 길이').onChange(tuneChanged);
tEye.add(tune, 'linerW', 0.2, 3, 0.01).name('눈 테두리: 두께').onChange(tuneChanged);
tEye.add(tune, 'linerDark', 0, 1, 0.01).name('눈 테두리: 진하기').onChange(tuneChanged);
const tHead = withIcon(fTune.addFolder('얼굴형 (두상)'), 'face');
tHead.add(tune, 'headW', 0.8, 1.3, 0.01).name('머리 폭').onChange(tuneChanged);
tHead.add(tune, 'headH', 0.8, 1.3, 0.01).name('머리 높이').onChange(tuneChanged);
tHead.add(tune, 'headL', 0.8, 1.3, 0.01).name('머리 앞뒤 길이').onChange(tuneChanged);
tHead.add(tune, 'forehead', -1, 1, 0.01).name('이마 볼록함').onChange(tuneChanged);
tHead.add(tune, 'cheekW', 0.5, 1.8, 0.01).name('볼 폭').onChange(tuneChanged);
tHead.add(tune, 'jawW', 0.6, 1.6, 0.01).name('턱살 (아래턱 크기)').onChange(tuneChanged);
const tMuz = withIcon(fTune.addFolder('주둥이'), 'muzzle');
tMuz.add(tune, 'muzzleY', -0.012, 0.012, mm).name('주둥이 높이').onChange(tuneChanged);
tMuz.add(tune, 'muzzleZ', -0.012, 0.012, mm).name('주둥이 앞뒤').onChange(tuneChanged);
tMuz.add(tune, 'muzzleW', 0.6, 1.6, 0.01).name('주둥이 폭').onChange(tuneChanged);
tMuz.add(tune, 'chin', 0.5, 1.6, 0.01).name('턱 크기').onChange(tuneChanged);
const tNose = withIcon(fTune.addFolder('코'), 'nose');
tNose.add(tune, 'bridgeW', 0.4, 1.8, 0.01).name('콧대 굵기 (눈 사이)').onChange(tuneChanged);
tNose.add(tune, 'bridgeTip', 0.4, 1.8, 0.01).name('콧대 굵기 (코끝)').onChange(tuneChanged);
tNose.add(tune, 'bridgeH', -0.006, 0.006, 0.0002).name('콧대 높이').onChange(tuneChanged);
// 코 색: 고르면 그 색으로 고정되고, "자동"을 누르면 다시 털색 유전자를 따른다
const noseUi = {
  color: '#000000',
  auto: () => {
    genome.noseColor = '';
    coatChanged();
    commitHistory();
  },
};
const noseColorCtrl = tNose.addColor(noseUi, 'color').name('코 색').onChange((v: string) => {
  genome.noseColor = v;
  cat.updateCoat();
});
tNose.add(noseUi, 'auto').name('코 색 자동 (털색 따라)');
tNose.add(tune, 'noseSize', 0.5, 2, 0.01).name('코 크기').onChange(tuneChanged);
tNose.add(tune, 'noseW', 0.5, 1.8, 0.01).name('코 폭').onChange(tuneChanged);
tNose.add(tune, 'noseY', -0.008, 0.008, 0.0002).name('코 높이 (코만)').onChange(tuneChanged);
tNose.add(tune, 'noseZ', -0.008, 0.008, 0.0002).name('코 앞뒤 (코만)').onChange(tuneChanged);
tNose.add(tune, 'noseRound', 0, 1, 0.01).name('코 모양 (역삼각 ↔ 둥글게)').onChange(tuneChanged);
tNose.add(tune, 'noseBulge', 0.4, 2.5, 0.01).name('코 볼록함 (밑바탕)').onChange(tuneChanged);
tNose.add(tune, 'noseThick', 0, 2.5, 0.01).name('코 가죽 두께').onChange(tuneChanged);
tNose.add(tune, 'nostril', 0, 2, 0.01).name('콧구멍 크기').onChange(tuneChanged);
tNose.add(tune, 'noseLen', 0.5, 2.5, 0.01).name('코 길이 (아래로)').onChange(tuneChanged);
tNose.add(tune, 'noseT', 0, 1, 0.01).name('T자 정도 (꽉 참 ↔ T자)').onChange(tuneChanged);
tNose.add(tune, 'noseCurl', 0, 1.5, 0.01).name('윗부분 말림').onChange(tuneChanged);
tNose.add(tune, 'noseBar', 0.3, 2, 0.01).name('윗막대 두께').onChange(tuneChanged);
tNose.add(tune, 'noseStem', 0.3, 2.5, 0.01).name('가운데 기둥 폭').onChange(tuneChanged);
const tMouth = withIcon(fTune.addFolder('인중'), 'philtrum');
tMouth.add(tune, 'philLen', 0.3, 2.2, 0.01).name('인중 길이').onChange(tuneChanged);
tMouth.add(tune, 'philW', 0.3, 3, 0.01).name('인중 굵기').onChange(tuneChanged);
tMouth.add(tune, 'philFlare', 0, 1, 0.01).name('인중 모양 (일자 ↔ 벌어짐)').onChange(tuneChanged);
tMouth.add(tune, 'mouthDark', 0, 1.6, 0.01).name('인중 진하기').onChange(tuneChanged);
const tLip = withIcon(fTune.addFolder('입 (윗입술 / 아랫입)'), 'mouth');
tLip.add(view, 'jawOpen', 0, 1, 0.01).name('입 벌려 보기 (확인용)');
tLip.add(view, 'tongueOut', 0, 1, 0.01).name('혀 내밀어 보기 (확인용)');
tLip.add(tune, 'lipFull', 0.5, 1.8, 0.01).name('윗입술 볼록함').onChange(tuneChanged);
tLip.add(tune, 'lipCleft', 0, 3, 0.01).name('윗입술 가운데 갈라짐').onChange(tuneChanged);
tLip.add(tune, 'lipDrop', -0.004, 0.006, 0.0002).name('윗입술 처짐').onChange(tuneChanged);
tLip.add(tune, 'lowLipW', 0.4, 2, 0.01).name('아랫입 폭').onChange(tuneChanged);
tLip.add(tune, 'lowLipH', 0.4, 2, 0.01).name('아랫입 두께').onChange(tuneChanged);
tLip.add(tune, 'lowLipD', 0.4, 2, 0.01).name('아랫입 앞뒤 깊이').onChange(tuneChanged);
tLip.add(tune, 'lowLipY', -0.006, 0.006, 0.0002).name('아랫입 높이').onChange(tuneChanged);
tLip.add(tune, 'lowLipZ', -0.008, 0.008, 0.0002).name('아랫입 앞뒤 위치').onChange(tuneChanged);
tLip.add(tune, 'lowLipBump', 0, 2.5, 0.01).name('아랫입 가운데 볼록함').onChange(tuneChanged);
const tEar = withIcon(fTune.addFolder('귀'), 'ear');
tEar.add(tune, 'earH', 0.6, 1.6, 0.01).name('귀 높이').onChange(tuneChanged);
tEar.add(tune, 'earW', 0.4, 2, 0.01).name('귀 가로폭').onChange(tuneChanged);
tEar.add(tune, 'earTipW', 0.5, 2, 0.01).name('귀 끝 폭 (뾰족 ↔ 뭉툭)').onChange(tuneChanged);
tEar.add(tune, 'earTilt', -0.4, 0.5, 0.01).name('귀 벌어짐').onChange(tuneChanged);
tEar.add(tune, 'earFurBack', 0, 2, 0.01).name('귀 뒷면 털').onChange(tuneChanged);
tEar.add(tune, 'earFurIn', 0, 2.5, 0.01).name('귀 안쪽 긴 털').onChange(tuneChanged);
tEar.add(tune, 'earX', -0.012, 0.012, mm).name('귀 위치 좌우').onChange(tuneChanged);
tEar.add(tune, 'earY', -0.012, 0.012, mm).name('귀 위치 높이').onChange(tuneChanged);
tEar.add(tune, 'earZ', -0.016, 0.016, mm).name('귀 위치 앞뒤').onChange(tuneChanged);
tEar.add(tune, 'earYaw', -0.8, 0.8, 0.01).name('귀 방향 (옆 ↔ 앞)').onChange(tuneChanged);

// 골격: 머리통 · 목(경추) · 척추의 위치와 길이
const tBone = withIcon(fTune.addFolder('골격 (머리통 / 목 / 척추)'), 'bone');
tBone.add(tune, 'headSize', 0.7, 1.4, 0.01).name('머리통 크기').onChange(tuneChanged);
tBone.add(tune, 'headY', -0.04, 0.04, 0.001).name('머리통 위아래').onChange(tuneChanged);
tBone.add(tune, 'headZ', -0.04, 0.04, 0.001).name('머리통 앞뒤').onChange(tuneChanged);
tBone.add(tune, 'neckLen', 0.4, 2, 0.01).name('목(경추) 길이').onChange(tuneChanged);
tBone.add(tune, 'neckTilt', -0.5, 1.2, 0.01).name('목 각도 (+ 앞으로)').onChange(tuneChanged);
tBone.add(tune, 'neckW', 0.6, 1.5, 0.01).name('목 굵기').onChange(tuneChanged);
tBone.add(tune, 'neckBaseY', -0.04, 0.04, 0.001).name('목 밑동 위아래').onChange(tuneChanged);
tBone.add(tune, 'neckBaseZ', -0.04, 0.04, 0.001).name('목 밑동 앞뒤').onChange(tuneChanged);
tBone.add(tune, 'spineLen', 0.7, 1.4, 0.01).name('척추 길이').onChange(tuneChanged);
tBone.add(tune, 'spineArch', -0.03, 0.04, 0.001).name('등 굽음').onChange(tuneChanged);
tBone.add(tune, 'chestY', -0.03, 0.03, 0.001).name('가슴 쪽 척추 높이').onChange(tuneChanged);
tBone.add(tune, 'hipY', -0.03, 0.03, 0.001).name('골반 쪽 척추 높이').onChange(tuneChanged);

const fEar = withIcon(gui.addFolder('귀 / 꼬리'), 'tail');
fEar.add(genome, 'earSize', 0, 1, 0.01).name('귀 크기').onChange(shapeChanged);
fEar.add(genome, 'earSet', 0, 1, 0.01).name('귀 간격').onChange(shapeChanged);
fEar.add(genome, 'earType', { 일반: 'straight', '접힌 귀 (폴드)': 'fold', '말린 귀 (컬)': 'curl' }).name('귀 형태').onChange(shapeChanged);
fEar.add(genome, 'tailLength', 0, 1, 0.01).name('꼬리 길이 (밥테일 ↔ 긴)').onChange(shapeChanged);
fEar.add(genome, 'tailThickness', 0, 1, 0.01).name('꼬리 굵기').onChange(shapeChanged);

const fCoat = withIcon(gui.addFolder('털 / 무늬'), 'coat');
// 자주 쓰는 털색 조합을 한 번에 고른다. 고른 뒤 아래 항목으로 더 다듬을 수 있다
type CoatLook = Partial<Pick<Genome, 'eumelanin' | 'dilute' | 'orange' | 'agouti' | 'tabby' | 'silver' | 'white' | 'colorpoint'>>;
const solid: CoatLook = { eumelanin: 'black', dilute: false, orange: 'none', agouti: false, silver: false, white: 0, colorpoint: false };
const COAT_LOOKS: Record<string, CoatLook> = {
  '검정 (올블랙)': solid,
  '턱시도 (검정 + 흰 가슴·발)': { ...solid, white: 0.42 },
  '젖소 (흰 바탕 + 검정 얼룩)': { ...solid, white: 0.7 },
  '회색 (블루)': { ...solid, dilute: true },
  '고등어 태비': { ...solid, agouti: true, tabby: 'mackerel' },
  '고등어 + 흰 양말': { ...solid, agouti: true, tabby: 'mackerel', white: 0.4 },
  '실버 태비': { ...solid, agouti: true, tabby: 'classic', silver: true },
  '치즈 (오렌지 태비)': { ...solid, orange: 'orange', agouti: true, tabby: 'mackerel' },
  '치즈 + 흰색': { ...solid, orange: 'orange', agouti: true, tabby: 'mackerel', white: 0.45 },
  '삼색 (캘리코)': { ...solid, orange: 'tortie', white: 0.55 },
  '카오스 (토티)': { ...solid, orange: 'tortie' },
  '샴 (포인트)': { ...solid, colorpoint: true },
  '올 화이트': { ...solid, white: 1 },
};
const coatUi = {
  look: '',
  ground: '#000000',
  mark: '#000000',
  auto: () => {
    genome.groundColor = '';
    genome.markColor = '';
    coatChanged();
    commitHistory();
  },
};
fCoat.add(coatUi, 'look', ['', ...Object.keys(COAT_LOOKS)]).name('빠른 선택').onChange((name: string) => {
  const look = COAT_LOOKS[name];
  if (!look) return;
  Object.assign(genome, look, { groundColor: '', markColor: '', markStrength: 0.5 });
  fCoat.controllersRecursive().forEach((c) => c.updateDisplay());
  coatChanged();
});
// 색 직접 고르기: 고르면 그 색으로 고정되고, "자동"을 누르면 다시 유전자를 따른다
const groundCtrl = fCoat.addColor(coatUi, 'ground').name('바탕색 (직접)').onChange((v: string) => {
  genome.groundColor = v;
  cat.updateCoat();
});
const markCtrl = fCoat.addColor(coatUi, 'mark').name('무늬색 · 단색 몸 색 (직접)').onChange((v: string) => {
  genome.markColor = v;
  cat.updateCoat();
});
fCoat.add(coatUi, 'auto').name('털색 자동 (유전자 따라)');
fCoat.add(genome, 'markStrength', 0, 1, 0.01).name('무늬 진하기').onChange(coatChanged);
fCoat.add(genome, 'furLength', 0, 1, 0.01).name('털 길이 (단모 ↔ 장모)').onChange(shapeChanged);
fCoat.add(genome, 'furRuff', 0, 1, 0.01).name('장모: 목 갈기 · 가슴 털').onChange(coatChanged);
fCoat.add(genome, 'furTail', 0, 1, 0.01).name('장모: 꼬리 술').onChange(coatChanged);
fCoat.add(genome, 'furBelly', 0, 1, 0.01).name('장모: 배 · 뒷다리 털').onChange(coatChanged);
fCoat.add(genome, 'eumelanin', { 블랙: 'black', 초콜릿: 'chocolate', 시나몬: 'cinnamon' }).name('기본 색소').onChange(coatChanged);
fCoat.add(genome, 'dilute').name('희석 (블루/크림)').onChange(coatChanged);
fCoat.add(genome, 'orange', { 없음: 'none', '오렌지(치즈)': 'orange', '카오스/삼색': 'tortie' }).name('오렌지 유전자').onChange(coatChanged);
fCoat.add(genome, 'agouti').name('태비 무늬 발현').onChange(coatChanged);
fCoat.add(genome, 'tabby', { 고등어: 'mackerel', 클래식: 'classic', 스팟: 'spotted', 틱: 'ticked' }).name('태비 종류').onChange(coatChanged);
fCoat.add(genome, 'silver').name('실버').onChange(coatChanged);
fCoat.add(genome, 'white', 0, 1, 0.01).name('흰색 얼룩 (전체 양)').onChange(coatChanged);
fCoat.add(genome, 'whiteMuzzle', 0, 1, 0.01).name('흰색 퍼짐: 주둥이 · 턱').onChange(coatChanged);
fCoat.add(genome, 'whiteBlaze', 0, 1, 0.01).name('흰색 퍼짐: 콧등 → 이마').onChange(coatChanged);
fCoat.add(genome, 'whiteThroat', 0, 1, 0.01).name('흰색 퍼짐: 목 앞 (턱 ↔ 가슴 잇기)').onChange(coatChanged);
fCoat.add(genome, 'whiteChest', 0, 1, 0.01).name('흰색 퍼짐: 가슴').onChange(coatChanged);
fCoat.add(genome, 'whiteLegs', 0, 1, 0.01).name('흰색 퍼짐: 발 · 다리 · 배').onChange(coatChanged);
fCoat.add(genome, 'whiteNoise', 0, 1, 0.01).name('흰색 경계 (매끈 ↔ 얼룩덜룩)').onChange(coatChanged);
fCoat.add(genome, 'colorpoint').name('컬러포인트 (샴)').onChange(coatChanged);
fCoat.add(genome, 'patternSeed', 0, 99999, 1).name('무늬 시드').onChange(coatChanged);


// ---------------- 참고 모델 오버레이 ----------------
// 실제 고양이 3D 모델(GLB)을 반투명하게 겹쳐 놓고 비율을 맞추는 용도
let refModel: THREE.Object3D | null = null;
const refBase = { scale: 1, offset: new THREE.Vector3() };
function updateRef() {
  if (!refModel) return;
  const k = refBase.scale * view.refScale;
  refModel.scale.setScalar(k);
  refModel.rotation.y = view.refYaw;
  refModel.position.set(view.refX, view.refY, view.refZ).addScaledVector(refBase.offset, k);
  refModel.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (m) m.opacity = view.refOpacity;
  });
  cat.group.visible = !view.hideCat;
}
function setRefModel(obj: THREE.Object3D) {
  if (refModel) scene.remove(refModel);
  const flat = new THREE.MeshStandardMaterial({ color: '#3b82f6', transparent: true, opacity: view.refOpacity, roughness: 0.9, depthWrite: false, depthTest: false }); // 깊이 검사 없이 위에 덧그려 두 윤곽이 다 보이게 한다
  obj.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = flat;
  });
  // 고양이 키에 맞추고 발을 바닥에, 좌우 중앙에 놓는다
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const catBox = new THREE.Box3().setFromObject(cat.group);
  refBase.scale = (catBox.max.y - catBox.min.y) / (size.y || 1);
  refBase.offset.set(-center.x, -box.min.y, -center.z);
  const wrap = new THREE.Group();
  wrap.add(obj);
  refModel = wrap;
  scene.add(wrap);
  updateRef();
}
const fileInput = document.createElement('input');
fileInput.type = 'file';
fileInput.accept = '.glb,.gltf';
fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  try {
    const gltf = await new GLTFLoader().loadAsync(url);
    setRefModel(gltf.scene);
  } catch (e) {
    console.error('참고 모델을 불러오지 못했습니다', e);
  } finally {
    URL.revokeObjectURL(url);
    fileInput.value = '';
  }
});
const refActions = {
  load: () => fileInput.click(),
  clear: () => {
    if (refModel) scene.remove(refModel);
    refModel = null;
    view.hideCat = false;
    cat.group.visible = true;
  },
};
const fRef = withIcon(gui.addFolder('참고 모델 (GLB 겹쳐 보기)'), 'ref');
fRef.add(refActions, 'load').name('GLB 파일 불러오기');
fRef.add(view, 'refOpacity', 0.05, 1, 0.01).name('불투명도').onChange(updateRef);
fRef.add(view, 'refScale', 0.3, 3, 0.01).name('크기').onChange(updateRef);
fRef.add(view, 'refYaw', -Math.PI, Math.PI, 0.01).name('회전').onChange(updateRef);
fRef.add(view, 'refX', -0.3, 0.3, 0.001).name('좌우').onChange(updateRef);
fRef.add(view, 'refY', -0.3, 0.3, 0.001).name('높이').onChange(updateRef);
fRef.add(view, 'refZ', -0.5, 0.5, 0.001).name('앞뒤').onChange(updateRef);
fRef.add(view, 'hideCat').name('생성 고양이 숨기기').listen().onChange(updateRef);
fRef.add(refActions, 'clear').name('참고 모델 제거');
// ---------------- 슬라이더 범위: 기준값을 가운데에 둔다 ----------------
// 범위의 폭은 그대로 두고 가운데만 기준값으로 옮긴다. 그래서 기준을 다시 잡으면 끝에 붙어 있던 슬라이더도 양쪽으로 움직일 수 있다
type NumCtrl = { object: object; property: string; _min?: number; _max?: number; min(v: number): unknown; max(v: number): unknown; updateDisplay(): unknown };
const tuneSliders = (gui.controllersRecursive() as unknown as NumCtrl[])
  .filter((c) => c.object === tune && typeof c._min === 'number' && typeof c._max === 'number')
  .map((c) => ({ c, min: c._min!, max: c._max! }));
function recenterSliders() {
  for (const { c, min, max } of tuneSliders) {
    const half = (max - min) / 2;
    const base = tuneBase[c.property as keyof typeof tuneBase];
    // 원래 0 아래로 내려가지 않던 값(배율 등)은 계속 0 이상으로 둔다
    const lo = min >= 0 ? Math.max(0, base - half) : base - half;
    c.min(lo);
    c.max(Math.max(base + half, lo + half));
    c.updateDisplay();
  }
}
recenterSliders();

// ---------------- 화면 구성: 고양이가 화면 가득, 조작부는 그 위에 떠 있다 ----------------
// 왼쪽 = 부위 버튼, 그 옆 = 고른 부위의 조정 카드(lil-gui), 오른쪽 위 = 털·케이스·저장, 아래 = 자세 막대(접었다 편다)
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text: string, parent: HTMLElement) => {
  const e = document.createElement(tag);
  e.textContent = text;
  parent.appendChild(e);
  return e;
};
const iconBtn = (icon: string, text: string, parent: HTMLElement) => {
  const btn = el('button', '', parent);
  btn.append(iconEl(icon), el('span', text, btn));
  return btn;
};
const store = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    // 저장 불가면 무시
  }
};

// 부위 버튼: 한 번에 한 부위의 조정 항목만 카드에 보여 준다. 같은 버튼을 다시 누르면 카드가 닫힌다
const chipsEl = document.getElementById('chips')!;
const cardEl = document.getElementById('card')!;
const PARTS: [string, GUI, string, string][] = [
  ['gen', fGen, 'dice', '기본'], ['body', fBody, 'body', '체형'], ['head', fHead, 'face', '머리 · 얼굴'],
  ['eye', tEye, 'eye', '눈'], ['shape', tHead, 'face', '얼굴형'], ['muzzle', tMuz, 'muzzle', '주둥이'], ['nose', tNose, 'nose', '코'],
  ['philtrum', tMouth, 'philtrum', '인중'], ['mouth', tLip, 'mouth', '입'], ['ear', tEar, 'ear', '귀'], ['bone', tBone, 'bone', '골격'],
  ['tail', fEar, 'tail', '귀 · 꼬리'], ['coat', fCoat, 'coat', '털 · 무늬'], ['ref', fRef, 'ref', '참고 모델'],
];
fTune.domElement.classList.add('bare'); // 부위 묶음을 감싸는 껍데기일 뿐이라 제목을 숨긴다
let partOpen: string | null = null;
const chipBtns = PARTS.map(([key, , icon, label]) => {
  const btn = iconBtn(icon, label, chipsEl);
  btn.onclick = () => selectPart(partOpen === key ? null : key);
  if (key === 'ref') btn.style.display = 'none'; // 참고 모델은 오른쪽 보기 메뉴에서 연다
  return btn;
});
function selectPart(key: string | null) {
  partOpen = PARTS.some((p) => p[0] === key) ? key : null;
  for (const [k, folder] of PARTS) folder.domElement.style.display = k === partOpen ? '' : 'none';
  const inTune = PARTS.some(([k, folder]) => k === partOpen && folder.parent === fTune);
  fTune.domElement.style.display = inTune ? '' : 'none';
  cardEl.classList.toggle('open', partOpen !== null);
  chipBtns.forEach((btn, i) => btn.classList.toggle('on', PARTS[i][0] === partOpen));
  store('gato-part', partOpen ?? '');
  syncSide();
  applyViewShift();
}
/** 카드가 열려 있으면 고양이가 카드에 가리지 않게 화면 중심을 오른쪽으로 민다 */
function applyViewShift() {
  const w = window.innerWidth, h = window.innerHeight;
  const shift = partOpen !== null && document.body.className !== 'noui' ? Math.min(250, w * 0.2) : 0;
  if (shift) camera.setViewOffset(w, h, -shift, 0, w, h);
  else camera.clearViewOffset();
}

// 케이스에 담는 상태: 고양이를 다시 만드는 데 필요한 전부 (유전자, 나이, 자세, 보기 설정). 부위 조정값은 tune 쪽에서 같이 저장된다
const VIEW_KEYS = ['age', 'seed', 'animation', 'speed', 'pupil', 'autoPupil', 'fur', 'light', 'floor', 'gaze'] as const;
function caseState(): Record<string, unknown> {
  const v: Record<string, unknown> = {};
  for (const k of VIEW_KEYS) v[k] = view[k];
  return { genome: { ...genome }, view: v };
}
function restoreCase(state: Record<string, unknown>) {
  // 예전 케이스(조정값만 있음)는 유전자·나이를 건드리지 않는다
  const g = state.genome as Record<string, unknown> | undefined;
  if (g) {
    const base = defaultGenome() as unknown as Record<string, unknown>;
    for (const k of Object.keys(base)) if (typeof g[k] === typeof base[k]) base[k] = g[k]; // 나중에 추가된 유전자는 기본값
    Object.assign(genome, base);
  }
  const v = state.view as Record<string, unknown> | undefined;
  if (v) for (const k of VIEW_KEYS) if (typeof v[k] === typeof view[k]) (view as Record<string, unknown>)[k] = v[k];
  gui.controllersRecursive().forEach((c) => c.updateDisplay());
  applyLight();
  applyFloor();
  cat.setPupil(view.pupil);
  syncFur();
  syncPose();
  shapeChanged();
  commitHistory();
}

// 오른쪽 위: 털 켜기/끄기, 케이스(이름 붙여 이 PC 브라우저에 보관), 저장
const topEl = document.getElementById('top')!;
// ---------------- 오른쪽 보기 메뉴: 보는 방법에 관한 것(켜고 끄기, 시점, 조명, 내보내기)을 한곳에 모은다 ----------------
const sideEl = document.getElementById('side')!;
const sideToggle = iconBtn('camera', '보기', sideEl);
sideToggle.classList.add('toggle');
sideToggle.append(iconEl('down'));
const sideBody = el('div', '', sideEl);
sideBody.className = 'body';
const sideGroup = (title: string, cls: string) => {
  el('h4', title, sideBody);
  const g = el('div', '', sideBody);
  g.className = cls;
  return g;
};
// 켜고 끄기
const togglesEl = sideGroup('표시', 'grid');
type ViewFlag = 'fur' | 'skeleton' | 'wireframe' | 'autoPupil' | 'autoFrame';
const TOGGLES: [ViewFlag, string, string, () => void][] = [
  ['fur', 'fur', '털 · 수염', refreshHelpers], ['skeleton', 'bone', '골격', refreshHelpers], ['wireframe', 'grid', '와이어', refreshHelpers],
  ['autoPupil', 'eye', '동공 자동', () => {}], ['autoFrame', 'camera', '크기 따라가기', () => {}],
];
const toggleBtns = TOGGLES.map(([key, icon, label, apply]) => {
  const btn = iconBtn(icon, label, togglesEl);
  btn.onclick = () => {
    view[key] = !view[key];
    syncSide();
    apply();
  };
  return btn;
});
// 시점: 거리와 보는 곳은 그대로 두고 방향만 바꾼다
const viewsEl = sideGroup('시점', 'row');
const VIEWS: [string, [number, number, number]][] = [['앞', [0, 0.06, 1]], ['옆', [-1, 0.06, 0]], ['뒤', [0, 0.06, -1]], ['위', [0, 1, 0.02]], ['비스듬히', [0.62, 0.3, 0.72]]];
for (const [label, dir] of VIEWS) {
  el('button', label, viewsEl).onclick = () => {
    const d = camera.position.distanceTo(controls.target);
    camera.position.copy(controls.target).addScaledVector(new THREE.Vector3(...dir).normalize(), d);
  };
}
el('button', '전체 보기', viewsEl).onclick = () => {
  const keep = view.autoFrame;
  view.autoFrame = true;
  frameCamera();
  view.autoFrame = keep;
};
// 바닥 무늬
const floorEl = sideGroup('바닥', 'row');
const floorBtns = FLOORS.map(([kind, label]) => {
  const btn = el('button', label, floorEl);
  btn.onclick = () => {
    view.floor = kind;
    store('gato-floor', kind);
    applyFloor();
    syncSide();
  };
  return btn;
});
// 슬라이더
const slidersEl = sideGroup('조명 · 움직임', 'sliders');
const sideSlider = (label: string, key: 'light' | 'speed' | 'pupil', min: number, max: number, onInput: (v: number) => void) => {
  const row = el('label', label, slidersEl);
  const input = el('input', '', row);
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = '0.01';
  input.oninput = () => {
    view[key] = Number(input.value);
    onInput(view[key]);
  };
  return input;
};
const lightIn = sideSlider('조명 밝기', 'light', 0, 1, applyLight);
const speedIn = sideSlider('움직임 속도', 'speed', 0.2, 2.5, () => {});
const pupilIn = sideSlider('동공 크기', 'pupil', 0, 1, (v) => {
  view.autoPupil = false; // 직접 만지면 수동으로 전환
  cat.setPupil(v);
  syncSide();
});
// 내보내기 · 참고
const outEl = sideGroup('내보내기 · 참고', 'grid');
iconBtn('camera', '화면 캡처', outEl).onclick = () => {
  renderer.render(scene, camera);
  renderer.domElement.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cat-${Date.now()}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
};
iconBtn('save', 'GLB 내보내기', outEl).onclick = actions.exportGLB;
const refBtn = iconBtn('ref', '참고 모델', outEl);
refBtn.onclick = () => selectPart(partOpen === 'ref' ? null : 'ref');
function syncSide() {
  toggleBtns.forEach((btn, i) => btn.classList.toggle('on', view[TOGGLES[i][0]]));
  floorBtns.forEach((btn, i) => btn.classList.toggle('on', FLOORS[i][0] === view.floor));
  lightIn.value = String(view.light);
  speedIn.value = String(view.speed);
  if (document.activeElement !== pupilIn) pupilIn.value = String(view.pupil);
  refBtn.classList.toggle('on', partOpen === 'ref');
}
const syncFur = syncSide;
const setSide = (open: boolean) => {
  sideEl.classList.toggle('closed', !open);
  sideToggle.setAttribute('aria-expanded', String(open));
  store('gato-side-open', open ? '1' : '0');
};
sideToggle.onclick = () => setSide(sideEl.classList.contains('closed'));
const caseBtn = iconBtn('down', '케이스 1', topEl);
caseBtn.classList.add('rev');
const saveBtn = iconBtn('save', '저장', topEl);
saveBtn.classList.add('primary');
const popEl = document.getElementById('casePop')!;
el('label', '저장할 이름', popEl).htmlFor = 'caseName';
const caseName = el('input', '', popEl);
caseName.id = 'caseName';
caseName.value = '케이스 1';
el('label', '저장된 케이스', popEl).htmlFor = 'caseSelect';
const caseSelect = el('select', '', popEl);
caseSelect.id = 'caseSelect';
const popRow = el('div', '', popEl);
const loadBtn = el('button', '불러오기', popRow);
const delBtn = el('button', '삭제', popRow);
const syncCaseLabel = () => (caseBtn.lastElementChild!.textContent = caseName.value.trim() || '케이스');
caseName.oninput = syncCaseLabel;
caseBtn.onclick = () => popEl.classList.toggle('open');
const refreshCases = (pick?: string) => {
  const names = Object.keys(loadPresets());
  const keep = pick ?? caseSelect.value;
  caseSelect.replaceChildren();
  for (const n of names) el('option', n, caseSelect).value = n;
  if (!names.length) el('option', '(저장된 케이스 없음)', caseSelect).value = '';
  if (names.includes(keep)) caseSelect.value = keep;
};
refreshCases();
saveBtn.onclick = () => {
  const name = caseName.value.trim();
  if (!name) {
    popEl.classList.add('open');
    info.innerHTML = '<b>저장할 이름을 입력하세요</b>';
    return;
  }
  const existed = name in loadPresets();
  savePreset(name, caseState());
  refreshCases(name);
  info.innerHTML = `<b>케이스 "${name}" ${existed ? '덮어썼습니다' : '저장했습니다'}</b>`;
};
loadBtn.onclick = () => {
  const name = caseSelect.value;
  const state = name ? applyPreset(name) : null;
  if (!state) return;
  caseName.value = name;
  syncCaseLabel();
  restoreCase(state);
  popEl.classList.remove('open');
  info.innerHTML = `<b>케이스 "${name}" 불러왔습니다</b>`;
};
// 파일로 내보내기 / 가져오기: 다른 PC·브라우저로 옮기거나 따로 보관할 때
const fileRow = el('div', '', popEl);
const exportBtn = el('button', '파일로 저장', fileRow);
const importBtn = el('button', '파일 열기', fileRow);
exportBtn.onclick = () => {
  const name = caseName.value.trim() || '고양이';
  const url = URL.createObjectURL(new Blob([JSON.stringify(makePreset(caseState()), null, 1)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.gato.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const caseFile = document.createElement('input');
caseFile.type = 'file';
caseFile.accept = '.json,application/json';
caseFile.addEventListener('change', async () => {
  const file = caseFile.files?.[0];
  caseFile.value = '';
  if (!file) return;
  try {
    const state = applyPresetData(JSON.parse(await file.text()));
    if (!state) throw new Error('형식이 다릅니다');
    caseName.value = file.name.replace(/(\.gato)?\.json$/i, '');
    syncCaseLabel();
    restoreCase(state);
    popEl.classList.remove('open');
    info.innerHTML = `<b>파일 "${file.name}" 불러왔습니다</b>`;
  } catch (e) {
    info.innerHTML = `<b>파일을 읽지 못했습니다</b><br>${String(e)}`;
  }
});
importBtn.onclick = () => caseFile.click();
delBtn.onclick = () => {
  const name = caseSelect.value;
  if (!name) return;
  deletePreset(name);
  refreshCases();
  info.innerHTML = `<b>케이스 "${name}" 삭제했습니다</b>`;
};
// 이름을 치는 동안 Ctrl+Z 등 단축키가 고양이 쪽으로 가지 않게 한다
popEl.addEventListener('keydown', (e) => e.stopPropagation());

// 아래 자세 막대: 왼쪽 손잡이를 누르면 자세 버튼들이 옆으로 접혔다 펴진다
const posesEl = document.getElementById('poses')!;
const POSES: [AnimMode, string][] = [
  // 윗줄
  ['rest', '기본'], ['idle', '대기'], ['walk', '걷기'], ['run', '달리기'], ['sit', '앉기'], ['look', '쳐다보기'], ['loaf', '식빵'], ['stand', '두 발 서기'], ['crouch', '사냥 자세'],
  // 아랫줄 (끝 칸은 "카메라 보기" 버튼)
  ['groom', '그루밍'], ['yawn', '하품'], ['meow', '야옹'], ['stretch', '기지개'], ['arch', '등 세우기'], ['belly', '발라당'], ['side', '옆으로 눕기'], ['sleep', '잠자기'],
];
const poseToggle = iconBtn('pose', '', posesEl);
poseToggle.classList.add('toggle');
poseToggle.append(iconEl('chevron'));
const poseList = el('div', '', posesEl);
poseList.className = 'list';
const poseBtns = POSES.map(([mode, label]) => {
  const btn = el('button', label, poseList);
  btn.onclick = () => {
    view.animation = mode;
    syncPose();
  };
  return btn;
});
// 카메라 보기: 자세와 따로 켜고 끈다. 켜면 어느 자세에서든 고개와 눈이 카메라를 따라온다
const gazeBtn = iconBtn('eye', '카메라 보기', poseList);
gazeBtn.classList.add('gaze');
gazeBtn.title = '고양이가 카메라를 쳐다봅니다 (자세와 같이 쓸 수 있음)';
gazeBtn.onclick = () => {
  view.gaze = !view.gaze;
  store('gato-gaze', view.gaze ? '1' : '0');
  syncPose();
};
const syncPose = () => {
  gazeBtn.classList.toggle('on', view.gaze);
  gazeBtn.setAttribute('aria-pressed', String(view.gaze));
  poseBtns.forEach((btn, i) => btn.classList.toggle('on', POSES[i][0] === view.animation));
  poseToggle.children[1].textContent = POSES.find((p) => p[0] === view.animation)?.[1] ?? '자세';
};
const setPoses = (open: boolean) => {
  posesEl.classList.toggle('closed', !open);
  poseToggle.setAttribute('aria-expanded', String(open));
  poseToggle.title = open ? '자세 목록 접기' : '자세 목록 펼치기';
  [...poseBtns, gazeBtn].forEach((btn) => (btn.tabIndex = open ? 0 : -1));
  store('gato-poses-open', open ? '1' : '0');
};
poseToggle.onclick = () => setPoses(posesEl.classList.contains('closed'));

// URL 파라미터로 초기 상태 지정 (?seed=123&age=0.2&anim=walk)
const params = new URLSearchParams(location.search);
if (params.has('seed')) {
  view.seed = Number(params.get('seed'));
  Object.assign(genome, randomGenome(view.seed));
}
if (params.has('age')) view.age = Number(params.get('age'));
if (params.has('fur')) genome.furLength = Number(params.get('fur'));
if (params.has('white')) genome.white = Number(params.get('white'));
if (params.has('ear')) genome.earType = params.get('ear') as Genome['earType'];
if (params.has('look') && COAT_LOOKS[params.get('look')!]) Object.assign(genome, COAT_LOOKS[params.get('look')!]);
if (params.has('anim')) view.animation = params.get('anim') as AnimMode;
if (params.has('light')) view.light = Number(params.get('light'));
view.gaze = (params.get('gaze') ?? localStorage.getItem('gato-gaze') ?? '1') === '1';
view.floor = params.get('floor') ?? localStorage.getItem('gato-floor') ?? view.floor;
applyFloor();
if (params.has('jaw')) view.jawOpen = Number(params.get('jaw'));
if (params.has('tongue')) view.tongueOut = Number(params.get('tongue'));
if (params.has('blink')) view.blink = Number(params.get('blink'));
if (params.get('nofur') === '1') view.fur = false; // 털·수염 없이 (윤곽 비교용)
if (params.has('pupil')) {
  view.autoPupil = false;
  view.pupil = Number(params.get('pupil'));
  cat.setPupil(view.pupil);
}
// ?tune=eyeGap:1.1,eyeH:1.2 처럼 조정값을 일시 적용 (저장하지 않음, 비교 촬영용)
if (params.has('tune')) {
  for (const pair of params.get('tune')!.split(',')) {
    const [k, v] = pair.split(':');
    if (k in tune && Number.isFinite(Number(v))) (tune as Record<string, number>)[k] = Number(v);
  }
}
applyLight();
if (params.has('seed') || params.has('age') || params.has('fur') || params.has('white') || params.has('tune') || params.has('ear') || params.has('look')) {
  gui.controllersRecursive().forEach((c) => c.updateDisplay());
  rebuild(false);
}
if (!view.fur) cat.setFurVisible(false);
frameCamera();
// 디버그용 카메라: ?cam=x,y,z,dist,targetY (방향 벡터, 거리 배율, 목표 높이)
if (params.has('cam')) {
  const [x, y, z, d = 1, ty = 0.17, tz = -0.03] = params.get('cam')!.split(',').map(Number);
  const s = cat.proportions.scale;
  controls.target.set(0, ty * s, tz * s);
  // ?fov=8 처럼 좁히면 같은 화면 크기를 유지한 채 멀어져서 도면(직교)에 가깝게 보인다
  const fov = Number(params.get('fov')) || camera.fov;
  const far = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((fov * Math.PI) / 360);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.position.copy(controls.target).addScaledVector(new THREE.Vector3(x, y, z).normalize(), d * far * (1.25 * s + 0.12));
  view.autoFrame = false;
}
if (params.get('ui') === '0') document.body.classList.add('noui');
syncFur();
syncPose();
// 지난번에 보던 부위와 자세 막대 상태를 되살린다. ?part=eye, ?poses=0 으로 지정할 수도 있다 (촬영용)
selectPart(params.get('part') ?? localStorage.getItem('gato-part'));
setPoses((params.get('poses') ?? localStorage.getItem('gato-poses-open')) !== '0');
setSide((params.get('side') ?? localStorage.getItem('gato-side-open')) !== '0');
// ?ref=/ref/Cat.glb 로 참고 모델을 바로 겹친다 (비교 촬영용). refo=불투명도, refs=크기, refy/refz=위치
if (params.has('ref')) {
  if (params.has('refo')) view.refOpacity = Number(params.get('refo'));
  if (params.has('refs')) view.refScale = Number(params.get('refs'));
  if (params.has('refy')) view.refY = Number(params.get('refy'));
  if (params.has('refz')) view.refZ = Number(params.get('refz'));
  new GLTFLoader()
    .loadAsync(params.get('ref')!)
    .then((gltf) => setRefModel(gltf.scene))
    .catch((e) => console.error('참고 모델을 불러오지 못했습니다', e));
}

// ---------------- 되돌리기 (Ctrl+Z) / 다시 하기 (Ctrl+Shift+Z) ----------------
// 형상·무늬에 영향을 주는 값(유전자, 얼굴 조정, 나이)만 기록한다. 카메라·자세는 기록하지 않는다
const snapshot = () => JSON.stringify({ g: genome, t: tune, age: view.age });
const history: string[] = [snapshot()];
let historyAt = 0;
function commitHistory() {
  const s = snapshot();
  if (s === history[historyAt]) return;
  history.length = historyAt + 1;
  history.push(s);
  if (history.length > 300) history.shift();
  historyAt = history.length - 1;
}
function stepHistory(dir: -1 | 1) {
  commitHistory(); // 드래그 중이던 값도 놓치지 않게
  const at = historyAt + dir;
  if (at < 0 || at >= history.length) return;
  historyAt = at;
  const st = JSON.parse(history[at]) as { g: Genome; t: typeof tune; age: number };
  Object.assign(genome, st.g);
  Object.assign(tune, st.t);
  view.age = st.age;
  saveTune();
  gui.controllersRecursive().forEach((c) => c.updateDisplay());
  shapeChanged();
}
gui.onFinishChange(commitHistory);
window.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k !== 'z' && k !== 'y') return;
  e.preventDefault();
  (document.activeElement as HTMLElement | null)?.blur?.(); // 입력 중이던 칸의 값을 먼저 확정
  stepHistory(k === 'y' || e.shiftKey ? 1 : -1);
});
updateInfo();
Object.assign(window, { cat, view, genome, camera, controls, rebuild });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  applyViewShift();
});

// ---------------- 발자국 ----------------
// 고양이는 제자리에서 걷고 바닥이 뒤로 흐른다. 앞발이 디딘 자리에 자국을 남기면 뒷발이 그 자국을 밟는 것이 보인다
const PAW_NAMES = ['hindPaw.L', 'frontPaw.L', 'hindPaw.R', 'frontPaw.R'];
const printGeo = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
const printMat = new THREE.MeshBasicMaterial({ color: '#7d8a94', transparent: true, opacity: 0.55, depthWrite: false });
const prints: THREE.Mesh[] = [];
const wasDown = [true, true, true, true];
const pawPos = new THREE.Vector3();
function updatePrints(dt: number) {
  const s = cat.proportions.scale;
  for (let i = prints.length - 1; i >= 0; i--) {
    const p = prints[i];
    p.position.z -= gait.speed * dt;
    if (gait.speed === 0 || p.position.z < -1.6 * s) {
      scene.remove(p);
      prints.splice(i, 1);
    }
  }
  if (gait.speed === 0) {
    wasDown.fill(true);
    return;
  }
  PAW_NAMES.forEach((name, i) => {
    const front = i % 2 === 1;
    // 걷기에서는 앞발 자국만 남긴다 (뒷발이 그 위에 내려온다). 달리기는 네 발 모두
    if (gait.down[i] && !wasDown[i] && (front || view.animation === 'run')) {
      cat.bones[name].getWorldPosition(pawPos);
      const p = new THREE.Mesh(printGeo, printMat);
      p.scale.setScalar(0.014 * s);
      p.position.set(pawPos.x, 0.0015, pawPos.z + 0.012 * s);
      scene.add(p);
      prints.push(p);
    }
    wasDown[i] = gait.down[i];
  });
}

const clock = new THREE.Clock();
// 고양이가 바라보는 곳: 카메라를 조금 늦게 따라온다 (화면을 돌리면 고개가 뒤따라 돈다)
const gazeState = { target: new THREE.Vector3(), on: false };
let gazeReady = false;
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  const t = params.has('t') ? Number(params.get('t')) : clock.elapsedTime; // ?t=1.2 로 시각을 고정 (촬영용)
  if (view.autoPupil) {
    view.pupil += (pupilForLight(view.light) - view.pupil) * (1 - Math.exp(-dt * 3));
    cat.setPupil(view.pupil);
    pupilIn.value = String(view.pupil);
  }
  if (gazeReady) gazeState.target.lerp(camera.position, 1 - Math.exp(-dt * 5));
  else gazeState.target.copy(camera.position);
  gazeReady = true;
  gazeState.on = view.gaze;
  animateCat(cat, view.animation, t, view.speed, !params.has('freeze'), gazeState);
  updatePrints(dt);
  if (params.has('gaitdbg')) info.textContent = `각도 ${gait.amp.toFixed(3)} · 자국 오차 ${(gait.miss * 1000).toFixed(1)}mm · 속도 ${gait.speed.toFixed(2)}m/s · 자국 ${prints.length}개`;
  cat.bones.jaw.rotation.x += view.jawOpen * 0.55; // 아래턱(jaw 본)을 돌려 입을 벌린다
  if (view.tongueOut > 0) cat.setTongue(view.tongueOut);
  if (view.blink > 0) cat.setBlink(view.blink);
  controls.update();
  renderer.render(scene, camera);
});
