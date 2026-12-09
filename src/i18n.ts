export type Language = 'ko' | 'en';

const english: Record<string, string> = {
  'Gato Simulator — 고양이 생성기': 'Gato Simulator — Cat Creator',
  '후원하기': 'Support',
  '기본': 'Default', '기본 설정': 'General settings', '랜덤 고양이': 'Random cat', '기본 고양이로': 'Reset cat',
  '나이 (새끼 → 성체)': 'Age (kitten → adult)', '체형': 'Body', '체형 / 골격': 'Body and skeleton',
  '크기': 'Size', '몸 길이': 'Body length', '다리 길이': 'Leg length', '짧은 다리 (먼치킨)': 'Short legs (Munchkin)',
  '골격 (날씬 ↔ 다부짐)': 'Build (slim ↔ stocky)', '체중 (마름 ↔ 통통)': 'Weight (lean ↔ plump)',
  '머리 / 얼굴': 'Head and face', '머리 · 얼굴': 'Head · Face', '머리형 (둥근 ↔ 쐐기)': 'Head shape (round ↔ wedge)',
  '볼살': 'Cheek fullness', '눈 크기': 'Eye size', '눈 모양 (둥근 ↔ 아몬드)': 'Eye shape (round ↔ almond)',
  '눈 색 (왼쪽)': 'Left eye color', '눈 색 (오른쪽)': 'Right eye color',
  '부위별 미세 조정': 'Fine adjustments', '부위 조정값 전체 복사': 'Copy all adjustments',
  '부위 조정값을 기준값으로 되돌리기': 'Restore baseline adjustments',
  '지금 값을 기준(슬라이더 가운데)으로 잡기': 'Set current values as baseline', '기준값을 처음 상태로': 'Restore original baseline',
  '눈': 'Eyes', '눈 감아 보기 (확인용)': 'Preview closed eyes', '미간 거리': 'Eye spacing',
  '눈 높이': 'Eye height', '눈 가로 크기': 'Eye width', '눈 세로 크기': 'Eye opening', '눈꼬리 기울기': 'Eye tilt',
  '안쪽 눈구석 길이 · 뾰족함': 'Inner eye corner length and point', '바깥 눈구석 길이 · 뾰족함': 'Outer eye corner length and point',
  '안쪽 눈구석 처짐 (코 쪽)': 'Inner corner droop', '윗꺼풀 높이': 'Upper lid height',
  '윗꺼풀 꼭짓점 (+ 코 쪽)': 'Upper lid peak (+ inward)', '아랫꺼풀 깊이': 'Lower lid depth',
  '안와 깊이': 'Eye socket depth', '안와 넓이': 'Eye socket width', '눈물고랑 (눈 → 코 옆)': 'Tear trough',
  '눈동자(홍채) 크기': 'Iris size', '시선 모음 (+ 안쪽)': 'Eye convergence (+ inward)', '눈알 앞뒤': 'Eyeball depth', '눈썹뼈': 'Brow ridge',
  '눈 주위 밝은 털: 넓이': 'Eye markings: width', '눈 주위 밝은 털: 퍼짐': 'Eye markings: softness', '눈 주위 밝은 털: 밝기': 'Eye markings: brightness',
  '눈물 자국 (눈 → 콧대 옆): 진하기': 'Tear marks: intensity', '눈물 자국: 굵기': 'Tear marks: width', '눈물 자국: 길이': 'Tear marks: length',
  '눈 테두리: 두께': 'Eye lining: width', '눈 테두리: 진하기': 'Eye lining: intensity',
  '얼굴형': 'Face shape', '얼굴형 (두상)': 'Face shape (skull)', '머리 폭': 'Head width', '머리 높이': 'Head height',
  '머리 앞뒤 길이': 'Head depth', '이마 볼록함': 'Forehead fullness', '볼 폭': 'Cheek width', '턱살 (아래턱 크기)': 'Lower jaw fullness',
  '주둥이': 'Muzzle', '주둥이 길이': 'Muzzle length', '주둥이 높이': 'Muzzle height',
  '주둥이 앞뒤': 'Muzzle depth', '주둥이 폭': 'Muzzle width', '턱 크기': 'Chin size',
  '코': 'Nose', '콧대 굵기 (눈 사이)': 'Nose bridge width (between eyes)', '콧대 굵기 (코끝)': 'Nose bridge width (tip)', '콧대 높이': 'Nose bridge height',
  '코 색': 'Nose color', '코 색 자동 (털색 따라)': 'Match nose to coat', '코 크기': 'Nose size', '코 폭': 'Nose width',
  '코 높이 (코만)': 'Nose height', '코 앞뒤 (코만)': 'Nose depth', '코 모양 (역삼각 ↔ 둥글게)': 'Nose shape (triangle ↔ round)',
  '코 볼록함 (밑바탕)': 'Nose fullness', '코 가죽 두께': 'Nose leather thickness', '콧구멍 크기': 'Nostril size', '코 길이 (아래로)': 'Nose length (downward)',
  'T자 정도 (꽉 참 ↔ T자)': 'T shape (full ↔ T-shaped)', '윗부분 말림': 'Top edge curl', '윗막대 두께': 'Top bar thickness', '가운데 기둥 폭': 'Center stem width',
  '인중': 'Philtrum', '인중 길이': 'Philtrum length', '인중 굵기': 'Philtrum width', '인중 모양 (일자 ↔ 벌어짐)': 'Philtrum flare', '인중 진하기': 'Philtrum intensity',
  '입': 'Mouth', '입 (윗입술 / 아랫입)': 'Mouth (upper and lower lips)', '입 벌려 보기 (확인용)': 'Preview open mouth', '혀 내밀어 보기 (확인용)': 'Preview tongue out',
  '윗입술 볼록함': 'Upper lip fullness', '윗입술 가운데 갈라짐': 'Upper lip cleft', '윗입술 처짐': 'Upper lip droop',
  '아랫입 폭': 'Lower lip width', '아랫입 두께': 'Lower lip thickness', '아랫입 앞뒤 깊이': 'Lower lip depth',
  '아랫입 높이': 'Lower lip height', '아랫입 앞뒤 위치': 'Lower lip position', '아랫입 가운데 볼록함': 'Lower lip center fullness',
  '귀': 'Ears', '귀 높이': 'Ear height', '귀 가로폭': 'Ear width', '귀 끝 폭 (뾰족 ↔ 뭉툭)': 'Ear tip width (pointed ↔ blunt)',
  '귀 벌어짐': 'Ear tilt', '귀 뒷면 털': 'Outer ear fur', '귀 안쪽 긴 털': 'Inner ear tufts',
  '귀 위치 좌우': 'Ear position (sideways)', '귀 위치 높이': 'Ear position (height)', '귀 위치 앞뒤': 'Ear position (depth)', '귀 방향 (옆 ↔ 앞)': 'Ear direction (side ↔ front)',
  '골격': 'Skeleton', '골격 (머리통 / 목 / 척추)': 'Skeleton (skull, neck, spine)', '머리통 크기': 'Skull size',
  '머리통 위아래': 'Skull height offset', '머리통 앞뒤': 'Skull depth offset', '목(경추) 길이': 'Neck length', '목 각도 (+ 앞으로)': 'Neck angle (+ forward)',
  '목 굵기': 'Neck thickness', '목 밑동 위아래': 'Neck base height', '목 밑동 앞뒤': 'Neck base depth',
  '척추 길이': 'Spine length', '등 굽음': 'Spine arch', '가슴 쪽 척추 높이': 'Spine height at chest', '골반 쪽 척추 높이': 'Spine height at hips',
  '귀 / 꼬리': 'Ears and tail', '귀 · 꼬리': 'Ears · Tail', '귀 크기': 'Ear size', '귀 간격': 'Ear spacing', '귀 형태': 'Ear type',
  '일반': 'Straight', '접힌 귀 (폴드)': 'Folded ears', '말린 귀 (컬)': 'Curled ears',
  '꼬리 길이 (밥테일 ↔ 긴)': 'Tail length (bobtail ↔ long)', '꼬리 굵기': 'Tail thickness',
  '털 / 무늬': 'Coat and markings', '털 · 무늬': 'Coat · Markings', '빠른 선택': 'Coat preset', '검정 (올블랙)': 'Solid black',
  '턱시도 (검정 + 흰 가슴·발)': 'Tuxedo', '젖소 (흰 바탕 + 검정 얼룩)': 'Black and white patches', '회색 (블루)': 'Gray (blue)',
  '고등어 태비': 'Mackerel tabby', '고등어 + 흰 양말': 'Mackerel with white socks', '실버 태비': 'Silver tabby',
  '치즈 (오렌지 태비)': 'Orange tabby', '치즈 + 흰색': 'Orange and white', '삼색 (캘리코)': 'Calico', '카오스 (토티)': 'Tortoiseshell',
  '샴 (포인트)': 'Siamese point', '올 화이트': 'Solid white', '바탕색 (직접)': 'Custom base color', '무늬색 · 단색 몸 색 (직접)': 'Custom marking or solid color',
  '털색 자동 (유전자 따라)': 'Use genetic coat colors', '무늬 진하기': 'Marking intensity', '털 길이 (단모 ↔ 장모)': 'Fur length (short ↔ long)',
  '장모: 목 갈기 · 가슴 털': 'Longhair: ruff and chest', '장모: 꼬리 술': 'Longhair: tail plume', '장모: 배 · 뒷다리 털': 'Longhair: belly and hind legs',
  '기본 색소': 'Base pigment', '블랙': 'Black', '초콜릿': 'Chocolate', '시나몬': 'Cinnamon', '희석 (블루/크림)': 'Dilution (blue/cream)',
  '오렌지 유전자': 'Orange gene', '없음': 'None', '오렌지(치즈)': 'Orange', '카오스/삼색': 'Tortoiseshell / calico',
  '태비 무늬 발현': 'Tabby markings', '태비 종류': 'Tabby pattern', '고등어': 'Mackerel', '클래식': 'Classic', '스팟': 'Spotted', '틱': 'Ticked',
  '실버': 'Silver', '흰색 얼룩 (전체 양)': 'White spotting coverage', '흰색 퍼짐: 주둥이 · 턱': 'White spread: muzzle and chin',
  '흰색 퍼짐: 콧등 → 이마': 'White spread: nose bridge to forehead', '흰색 퍼짐: 목 앞 (턱 ↔ 가슴 잇기)': 'White spread: throat',
  '흰색 퍼짐: 가슴': 'White spread: chest', '흰색 퍼짐: 발 · 다리 · 배': 'White spread: paws, legs, and belly',
  '흰색 경계 (매끈 ↔ 얼룩덜룩)': 'White marking edges (smooth ↔ mottled)', '컬러포인트 (샴)': 'Colorpoint (Siamese)', '무늬 시드': 'Pattern seed',
  '참고 모델': 'Reference model', '참고 모델 (GLB 겹쳐 보기)': 'Reference model (GLB overlay)', 'GLB 파일 불러오기': 'Load GLB',
  '불투명도': 'Opacity', '회전': 'Rotation', '좌우': 'Sideways', '높이': 'Height', '앞뒤': 'Depth',
  '생성 고양이 숨기기': 'Hide generated cat', '참고 모델 제거': 'Remove reference',
  '자유롭게 두기': 'Free roam', '밥 주기': 'Feed', '빈 밥그릇': 'Empty bowl', '쓰다듬기': 'Pet',
  '실타래 주기': 'Give yarn', '박스 주기': 'Give box', '실타래로 가는 중': 'Walking to the yarn',
  '기지개 켜는 중': 'Stretching', '하품하는 중': 'Yawning', '밥그릇을 기다리는 중': 'Waiting for food', '밥 달라고 우는 중': 'Meowing for food',
  '앉아서 쉬는 중': 'Sitting', '쳐다보는 중': 'Watching you', '뒷머리 긁는 중': 'Scratching an ear', '숨 고르는 중': 'Catching breath',
  '박스에서 자는 중': 'Sleeping in the box', '실타래를 노리는 중': 'Stalking the yarn',
  '목말라요': 'Thirsty', '물 마시는 중': 'Drinking', '물그릇으로 가는 중': 'Walking to the water', '그릇 받침대': 'Bowl stand',
  '졸려요': 'Sleepy', '배고파요': 'Hungry', '놀고 싶어요': 'Wants to play', '기분 좋아요': 'Content',
  '실타래로 노는 중': 'Playing with yarn', '박스로 가는 중': 'Walking to the box', '박스에서 식빵 굽는 중': 'Loafing in the box', '뛰어오르는 중': 'Jumping',
  '주변을 살피는 중': 'Looking around', '돌아다니는 중': 'Wandering', '그루밍 중': 'Grooming',
  '쉬는 중': 'Resting', '자는 중': 'Sleeping', '밥 먹는 중': 'Eating', '밥그릇으로 가는 중': 'Walking to the bowl',
  '켜고 고양이 위를 누른 채 움직이세요': 'Turn on, then press and drag over the cat',
  '보기': 'View', '표시': 'Display', '털 · 수염': 'Fur · Whiskers', '와이어': 'Wireframe', '동공 자동': 'Auto pupils', '크기 따라가기': 'Auto framing',
  '시점': 'Camera angle', '앞': 'Front', '옆': 'Side', '뒤': 'Back', '위': 'Top', '비스듬히': 'Three-quarter', '전체 보기': 'Frame cat',
  '바닥': 'Floor', '원목': 'Wood', '어두운 원목': 'Dark wood', '어두운 카펫': 'Dark carpet', '밝은 러그': 'Light rug',
  '털 품질': 'Fur quality', '털 겹 수': 'Fur layers', '털 밀도': 'Fur density',
  '조명 · 움직임': 'Lighting and motion', '조명 밝기': 'Light intensity', '움직임 속도': 'Animation speed', '동공 크기': 'Pupil size',
  '내보내기 · 참고': 'Export and reference', '화면 캡처': 'Screenshot', 'GLB 내보내기': 'Export GLB', 'GLB 파일을 내보내지 못했습니다': 'Could not export GLB.',
  '케이스': 'Case', '케이스 1': 'Case 1', '저장': 'Save', '저장할 이름': 'Save as', '저장된 케이스': 'Saved cases', '불러오기': 'Load', '삭제': 'Delete',
  '(저장된 케이스 없음)': '(No saved cases)', '파일로 저장': 'Save file', '파일 열기': 'Open file', '저장할 이름을 입력하세요': 'Enter a name to save.',
  '브라우저에 케이스를 저장하지 못했습니다': 'Could not save the case in this browser.',
  '케이스 형식이나 값이 올바르지 않습니다': 'Invalid case format or values.',
  '파일을 불러오지 못했습니다. 케이스 형식과 값의 범위를 확인하세요.': 'Could not load the file. Check the case format and value ranges.',
  '브라우저에서 케이스를 삭제하지 못했습니다': 'Could not delete the case in this browser.',
  '자세': 'Poses', '대기': 'Idle', '걷기': 'Walk', '달리기': 'Run', '앉기': 'Sit', '쳐다보기': 'Look', '식빵': 'Loaf',
  '두 발 서기': 'Stand up', '사냥 자세': 'Stalk', '그루밍': 'Groom', '하품': 'Yawn', '야옹': 'Meow',
  '기지개': 'Stretch', '등 세우기': 'Arch back', '발라당': 'Belly up', '옆으로 눕기': 'Lie on side', '잠자기': 'Sleep',
  '둥글게 말아 눕기': 'Curl up', '뒷머리 긁기': 'Scratch behind ear', '가랑이 그루밍': 'Groin grooming', '헤어볼 헛구역질': 'Hairball retching',
  '카메라 보기': 'Look at camera', '고양이가 카메라를 쳐다봅니다 (자세와 같이 쓸 수 있음)': 'Make the cat look at the camera in any supported pose',
  '자세 목록 접기': 'Collapse poses', '자세 목록 펼치기': 'Expand poses',
  '지금 값을 기준으로 잡았습니다': 'Current adjustments set as baseline.',
  '모든 슬라이더가 이 값을 가운데에 두고 양쪽으로 움직입니다': 'Sliders are now centered on these values.',
  '기준값을 처음 상태로 되돌렸습니다': 'Original baseline restored.', '(지금 조정값은 그대로)': 'Current adjustments are preserved.',
};

