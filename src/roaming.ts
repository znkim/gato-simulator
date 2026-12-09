import * as THREE from 'three';
import type { Cat } from './cat/Cat';
import { animateCat, eatingMouth, feeder, FOOD_HEIGHT, gait, RAISED_HEIGHT, WATER_HEIGHT, type AnimMode } from './cat/animation';
import { createPlayProps } from './playProps';

const FULL_BOWL = 12;
const BITE_TIME = 0.52;
// 실타래가 굴러다닐 수 있는 곳 (밥그릇·박스 쪽 벽까지)
const YARN_MIN_X = -0.2, YARN_MAX_X = 0.54, YARN_MIN_Z = -0.41, YARN_MAX_Z = 0.43;
const ROLL_DAMPING = 3.1;
// 쉬는 동안 한 동작씩 이어 한다. clock = 동작을 처음부터 보여 준다 (하품·야옹처럼 시작과 끝이 있는 동작)
interface Step { mode: AnimMode; time: number; label: string; clock?: boolean; gaze?: boolean; sleep?: boolean }
type Activity = 'rest' | 'wander' | 'food' | 'eat' | 'water' | 'drink' | 'toy' | 'stalk' | 'bat' | 'box' | 'boxed' | 'jump';
type Request = 'food' | 'toy' | 'box';

const random = (min: number, max: number) => min + Math.random() * (max - min);
const step = (mode: AnimMode, time: number, label: string, extra: Partial<Step> = {}): Step => ({ mode, time, label, ...extra });
const wakeUp = (): Step[] => [
  step('stretch', 2.8, '기지개 켜는 중'),
  step('yawn', 5.6, '하품하는 중', { clock: true }),
];

/** 그릇 하나: 받침대(높이를 바꿀 수 있다)와 그 위의 그릇. dish 에 내용물을 붙인다 */
function makeFeeder(color: string) {
  const root = new THREE.Group();
  const dish = new THREE.Group();
  const ceramic = new THREE.MeshStandardMaterial({ color, roughness: 0.38, side: THREE.DoubleSide });
  const profile = [[0, 0.002], [0.047, 0.002], [0.061, 0.031], [0.060, FOOD_HEIGHT],
    [0.055, FOOD_HEIGHT], [0.043, 0.012], [0, 0.012]].map(([x, y]) => new THREE.Vector2(x, y));
  const shell = new THREE.Mesh(new THREE.LatheGeometry(profile, 40), ceramic);
  shell.castShadow = true;
  shell.receiveShadow = true;
  dish.add(shell);
  // 받침대: 바닥 원판 + 가는 기둥 + 그릇 받침. 앞발이 기둥 양옆을 딛는다
  const wood = new THREE.MeshStandardMaterial({ color: '#b08a62', roughness: 0.7 });
  const stand = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.048, 0.006, 32), wood);
  base.position.y = 0.003;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 1, 16), wood);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.006, 32), wood);
  for (const mesh of [base, post, plate]) {
    mesh.castShadow = mesh.receiveShadow = true;
    stand.add(mesh);
  }
  root.add(stand, dish);
  const setHeight = (h: number) => {
    stand.visible = h > 0;
    post.scale.y = Math.max(h - 0.012, 0.001);
    post.position.y = 0.006 + post.scale.y / 2;
    plate.position.y = h - 0.003;
    dish.position.y = h;
  };
  setHeight(0);
  return { root, dish, setHeight };
}

