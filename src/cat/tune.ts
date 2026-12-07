// 얼굴 미세 조정값. 유전자(genome)와 별개로 "기본 얼굴"을 참고 이미지에 맞추기 위한 손잡이다.
// TUNE_DEFAULT 가 "기본 고양이" 얼굴이다. 배율 1 · 오프셋 0 이 조정 전 원래 형상이고,
// 사용자가 GUI 로 맞춘 값을 여기에 기본으로 넣어 둔다. (2026-12-05 사용자 파일 "최선.gato.json" 의 값)
// 길이 오프셋의 단위는 머리 단위(성체 기준 m, headScale 적용 전)이다.

import { inRange, isRecord } from '../input';

export const TUNE_DEFAULT = {
  // 눈
  eyeGap: 1.07, // 미간 거리 (배율)
  eyeY: 0.0015, // 눈 높이
  eyeW: 0.92, // 눈 가로 크기 (배율)
  eyeH: 0.81, // 눈 세로 크기 (배율)
  eyeTilt: -0.04, // 눈꼬리 기울기 (rad, + 면 바깥 꼬리가 올라감)
  eyeDepth: -0.0014, // 눈알 앞뒤 (+ 면 튀어나옴)
  eyeInner: 0.35, // 안쪽 눈꼬리 길이 (배율, 0 이면 없음)
  eyeOuter: 0.79, // 바깥 눈꼬리 길이 (배율, 0 이면 없음)
  irisSize: 0.815, // 눈동자(홍채) 크기 (배율, 작으면 흰자가 보인다). 동공 크기는 조명에 따라 따로 변한다
  gaze: 0.03, // 시선 모음 (rad, + 면 두 눈이 안쪽으로 모이고 - 면 바깥으로 벌어진다)
  brow: 0.57, // 눈썹뼈 크기 (배율)
  // 안와: 눈알이 들어앉는 얕은 그릇. 눈썹뼈·콧등·광대가 이 그릇의 가장자리가 된다
  orbit: 0, // 안와 깊이 (배율, 0 이면 없음)
  orbitSize: 0.66, // 안와 넓이 (배율)
  tearTrough: 0.87, // 눈물고랑: 안쪽 눈구석에서 코 옆으로 내려가는 골 (배율, 0 이면 없음)
  // 눈매: 윗꺼풀·아랫꺼풀 선을 따로 잡는다
  lidUp: 1, // 윗꺼풀 높이 (배율, 작으면 윗선이 납작해진다)
  lidLow: 1, // 아랫꺼풀 깊이 (배율, 크면 아랫선이 둥글게 처진다)
  lidPeak: 0.12, // 윗꺼풀 꼭짓점 위치 (+ 면 코 쪽, - 면 바깥쪽)
  canthus: 1.48, // 안쪽 눈구석이 코 쪽으로 처지는 정도
  // 두상
  headW: 0.9, // 머리 폭 (배율)
  headH: 0.96, // 머리 높이 (배율)
  headL: 1.05, // 머리 앞뒤 길이 (배율)
  forehead: -0.41, // 이마 볼록함 (-1..1)
  cheekW: 1.04, // 볼 폭 (배율)
  // 주둥이
  bridgeW: 0.71, // 콧대 굵기: 눈 사이 쪽 (배율)
  bridgeTip: 1.7, // 콧대 굵기: 코끝 쪽 (배율)
  bridgeH: -0.0026, // 콧대 높이 (앞으로 솟는 정도)
  muzzleY: 0.008, // 주둥이 높이
  muzzleZ: 0.0015, // 주둥이 앞뒤
  muzzleW: 0.95, // 주둥이 폭 (배율)
  noseSize: 0.88, // 코 크기 (배율)
  noseY: 0.005, // 코만 위아래
  noseZ: -0.0062, // 코만 앞뒤
  noseW: 1.12, // 코 폭 (배율)
  noseRound: 0.56, // 코 모양: 0 역삼각형 .. 1 둥근 타원
  noseBulge: 0.4, // 코 볼록함 (앞뒤 두께 배율)
  noseLen: 1.13, // 코 아래로 길이 (배율, 윗변은 그대로 두고 아래로 늘어난다)
  // 코 분홍 부분의 그림 모양: T자(윗막대 + 가운데 기둥)
  noseT: 0.41, // 0 꽉 찬 모양 .. 1 T자 (양옆 아래가 파임)
  noseCurl: 0.42, // 윗막대 양끝이 아래로 말리는 정도
  noseBar: 1.3, // 윗막대 두께 (배율)
  noseStem: 0.99, // 가운데 기둥 폭 (배율)
  noseThick: 1, // 코 가죽 두께 (배율, 0 이면 그림만)
  nostril: 1, // 콧구멍 크기 (배율, 0 이면 없음)
  // 인중 · 입선 (그림)
  philLen: 0.76, // 인중 길이 (배율). 윗입술과 아랫입이 같이 움직인다
  philW: 0.75, // 인중 굵기 (배율)
  philFlare: 0, // 인중 모양: 0 일자 .. 1 아래로 갈수록 벌어짐
  mouthDark: 1, // 인중 선 진하기 (배율)
  // 입 (형상): 윗입술은 눕힌 3자(ω), 아랫입은 따로 떨어진 폴리곤
  lipFull: 0.86, // 윗입술 볼록함 (배율)
  lipCleft: 0.48, // 윗입술 가운데 갈라짐 (배율, 0 이면 없음)
  lipDrop: -0.0002, // 윗입술 처짐 (아래로)
  lowLipW: 1.02, // 아랫입 폭 (배율)
  lowLipH: 0.76, // 아랫입 두께 (배율)
  lowLipD: 1.56, // 아랫입 앞뒤 깊이 (배율)
  lowLipY: 0.0006, // 아랫입 높이
  lowLipZ: -0.0032, // 아랫입 앞뒤 위치
  lowLipBump: 0.79, // 아랫입 가운데 볼록함 (배율)
  // 눈 주위 밝은 털
  ringSize: 0.79, // 넓이 (배율)
  ringSoft: 0.64, // 퍼짐 (경계가 흐려지는 폭, 배율)
  ringAmt: 0.3, // 밝기 (배율, 0 이면 없음)
  // 눈물 자국: 안쪽 눈구석에서 콧대 옆을 따라 내려가는 어두운 선 (색)
  tearDark: 0.32, // 진하기 (0 이면 없음)
  tearLineW: 0.38, // 굵기 (배율)
  tearLen: 0.95, // 길이 (배율)
  // 눈 바로 옆의 어두운 테두리 (아이라인)
  linerW: 0.69, // 두께 (배율)
  linerDark: 0.66, // 진하기 (0 이면 없음)
  chin: 1.48, // 턱 크기 (배율)
  jawW: 0.89, // 턱살: 아래턱 전체 크기 (배율, 1 보다 크면 이중턱처럼 아래로 불어난다)
  // 귀
  earH: 0.96, // 귀 높이 (배율)
  earW: 0.91, // 귀 밑동 폭 (배율)
  earTilt: 0.13, // 귀 벌어짐 (rad)
  earX: -0.0035, // 귀 위치 좌우
  earY: -0.005, // 귀 위치 높이
  earZ: 0.012, // 귀 위치 앞뒤
  earYaw: 0.42, // 귀 방향 (rad, + 면 앞을 보고 - 면 옆을 본다)
  earFurBack: 1, // 귀 뒷면 털 (배율, 0 이면 거의 맨살)
  earFurIn: 1, // 귀 안쪽에서 자라 나오는 긴 털 (배율, 0 이면 없음)
  earTipW: 1.61, // 귀 끝 쪽 폭 (배율, 크면 끝이 뭉툭하고 넓다)
  // 골격: 머리통 · 목(경추) · 척추. 길이 단위는 성체 기준 m
  headSize: 0.96, // 머리통 크기 (배율)
  headY: -0.026, // 머리통 위치 위아래 (목 끝 기준)
  headZ: -0.008, // 머리통 위치 앞뒤
  neckLen: 1.03, // 목 길이 (배율)
  neckTilt: -0.77, // 목 각도 (rad, + 면 앞으로 숙이고 - 면 곧추선다)
  neckW: 0.92, // 목 굵기 (배율)
  neckBaseY: 0, // 목 밑동(경추 시작) 위아래
  neckBaseZ: -0.004, // 목 밑동 앞뒤
  spineLen: 1, // 척추 길이 (배율, 다리 간격도 같이 늘어난다)
  spineArch: 0, // 등 굽음 (+ 면 등 가운데가 솟고 - 면 꺼진다)
  chestY: 0.007, // 가슴(어깨 쪽 척추) 높이
  hipY: 0.013, // 엉덩이(골반 쪽 척추) 높이
};

