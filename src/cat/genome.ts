// 고양이 유전자(genome) 정의와 랜덤 생성.
// 모든 연속 값은 0..1 로 정규화되어 있고, 실제 치수는 proportions.ts 에서 해석한다.

export type Eumelanin = 'black' | 'chocolate' | 'cinnamon';
export type OrangeGene = 'none' | 'orange' | 'tortie';
export type TabbyPattern = 'mackerel' | 'classic' | 'spotted' | 'ticked';
export type EarType = 'straight' | 'fold' | 'curl';

export interface Genome {
  seed: number;
  // 체형 / 골격
  size: number;
  bodyLength: number;
  legLength: number;
  shortLegs: boolean; // 먼치킨형
  build: number; // 0 날씬(오리엔탈) .. 1 다부짐(코비)
  weight: number; // 0 마름 .. 1 통통
  // 머리 / 얼굴
  headShape: number; // 0 둥근형 .. 1 쐐기형
  muzzle: number; // 0 납작 .. 1 긴 주둥이
  cheeks: number;
  eyeSize: number;
  eyeShape: number; // 0 둥근 눈 .. 1 아몬드형
  eyeOpen: number; // 0 졸린 눈(윗눈꺼풀이 덮음) .. 1 동그랗게 뜬 눈
  // 귀 / 꼬리
  earSize: number;
  earSet: number; // 0 모임 .. 1 벌어짐
  earType: EarType;
  tailLength: number; // 0 밥테일 .. 1 긴 꼬리
  tailThickness: number;
  // 털
  furLength: number; // 0 단모 .. 1 장모
  // 장모일 때 부위별로 털이 더 긴 정도 (0 없음 .. 0.5 보통 .. 1 풍성)
  furRuff: number; // 목·볼 갈기, 가슴 털
  furTail: number; // 꼬리 술
  furBelly: number; // 배·뒷다리(바지) 털
  // 모색 유전자 (실제 고양이 유전학을 단순화)
  eumelanin: Eumelanin;
  dilute: boolean;
  orange: OrangeGene;
  agouti: boolean; // 태비 무늬 발현
  tabby: TabbyPattern;
  silver: boolean;
  white: number; // 흰색 얼룩 분포 0..1 (1 = 올화이트)
  // 흰색이 부위별로 퍼지는 정도 (0 안 퍼짐 .. 0.5 보통 .. 1 많이)
  whiteMuzzle: number; // 주둥이·턱
  whiteBlaze: number; // 콧등에서 이마로 올라가는 줄
  whiteChest: number; // 가슴
  whiteThroat: number; // 목 앞쪽: 턱에서 가슴까지 흰색을 잇는다 (턱시도의 앞가슴 줄)
  whiteLegs: number; // 발·다리·배
  whiteNoise: number; // 경계의 불규칙함 (0 매끈 .. 1 얼룩덜룩)
  // 털색 직접 지정. 빈 문자열이면 유전자를 따른다
  groundColor: string; // 바탕색
  markColor: string; // 무늬색 (단색 고양이는 이 색이 몸 색이다)
  markStrength: number; // 무늬 진하기 (0 안 보임 .. 0.5 보통 .. 1 진함)
  colorpoint: boolean;
  eyeColorL: string;
  eyeColorR: string;
  noseColor: string; // 코 색을 직접 정한다. 빈 문자열이면 털색 유전자를 따른다
  patternSeed: number;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 무늬·털 좌표의 기준이 되는 표준 체형. 기본 고양이를 바꿔도 이 값은 그대로 둔다 (바꾸면 모든 개체의 무늬 자리가 밀린다) */
export function canonGenome(): Genome {
  return {
    seed: 1,
    size: 0.5,
    bodyLength: 0.5,
    legLength: 0.5,
    shortLegs: false,
    build: 0.6,
    weight: 0.45,
    headShape: 0.6,
    muzzle: 0.43,
    cheeks: 0,
    eyeSize: 0.32,
    eyeShape: 0.23,
    eyeOpen: 0.72,
    earSize: 0.5,
    earSet: 0.5,
    earType: 'straight',
    tailLength: 0.9,
    tailThickness: 0.5,
    furLength: 0.36,
    furRuff: 0.38,
    furTail: 0.46,
    furBelly: 0.54,
    eumelanin: 'black',
    dilute: false,
    orange: 'none',
    agouti: true,
    tabby: 'mackerel',
    silver: false,
    white: 1, // 처음 화면은 흰 고양이 (형태를 보기 좋다)
    whiteMuzzle: 0.5,
    whiteBlaze: 0.5,
    whiteChest: 0.5,
    whiteThroat: 0.5,
    whiteLegs: 0.5,
    whiteNoise: 0.5,
    groundColor: '',
    markColor: '',
    markStrength: 0.4,
    colorpoint: false,
    eyeColorL: '#8f9a55',
    eyeColorR: '#8f9a55',
    noseColor: '',
    patternSeed: 1,
  };
}

/** 처음 화면의 고양이 (2026-12-05 사용자 파일 "최선.gato.json" 의 유전자 전부) */
export function defaultGenome(): Genome {
  return {
    ...canonGenome(),
    seed: 873105,
    size: 0.21,
    bodyLength: 0.31,
    legLength: 0.42,
    shortLegs: false,
    build: 0.19,
    weight: 0.3,
    headShape: 0.346,
    muzzle: 0.547,
    cheeks: 0.322,
    eyeSize: 0.595,
    eyeShape: 0.088,
    eyeOpen: 0.854,
    earSize: 0.467,
    earSet: 0.599,
    earType: 'straight',
    tailLength: 0.922,
    tailThickness: 0.278,
    furLength: 0.39,
    furRuff: 0.227,
    furTail: 0.423,
    furBelly: 0.9,
    eumelanin: 'black',
    dilute: false,
    orange: 'none',
    agouti: false,
    tabby: 'spotted',
    silver: false,
    white: 0.42,
    whiteMuzzle: 0.603,
    whiteBlaze: 0.674,
    whiteChest: 0.327,
    whiteThroat: 0.78,
    whiteLegs: 0.415,
    whiteNoise: 0.535,
    groundColor: '',
    markColor: '',
    markStrength: 0.5,
    colorpoint: false,
    eyeColorL: '#6fa8dc',
    eyeColorR: '#6fa8dc',
    noseColor: '',
    patternSeed: 27938,
  };
}

const EYE_COLORS = ['#c9a227', '#b8691e', '#7fa650', '#a3a04a', '#d8c040', '#5f9a6a', '#c98a2b'];
const EYE_BLUE = '#6fa8dc';

export function randomGenome(seed: number): Genome {
  const r = mulberry32(seed);
  // 가운데로 몰리는 분포
  const mid = () => (r() + r() + r()) / 3;
  const pick = <T,>(items: [T, number][]): T => {
    let total = 0;
    for (const [, w] of items) total += w;
    let x = r() * total;
    for (const [v, w] of items) {
      x -= w;
      if (x <= 0) return v;
    }
    return items[items.length - 1][0];
  };

  const g = defaultGenome();
  g.seed = seed;
  g.size = mid();
  g.bodyLength = mid();
  g.legLength = mid();
  g.shortLegs = r() < 0.04;
  g.build = mid();
  g.weight = Math.pow(r(), 1.8);
  g.headShape = mid();
  g.muzzle = mid();
  g.cheeks = r();
  g.eyeSize = mid();
  g.eyeShape = r();
  g.eyeOpen = 0.4 + 0.55 * r();
  g.earSize = mid();
  g.earSet = mid();
  g.earType = pick<EarType>([['straight', 89], ['fold', 8], ['curl', 3]]); // 앞으로 접힌 귀(폴드)가 뒤로 말린 귀(컬)보다 흔하다
  g.tailLength = r() < 0.05 ? r() * 0.25 : 0.7 + r() * 0.3;
  g.tailThickness = mid();
  const furClass = r();
  g.furLength = furClass < 0.65 ? r() * 0.2 : furClass < 0.85 ? 0.4 + r() * 0.2 : 0.8 + r() * 0.2;

  g.furRuff = r();
  g.furTail = r();
  g.furBelly = r();

  g.eumelanin = pick<Eumelanin>([['black', 80], ['chocolate', 12], ['cinnamon', 8]]);
  g.dilute = r() < 0.25;
  g.orange = pick<OrangeGene>([['none', 60], ['orange', 20], ['tortie', 20]]);
  g.agouti = r() < 0.55;
  g.tabby = pick<TabbyPattern>([['mackerel', 45], ['classic', 25], ['spotted', 18], ['ticked', 12]]);
  g.silver = r() < 0.1;
  const w = r();
  g.white = w < 0.4 ? 0 : w > 0.97 ? 1 : Math.pow(r(), 1.3) * 0.9;
  g.colorpoint = r() < 0.08;
  g.whiteMuzzle = 0.3 + 0.5 * r();
  g.whiteBlaze = r();
  g.whiteChest = 0.3 + 0.5 * r();
  g.whiteThroat = 0.3 + 0.6 * r();
  g.whiteLegs = 0.3 + 0.5 * r();
  g.whiteNoise = 0.2 + 0.6 * r();

  let eye = EYE_COLORS[Math.floor(r() * EYE_COLORS.length)];
  if (g.colorpoint) eye = EYE_BLUE;
  else if (g.white > 0.6 && r() < 0.35) eye = EYE_BLUE;
  g.eyeColorL = eye;
  g.eyeColorR = eye;
  // 오드아이: 흰 털이 많을수록 확률 증가
  if (!g.colorpoint && g.white > 0.6 && r() < 0.25) {
    g.eyeColorR = eye === EYE_BLUE ? EYE_COLORS[Math.floor(r() * EYE_COLORS.length)] : EYE_BLUE;
  }
  g.patternSeed = Math.floor(r() * 100000);
  return g;
}

// ---- 표현형(phenotype): 유전자 → 실제 색상 ----

export interface CoatColors {
  ground: string;
  mark: string;
  contrast: number;
  ground2: string;
  mark2: string;
  contrast2: number;
  tortie: number;
  tortieScale: number;
  pattern: number; // 0 mackerel, 1 classic, 2 spotted, 3 ticked
  counter: number; // 배 쪽 밝기(카운터셰이딩)
  white: number;
  point: number;
  nose: string;
  pad: string;
  earInner: string;
  name: string;
}

const EU: Record<string, { mark: string; ground: string; nose: string; pad: string; label: string }> = {
  black: { mark: '#1d1714', ground: '#8a8172', nose: '#8f463f', pad: '#2a2022', label: '블랙' },
  chocolate: { mark: '#4a2c1c', ground: '#a98263', nose: '#8a5244', pad: '#7a4a40', label: '초콜릿' },
  cinnamon: { mark: '#7a4526', ground: '#c49a72', nose: '#b06a55', pad: '#b9796c', label: '시나몬' },
  blue: { mark: '#5d6470', ground: '#a8a8a4', nose: '#6f6a72', pad: '#5f5a63', label: '블루' },
  lilac: { mark: '#9a8a8c', ground: '#cdbfbb', nose: '#b9949a', pad: '#c29aa0', label: '라일락' },
  fawn: { mark: '#b89a85', ground: '#dccab8', nose: '#cf9f98', pad: '#d3a39d', label: '폰' },
};
const ORANGE = { mark: '#b25a1c', ground: '#e0a05a', nose: '#d98a8a', pad: '#d99a9a', label: '오렌지' };
const CREAM = { mark: '#d9b083', ground: '#efdcc2', nose: '#dfa0a0', pad: '#e0a8a8', label: '크림' };
const TABBY_LABEL: Record<TabbyPattern, string> = {
  mackerel: '고등어 태비',
  classic: '클래식 태비',
  spotted: '스팟 태비',
  ticked: '틱 태비',
};

export function coatColors(g: Genome): CoatColors {
  const euKey = g.dilute
    ? g.eumelanin === 'black' ? 'blue' : g.eumelanin === 'chocolate' ? 'lilac' : 'fawn'
    : g.eumelanin;
  const eu = EU[euKey];
  const red = g.dilute ? CREAM : ORANGE;
  const silverGround = '#d8d8d4';
  const pattern = ['mackerel', 'classic', 'spotted', 'ticked'].indexOf(g.tabby);

  const euGround = g.agouti ? (g.silver ? silverGround : eu.ground) : eu.mark;
  const euContrast = g.agouti ? 0.92 : 0.06;

  let c: CoatColors;
  if (g.orange === 'orange') {
    c = {
      ground: red.ground, mark: red.mark, contrast: 0.8,
      ground2: red.ground, mark2: red.mark, contrast2: 0.8,
      tortie: 0, tortieScale: 20, pattern, counter: 0.5,
      white: g.white, point: g.colorpoint ? 1 : 0,
      nose: red.nose, pad: red.pad, earInner: '#e3b0a6',
      name: `${red.label} ${TABBY_LABEL[g.tabby]}`,
    };
  } else {
    const tortie = g.orange === 'tortie';
    c = {
      ground: euGround, mark: eu.mark, contrast: euContrast,
      ground2: red.ground, mark2: red.mark, contrast2: 0.8,
      tortie: tortie ? 1 : 0,
      tortieScale: g.white > 0.3 ? 9 : 26,
      pattern, counter: g.agouti ? 0.6 : 0.04,
      white: g.white, point: g.colorpoint ? 1 : 0,
      nose: g.agouti ? eu.nose : eu.pad, pad: eu.pad,
      earInner: g.agouti || g.dilute ? '#dba79d' : '#8a6660',
      name: tortie
        ? g.white > 0.3 ? `${eu.label} 삼색(캘리코)` : `${eu.label} 카오스(토티)`
        : g.agouti ? `${g.silver ? '실버 ' : ''}${eu.label} ${TABBY_LABEL[g.tabby]}` : `${eu.label} 단색`,
    };
  }
  if (g.white >= 0.999) c.name = '올 화이트';
  else if (g.white > 0.75) c.name += ' 밴';
  else if (g.white > 0.35) c.name += ' 바이컬러';
  else if (g.white > 0.05) c.name += ' + 흰 양말';
  if (g.colorpoint) c.name += ' 포인트';
  if (g.white > 0.45) {
    c.nose = '#dd9292';
    c.pad = '#dfa0a0';
    c.earInner = '#e6b3aa';
  }
  if (g.noseColor) c.nose = g.noseColor;
  // 직접 고른 털색. 단색(무늬 없음)은 무늬색이 몸 전체 색이므로 바탕도 같이 바꾼다
  if (g.markColor) {
    c.mark = g.markColor;
    if (!g.agouti && g.orange !== 'orange' && !g.groundColor) c.ground = g.markColor;
  }
  if (g.groundColor) c.ground = g.groundColor;
  if (g.agouti || g.orange === 'orange') c.contrast = Math.min(1, c.contrast * 2 * g.markStrength);
  return c;
}