export function createRoaming(cat: Cat, scene: THREE.Scene) {
  const food = makeFeeder('#467d70');
  const bowl = food.root;
  const kibbleGeometry = new THREE.IcosahedronGeometry(0.008, 0);
  const kibbleMaterial = new THREE.MeshStandardMaterial({ color: '#8c512e', roughness: 0.82 });
  const kibble = Array.from({ length: FULL_BOWL }, (_, i) => {
    const piece = new THREE.Mesh(kibbleGeometry, kibbleMaterial);
    const angle = i * 2.4, radius = 0.01 * Math.sqrt(i);
    piece.position.set(Math.cos(angle) * radius, 0.023 + (i % 3) * 0.002, Math.sin(angle) * radius);
    piece.rotation.set(0.6, angle, i * 0.4);
    food.dish.add(piece);
    return piece;
  });
  bowl.position.set(0.36, 0, 0.24);
  bowl.visible = false;
  scene.add(bowl);
  // 물그릇: 늘 물이 차 있다
  const water = makeFeeder('#4f6c9a');
  const surface = new THREE.Mesh(
    new THREE.CircleGeometry(0.0575, 40),
    new THREE.MeshStandardMaterial({ color: '#7fb4d6', roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.72 }),
  );
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = WATER_HEIGHT;
  water.dish.add(surface);
  const waterBowl = water.root;
  waterBowl.position.set(0.19, 0, 0.3);
  waterBowl.visible = false;
  scene.add(waterBowl);
  const { yarn, box } = createPlayProps(scene);

  const goal = new THREE.Vector3(), delta = new THREE.Vector3(), direction = new THREE.Vector3();
  const bitePoint = new THREE.Vector3();
  const frameStart = new THREE.Vector3(), boxEntry = new THREE.Vector3(), toyVelocity = new THREE.Vector3();
  const jumpFrom = new THREE.Vector3(), jumpTo = new THREE.Vector3();
  let rig: Cat['rest'] | undefined;
  let foodReach = 0, waterReach = 0;
  let portions = 0;
  let active = false;
  let state: Activity = 'rest';
  let animation: AnimMode = 'idle';
  let queue: Step[] = [];
  let current: Step = step('idle', 2.5, '주변을 살피는 중');
  let stepTime = 0, remaining = 0, biteTime = 0, bites = 0;
  let travel = 0;
  let actionTime = 0, toyHits = 0, playGoal = 3;
  let struck = false;
  let jumpAfter: Activity = 'rest';
  let pending: Request | null = null;
  let hasToy = false, hasBox = false;
  let boxSleep = false;
  let lastBeg = -Infinity, clock = 0;
  let scale = 1;
  // 욕구 (0~1): 시간이 지나며 배고파지고, 졸려지고, 놀고 싶어진다
  const needs = { hunger: 0.3, energy: 0.8, play: 0.45, thirst: 0.25 };
  let drinkTime = 0;

  /** 밥·물을 먹을 때 입이 몸 앞 얼마나 먼 곳에 오는지 (그 자리에 그릇이 오도록 다가간다) */
  function measureReach() {
    const keep = cat.group.position.clone(), turn = cat.group.rotation.y;
    cat.group.position.set(0, 0, 0);
    cat.group.rotation.y = 0;
    cat.group.updateMatrixWorld(true);
    animateCat(cat, 'eat', 0, 1, false);
    foodReach = cat.group.worldToLocal(eatingMouth(cat, bitePoint)).z;
    animateCat(cat, 'drink', 0, 1, false);
    waterReach = cat.group.worldToLocal(eatingMouth(cat, bitePoint)).z;
    cat.group.position.copy(keep);
    cat.group.rotation.y = turn;
  }

  function showFood() {
    kibble.forEach((piece, i) => { piece.visible = i < portions; });
  }

  function turn(heading: number, dt: number) {
    const diff = heading - cat.group.rotation.y;
    const angle = Math.atan2(Math.sin(diff), Math.cos(diff));
    cat.group.rotation.y += THREE.MathUtils.clamp(angle, -3.2 * dt, 3.2 * dt);
    return Math.abs(angle) < 0.14;
  }

  function startStep(next: Step) {
    current = next;
    animation = next.mode;
    remaining = next.time;
    stepTime = 0;
  }

  function rest(steps: Step[] = []) {
    state = 'rest';
    queue = steps;
    startStep(queue.shift() ?? choose());
  }

  /** 다음에 할 일을 욕구와 주변 물건을 보고 고른다 */
  function choose(): Step {
    if (needs.hunger > 0.65 && portions > 0) {
      state = 'food';
      return step('idle', 0, '');
    }
    if (needs.thirst > 0.6) {
      state = 'water';
      return step('idle', 0, '');
    }
    if (needs.hunger > 0.8 && portions === 0 && clock - lastBeg > 45) {
      lastBeg = clock;
      queue.push(step('sit', 3, '밥그릇을 기다리는 중', { gaze: true }));
      return step('meow', 6.8, '밥 달라고 우는 중', { clock: true, gaze: true });
    }
    if (needs.energy < 0.3) {
      if (hasBox) {
        boxSleep = true;
        state = 'box';
        return step('idle', 0, '');
      }
      queue.push(...wakeUp());
      return step('curl', random(16, 24), '자는 중', { sleep: true });
    }
    if (needs.play > 0.7 && hasToy) {
      startPlay();
      return step('idle', 0, '');
    }
    const options: [number, () => Step][] = [
      [3, () => { wander(); return step('walk', 0, ''); }],
      [1.5, () => step('sit', random(5, 8), '앉아서 쉬는 중', { gaze: Math.random() < 0.4 })],
      [1, () => step('look', random(4, 6), '쳐다보는 중', { gaze: true })],
      [1.4, () => step('groom', random(5, 8), '그루밍 중')],
      [needs.energy < 0.55 ? 2 : 0.8, () => step('loaf', random(8, 13), '쉬는 중')],
      [0.4, () => step('scratch', 2.4, '뒷머리 긁는 중')],
      [1.2, () => step('idle', random(3, 5), '주변을 살피는 중')],
      [hasBox ? 0.7 : 0, () => { boxSleep = false; state = 'box'; return step('idle', 0, ''); }],
      [hasToy && needs.play > 0.4 ? 1 : 0, () => { startPlay(); return step('idle', 0, ''); }],
    ];
    const usable = options.filter(([w]) => w > 0);
    for (let tries = 0; tries < 4; tries++) {
      let pick = Math.random() * usable.reduce((sum, [w]) => sum + w, 0);
      const option = usable.find(([w]) => (pick -= w) <= 0) ?? usable[0];
      const next = option[1]();
      // 같은 동작을 연달아 하지 않는다 (돌아다니기와 물건 쪽으로 가기는 예외)
      if (state !== 'rest' || next.mode !== current.mode) return next;
    }
    return step('idle', 3, '주변을 살피는 중');
  }

  function wander() {
    const angle = Math.random() * Math.PI * 2;
    const radius = 0.25 + Math.random() * 0.32;
    goal.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    if (goal.distanceToSquared(bowl.position) < 0.18 ** 2 || goal.distanceToSquared(waterBowl.position) < 0.18 ** 2 || (hasBox && goal.distanceToSquared(box.position) < 0.30 ** 2)) {
      goal.set(0, 0, -radius);
    }
    state = 'wander';
  }

  function newPlay() {
    toyHits = 0;
    playGoal = 3 + Math.floor(Math.random() * 4);
  }
  function startPlay() {
    newPlay();
    state = 'toy';
  }

  function beginJump(destination: THREE.Vector3, next: Activity) {
    jumpFrom.copy(cat.group.position);
    jumpTo.copy(destination);
    jumpAfter = next;
    actionTime = 0;
    state = 'jump';
    animation = 'pounce';
  }

  function request(next: Request) {
    if (state === 'jump') {
      pending = next;
    } else if (state === 'boxed') {
      if (next === 'toy') newPlay();
      if (next !== 'box') beginJump(boxEntry, next);
    } else {
      if (next === 'toy') startPlay();
      else state = next;
      if (next === 'box') boxSleep = needs.energy < 0.3;
    }
  }

  function rollYarn(dt: number) {
    if (!hasToy || toyVelocity.lengthSq() < 0.0001) return;
    yarn.position.addScaledVector(toyVelocity, dt);
    yarn.rotateOnWorldAxis(direction.set(toyVelocity.z, 0, -toyVelocity.x).normalize(), toyVelocity.length() * dt / (0.032 * scale));
    toyVelocity.multiplyScalar(Math.exp(-ROLL_DAMPING * dt));
    if (yarn.position.x < YARN_MIN_X || yarn.position.x > YARN_MAX_X) {
      yarn.position.x = THREE.MathUtils.clamp(yarn.position.x, YARN_MIN_X, YARN_MAX_X);
      toyVelocity.x *= -0.55;
    }
    if (yarn.position.z < YARN_MIN_Z || yarn.position.z > YARN_MAX_Z) {
      yarn.position.z = THREE.MathUtils.clamp(yarn.position.z, YARN_MIN_Z, YARN_MAX_Z);
      toyVelocity.z *= -0.55;
    }
  }

  const yarnDistance = () => direction.subVectors(yarn.position, cat.group.position).setY(0).length();

  function playFrame(dt: number) {
    actionTime = Math.min(1, actionTime + dt / 0.72);
    if (!struck && actionTime >= 0.48) {
      struck = true;
      toyHits++;
      needs.play = Math.max(0, needs.play - 0.1);
      needs.energy = Math.max(0, needs.energy - 0.015);
      // 앞쪽으로, 매번 조금씩 다른 방향과 세기로 친다
      const angle = random(-0.75, 0.75), power = random(0.3, 0.52);
      toyVelocity.set(Math.sin(angle) * power, 0, Math.cos(angle) * power).applyQuaternion(cat.group.quaternion);
    }
    if (actionTime < 1) return;
    if (toyHits >= playGoal || needs.play < 0.1) {
      needs.play = Math.min(needs.play, 0.25);
      rest([step('sit', 2.5, '숨 고르는 중'), step('groom', random(4, 6), '그루밍 중')]);
      return;
    }
    const distance = yarnDistance();
    if (distance < 0.45 * scale) {
      // 가까우면 덮친다
      goal.copy(cat.group.position).addScaledVector(direction, Math.min(0.15 * scale, distance * 0.45) / Math.max(distance, 1e-6));
      beginJump(goal, 'toy');
    } else {
      state = 'toy';
    }
  }

  function jumpFrame(dt: number) {
    actionTime = Math.min(1, actionTime + dt / 0.57);
    const lift = 4 * actionTime * (1 - actionTime) * 0.14 * scale;
    cat.group.position.lerpVectors(jumpFrom, jumpTo, actionTime);
    cat.group.position.y += lift;
    if (actionTime < 1) return;
    state = jumpAfter;
    animation = 'idle';
    if (state === 'boxed') {
      startStep(boxSleep ? step('curl', random(18, 26), '박스에서 자는 중', { sleep: true }) : step('loaf', random(14, 22), '박스에서 식빵 굽는 중'));
    } else if (state === 'rest') {
      rest(queue);
    }
    if (pending) {
      const next = pending;
      pending = null;
      request(next);
    }
  }

  function updateNeeds(dt: number) {
    const sleeping = (state === 'rest' || state === 'boxed') && current.sleep;
    needs.hunger = Math.min(1, needs.hunger + dt / 300);
    if (state !== 'drink') needs.thirst = Math.min(1, needs.thirst + dt / 240);
    needs.energy = THREE.MathUtils.clamp(needs.energy + (sleeping ? dt / 22 : -dt / (state === 'toy' || state === 'bat' ? 110 : 260)), 0, 1);
    if (state !== 'toy' && state !== 'bat' && state !== 'stalk') needs.play = Math.min(1, needs.play + dt / 150);
  }

  /** 걷거나(멀면 달려서) goal 로 간다. 다 왔으면 true */
  function approach(dt: number, run = false) {
    direction.subVectors(goal, cat.group.position).setY(0);
    const distance = direction.length();
    if (distance < 0.006) {
      animation = 'idle';
      return true;
    }
    const aligned = turn(Math.atan2(direction.x, direction.z), dt);
    travel = aligned ? distance : 0;
    // 방향을 트는 동안에도 발을 옮긴다 (제자리에서 미끄러지듯 돌지 않게)
    animation = aligned && run && distance > 0.3 * scale ? 'run' : 'walk';
    return false;
  }

  /** 제자리에서 heading 쪽으로 돈다. 다 돌았으면 true */
  function face(heading: number, dt: number) {
    if (turn(heading, dt)) return true;
    animation = 'walk';
    return false;
  }

  return {
    get active() { return active; },
    get portions() { return portions; },
    get canFeed() { return portions < FULL_BOWL; },
    get raised() { return feeder.height > 0; },
    /** 그릇을 받침대에 올린다(서서 먹는다) / 바닥에 내린다 */
    setRaised(value: boolean) {
      feeder.height = value ? RAISED_HEIGHT : 0;
      food.setHeight(feeder.height);
      water.setHeight(feeder.height);
      measureReach();
      if (state === 'eat') state = 'food';
      if (state === 'drink') state = 'water';
    },
    get hasToy() { return hasToy; },
    get needs() { return needs; },
    /** 고양이가 카메라(사람)를 보는 중 */
    get gaze() { return (state === 'rest' || state === 'boxed') && !!current.gaze; },
    get animationTime() {
      if (animation === 'bat' || animation === 'pounce') return actionTime;
      if (state === 'stalk') return stepTime + 1.9; // 엉덩이 흔들기가 곧바로 시작되는 위상
      return current.clock && animation === current.mode ? stepTime : undefined;
    },
    get mood() {
      if (needs.energy < 0.3) return '졸려요';
      if (needs.hunger > 0.65) return '배고파요';
      if (needs.thirst > 0.7) return '목말라요';
      if (needs.play > 0.7) return '놀고 싶어요';
      return '기분 좋아요';
    },
    get label() {
      if (state === 'food') return '밥그릇으로 가는 중';
      if (state === 'toy') return '실타래로 가는 중';
      if (state === 'stalk') return '실타래를 노리는 중';
      if (state === 'bat') return '실타래로 노는 중';
      if (state === 'box') return '박스로 가는 중';
      if (state === 'jump') return '뛰어오르는 중';
      if (state === 'eat') return '밥 먹는 중';
      if (state === 'water') return '물그릇으로 가는 중';
      if (state === 'drink') return '물 마시는 중';
      if (state === 'wander') return '돌아다니는 중';
      return current.label;
    },
    setActive(value: boolean) {
      active = bowl.visible = waterBowl.visible = value;
      yarn.visible = value && hasToy;
      box.visible = value && hasBox;
      pending = null;
      travel = 0;
      if (value) {
        queue = [];
        state = 'rest';
        startStep(step('idle', 2.5, '주변을 살피는 중'));
        if (portions && needs.hunger > 0.4) state = 'food';
        showFood();
      } else {
        cat.group.position.set(0, 0, 0);
        cat.group.rotation.y = 0;
      }
    },
    feed() {
      if (!active || portions === FULL_BOWL) return;
      portions = FULL_BOWL;
      if (state !== 'eat') request('food');
      showFood();
    },
    giveToy() {
      if (!active) return;
      if (!hasToy) {
        yarn.position.set(0.16, 0.032 * scale, -0.22);
        yarn.visible = hasToy = true;
      }
      needs.play = Math.max(needs.play, 0.6);
      request('toy');
    },
    /** 바닥의 한 점으로 실타래를 굴린다 (그 근처에서 멈춘다) */
    throwToy(point: THREE.Vector3) {
      if (!active) return;
      if (!hasToy) {
        yarn.position.copy(cat.group.position).setY(0.032 * scale);
        yarn.visible = hasToy = true;
      }
      const x = THREE.MathUtils.clamp(point.x, YARN_MIN_X, YARN_MAX_X);
      const z = THREE.MathUtils.clamp(point.z, YARN_MIN_Z, YARN_MAX_Z);
      toyVelocity.set(x - yarn.position.x, 0, z - yarn.position.z).multiplyScalar(ROLL_DAMPING);
      needs.play = Math.max(needs.play, 0.85);
      if (state !== 'stalk' && state !== 'bat') request('toy');
    },
    giveBox() {
      if (!active) return;
      box.visible = hasBox = true;
      request('box');
    },
    beforeFrame(dt: number): AnimMode {
      frameStart.copy(cat.group.position);
      if (cat.rest !== rig) {
        rig = cat.rest;
        measureReach();
        scale = cat.proportions.scale;
        bowl.scale.setScalar(scale);
        waterBowl.scale.setScalar(scale);
        box.scale.setScalar(scale);
        boxEntry.copy(box.position).add(direction.set(0, 0, -0.33 * scale));
        yarn.scale.setScalar(scale);
        yarn.position.y = 0.032 * scale;
        if (state === 'eat') state = 'food';
        if (state === 'drink') state = 'water';
      }
      clock += dt;
      stepTime += dt;
      travel = 0;
      updateNeeds(dt);
      rollYarn(dt);
      if (state === 'jump') {
        jumpFrame(dt);
        return animation;
      }
      if (state === 'bat') {
        playFrame(dt);
        return animation;
      }
      if (state === 'boxed') {
        remaining -= dt;
        const rested = current.sleep ? needs.energy > 0.97 && remaining < 0 : remaining < 0;
        if (rested) beginJump(boxEntry, 'rest');
        if (rested && current.sleep) queue = wakeUp();
        return animation;
      }
      if (state === 'eat') {
        biteTime -= dt;
        if (biteTime <= 0) {
          portions--;
          bites++;
          needs.hunger = Math.max(0, needs.hunger - 0.11);
          showFood();
          biteTime += BITE_TIME;
          // 배가 차면 남기고 떠난다 (적어도 두 입은 먹는다)
          if (portions === 0 || (bites >= 2 && needs.hunger < 0.04)) rest([step('groom', random(4, 6), '그루밍 중')]);
        }
        return animation;
      }
      if (state === 'drink') {
        drinkTime -= dt;
        needs.thirst = Math.max(0, needs.thirst - dt * 0.16);
        if (drinkTime <= 0 || needs.thirst <= 0) rest();
        return animation;
      }
      if (state === 'stalk') {
        remaining -= dt;
        animation = 'crouch';
        if (yarnDistance() > 0.32 * scale) state = 'toy'; // 굴러가 버렸다
        else if (remaining <= 0) {
          state = 'bat';
          animation = 'bat';
          actionTime = 0;
          struck = false;
        }
        return animation;
      }
      if (state === 'rest') {
        remaining -= dt;
        if (remaining > 0) return animation;
        startStep(queue.shift() ?? choose());
        if (state === 'rest') return animation;
      }
      if (state === 'wander') {
        if (approach(dt)) rest();
        return animation;
      }
      if (state === 'food') {
        goal.copy(bowl.position).setY(0).addScaledVector(direction.set(0, 0, -1), foodReach);
        if (approach(dt, true) && face(0, dt)) {
          state = 'eat';
          cat.group.rotation.y = 0;
          animation = 'eat';
          biteTime = BITE_TIME;
          bites = 0;
        }
        return animation;
      }
      if (state === 'water') {
        goal.copy(waterBowl.position).setY(0).addScaledVector(direction.set(0, 0, -1), waterReach);
        if (approach(dt, true) && face(0, dt)) {
          state = 'drink';
          cat.group.rotation.y = 0;
          animation = 'drink';
          drinkTime = random(4, 6.5);
        }
        return animation;
      }
      if (state === 'box') {
        goal.copy(boxEntry);
        if (approach(dt) && face(0, dt)) beginJump(goal.copy(box.position).setY(0.012 * scale), 'boxed');
        return animation;
      }
      if (state === 'toy') {
        const moving = toyVelocity.lengthSq() > 0.0004;
        const near = !moving && yarnDistance() < 0.25 * scale;
        direction.subVectors(yarn.position, cat.group.position).setY(0);
        goal.copy(yarn.position).setY(0).addScaledVector(direction.normalize(), -0.21 * scale);
        if (near || approach(dt, true)) {
          travel = 0;
          animation = 'idle';
          direction.subVectors(yarn.position, cat.group.position);
          if (face(Math.atan2(direction.x, direction.z), dt) && !moving) {
            state = 'stalk';
            animation = 'crouch';
            remaining = random(0.7, 1.6);
            stepTime = 0;
          }
        }
        return animation;
      }
      return animation;
    },
    afterPose(dt: number) {
      if (travel > 0 && gait.speed > 0) {
        cat.group.position.addScaledVector(direction, Math.min(travel, gait.speed * dt) / travel);
      }
      return delta.subVectors(cat.group.position, frameStart).setY(0);
    },
  };
}