export type Tune = typeof TUNE_DEFAULT;

export const tuneRanges = new Map<keyof Tune, [number, number]>();

export function validTuneValue(key: keyof Tune, value: unknown): value is number {
  const range = tuneRanges.get(key);
  return !!range && inRange(value, Math.min(range[0], TUNE_DEFAULT[key]), Math.max(range[1], TUNE_DEFAULT[key]));
}

const KEY = 'gato-face-tune';
const BASE_KEY = 'gato-face-base';

function load(key = KEY): Tune {
  const t = { ...TUNE_DEFAULT };
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, unknown>;
    for (const k of Object.keys(t) as (keyof Tune)[]) {
      const v = saved[k];
      if (typeof v === 'number' && Number.isFinite(v)) t[k] = v;
    }
  } catch {
    // 저장값이 깨졌으면 기본값으로
  }
  return t;
}

/** 현재 조정값 (모듈 전역). rig / anatomy / coatMaterial / Cat 이 읽는다 */
export const tune: Tune = load();

export function saveTune() {
  try {
    localStorage.setItem(KEY, JSON.stringify(tune));
  } catch {
    // 저장 불가(사생활 보호 모드 등)면 무시
  }
}

/** 기준값: 슬라이더의 가운데이자 "초기화"가 돌아가는 값. 사용자가 "지금 값을 기준으로"를 누르면 그때의 조정값으로 바뀐다 (브라우저에 저장) */
export const tuneBase: Tune = load(BASE_KEY);