let language: Language = 'ko';
const originalText = new WeakMap<Node, string>();
const originalAttributes = new WeakMap<Element, Map<string, string>>();

export const translate = (ko: string) => language === 'en' ? english[ko] ?? ko : ko;
export const choose = (ko: string, en: string) => language === 'en' ? en : ko;

export function localize(languageToUse: Language, root: HTMLElement) {
  language = languageToUse;
  document.documentElement.lang = language;
  document.title = translate('Gato Simulator — 고양이 생성기');
  const textNodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => node.parentElement?.closest('script, style, [data-live-text], #caseSelect')
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  for (let node = textNodes.nextNode(); node; node = textNodes.nextNode()) {
    const key = originalText.get(node) ?? node.nodeValue ?? '';
    if (!Object.hasOwn(english, key.trim())) continue;
    originalText.set(node, key);
    node.nodeValue = key.replace(key.trim(), translate(key.trim()));
  }
  for (const element of root.querySelectorAll('[title], [aria-label]')) {
    let attributes = originalAttributes.get(element);
    if (!attributes) originalAttributes.set(element, attributes = new Map());
    for (const attribute of ['title', 'aria-label']) {
      const key = attributes.get(attribute) ?? element.getAttribute(attribute);
      if (!key || !Object.hasOwn(english, key)) continue;
      attributes.set(attribute, key);
      element.setAttribute(attribute, translate(key));
    }
  }
}

const coatTerms: Record<string, string> = {
  '고등어 태비': 'mackerel tabby', '클래식 태비': 'classic tabby', '스팟 태비': 'spotted tabby', '틱 태비': 'ticked tabby',
  '삼색(캘리코)': 'calico', '카오스(토티)': 'tortoiseshell', '올 화이트': 'White', '블랙': 'Black', '초콜릿': 'Chocolate',
  '시나몬': 'Cinnamon', '블루': 'Blue', '라일락': 'Lilac', '폰': 'Fawn', '오렌지': 'Orange', '크림': 'Cream',
  '실버': 'Silver', '단색': 'solid', '밴': 'Van', '바이컬러': 'bicolor', '흰 양말': 'white socks', '포인트': 'point',
};
const coatPattern = new RegExp(Object.keys(coatTerms).join('|').replaceAll('(', '\\(').replaceAll(')', '\\)'), 'g');
export function coatLabel(name: string) {
  return language === 'en' ? name.replace(coatPattern, (term) => coatTerms[term]) : name;
}