export function setBaseToCurrent() {
  Object.assign(tuneBase, tune);
  try {
    localStorage.setItem(BASE_KEY, JSON.stringify(tuneBase));
  } catch {
    // 저장 불가면 무시
  }
}

/** 기준값을 코드에 들어 있는 원래 값으로 되돌린다 */
export function clearBase() {
  Object.assign(tuneBase, TUNE_DEFAULT);
  try {
    localStorage.removeItem(BASE_KEY);
  } catch {
    // 무시
  }
}

export function resetTune() {
  Object.assign(tune, tuneBase);
  saveTune();
}

const PRESET_KEY = 'gato-face-presets';

/** 케이스 하나: 부위 조정값 + 그 밖의 모든 상태(유전자, 나이, 자세 등. main 이 채운다) */
export interface Preset {
  v: 2;
  tune: Partial<Tune>;
  state: Record<string, unknown>;
}

/** 예전 형식(조정값만 납작하게 저장)도 읽는다 */
export function readPreset(raw: unknown): Preset | null {
  if (!isRecord(raw)) return null;
  const values = Object.hasOwn(raw, 'v') ? raw.tune : raw;
  const state = Object.hasOwn(raw, 'v') && raw.state !== undefined ? raw.state : {};
  if (Object.hasOwn(raw, 'v') && raw.v !== 2) return null;
  if (!isRecord(values) || !isRecord(state)) return null;
  const parsed: Partial<Tune> = {};
  for (const key of Object.keys(TUNE_DEFAULT) as (keyof Tune)[]) {
    if (!Object.hasOwn(values, key)) continue;
    const value = values[key];
    if (!validTuneValue(key, value)) return null;
    parsed[key] = value;
  }
  if (Object.keys(parsed).length === 0) return null;
  return { v: 2, tune: parsed, state };
}

/** 이름 붙여 저장한 케이스들 (브라우저 localStorage) */
export function loadPresets(): Record<string, unknown> {
  try {
    const v = JSON.parse(localStorage.getItem(PRESET_KEY) ?? '{}') as unknown;
    return isRecord(v) ? v : {};
  } catch {
    return {};
  }
}

function storePresets(p: Record<string, unknown>) {
  try {
    localStorage.setItem(PRESET_KEY, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

export function makePreset(state: Record<string, unknown>): Preset {
  return { v: 2, tune: { ...tune }, state };
}

export function savePreset(name: string, state: Record<string, unknown>) {
  const p = { ...loadPresets(), [name]: makePreset(state) };
  return storePresets(p);
}

export function deletePreset(name: string) {
  const p = loadPresets();
  delete p[name];
  return storePresets(p);
}

/** 케이스의 조정값을 현재 조정값에 적용하고, 나머지 상태를 돌려준다. 케이스에 없는 항목(나중에 추가된 손잡이)은 기본값으로 둔다 */
export function applyPresetTune(preset: Preset) {
  Object.assign(tune, TUNE_DEFAULT, preset.tune);
  saveTune();
}

/** 기본값과 다른 항목만 */
export function tuneDiff(): Partial<Tune> {
  const out: Partial<Tune> = {};
  for (const k of Object.keys(tune) as (keyof Tune)[]) {
    if (Math.abs(tune[k] - TUNE_DEFAULT[k]) > 1e-9) out[k] = tune[k];
  }
  return out;
}
