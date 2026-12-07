import * as THREE from 'three';
import type { Cat } from './cat/Cat';
import { animateCat, eatingMouth, FOOD_HEIGHT, gait, type AnimMode } from './cat/animation';
import { createPlayProps } from './playProps';

const FULL_BOWL = 12;
const BITE_TIME = 0.52;
const ACTIVITIES: readonly AnimMode[] = ['idle', 'groom', 'idle', 'loaf', 'idle', 'curl'];
const LABELS: Partial<Record<AnimMode, string>> = {
  idle: '주변을 살피는 중', walk: '돌아다니는 중', groom: '그루밍 중',
  loaf: '쉬는 중', curl: '자는 중', eat: '밥 먹는 중',
};
type Activity = 'rest' | 'wander' | 'food' | 'eat' | 'toy' | 'bat' | 'box' | 'boxed' | 'jump';
type Request = 'food' | 'toy' | 'box';

export function createRoaming(cat: Cat, scene: THREE.Scene) {
  const bowl = new THREE.Group();
  const ceramic = new THREE.MeshStandardMaterial({ color: '#467d70', roughness: 0.38, side: THREE.DoubleSide });
  const profile = [[0, 0.002], [0.047, 0.002], [0.061, 0.031], [0.060, FOOD_HEIGHT],
    [0.055, FOOD_HEIGHT], [0.043, 0.012], [0, 0.012]].map(([x, y]) => new THREE.Vector2(x, y));
  const dish = new THREE.Mesh(new THREE.LatheGeometry(profile, 40), ceramic);
  dish.castShadow = true;
  dish.receiveShadow = true;
  bowl.add(dish);
  const kibbleGeometry = new THREE.IcosahedronGeometry(0.008, 0);
  const kibbleMaterial = new THREE.MeshStandardMaterial({ color: '#8c512e', roughness: 0.82 });
  const kibble = Array.from({ length: FULL_BOWL }, (_, i) => {
    const piece = new THREE.Mesh(kibbleGeometry, kibbleMaterial);
    const angle = i * 2.4, radius = 0.01 * Math.sqrt(i);
    piece.position.set(Math.cos(angle) * radius, 0.023 + (i % 3) * 0.002, Math.sin(angle) * radius);
    piece.rotation.set(0.6, angle, i * 0.4);
    bowl.add(piece);
    return piece;
  });
  bowl.position.set(0.36, 0, 0.24);
  bowl.visible = false;
  scene.add(bowl);
  const { yarn, box } = createPlayProps(scene);

  const goal = new THREE.Vector3(), delta = new THREE.Vector3(), direction = new THREE.Vector3();
  const bitePoint = new THREE.Vector3();
  const frameStart = new THREE.Vector3(), boxEntry = new THREE.Vector3(), toyVelocity = new THREE.Vector3();
  const jumpFrom = new THREE.Vector3(), jumpTo = new THREE.Vector3();
  let rig: Cat['rest'] | undefined;
  let foodReach = 0;
  let portions = 0;
  let active = false;
  let state: Activity = 'rest';
  let animation: AnimMode = 'idle';
  let activity = 0, remaining = 0, biteTime = 0;
  let travel = 0;
  let actionTime = 0, toyHits = 0;
  let struck = false;
  let jumpAfter: Activity = 'rest';
  let pending: Request | null = null;
  let hasToy = false, hasBox = false;
  let scale = 1;

  function showFood() {
    kibble.forEach((piece, i) => { piece.visible = i < portions; });
  }

  function turn(heading: number, dt: number) {
    const diff = heading - cat.group.rotation.y;
    const angle = Math.atan2(Math.sin(diff), Math.cos(diff));
    cat.group.rotation.y += THREE.MathUtils.clamp(angle, -3.2 * dt, 3.2 * dt);
    return Math.abs(angle) < 0.14;
  }

  function rest() {
    state = 'rest';
    animation = ACTIVITIES[activity++ % ACTIVITIES.length];
    remaining = animation === 'curl' ? 13 : animation === 'idle' ? 3 : 7;
  }

  function wander() {
    const angle = Math.random() * Math.PI * 2;
    const radius = 0.38 + Math.random() * 0.19;
    goal.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    if (goal.distanceToSquared(bowl.position) < 0.18 ** 2 || (hasBox && goal.distanceToSquared(box.position) < 0.30 ** 2)) {
      goal.set(0, 0, -radius);
    }
    state = 'wander';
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
      if (next !== 'box') beginJump(boxEntry, next);
    } else {
      state = next;
    }
  }

  function rollYarn(dt: number) {
    if (!hasToy || toyVelocity.lengthSq() < 0.0001) return;
    yarn.position.addScaledVector(toyVelocity, dt);
    yarn.rotateOnWorldAxis(direction.set(toyVelocity.z, 0, -toyVelocity.x).normalize(), toyVelocity.length() * dt / (0.032 * scale));
    toyVelocity.multiplyScalar(Math.exp(-3.1 * dt));
    if (yarn.position.x < -0.2 || yarn.position.x > 0.54) {
      yarn.position.x = THREE.MathUtils.clamp(yarn.position.x, -0.2, 0.54);
      toyVelocity.x *= -0.55;
    }
    if (yarn.position.z < -0.41 || yarn.position.z > 0.43) {
      yarn.position.z = THREE.MathUtils.clamp(yarn.position.z, -0.41, 0.43);
      toyVelocity.z *= -0.55;
    }
  }

  function playFrame(dt: number) {
    actionTime = Math.min(1, actionTime + dt / 0.72);
    if (!struck && actionTime >= 0.48) {
      struck = true;
      toyHits++;
      toyVelocity.set(0.16 * (toyHits === 1 ? 1 : -1), 0, 0.43).applyQuaternion(cat.group.quaternion);
    }
    if (actionTime < 1) return;
    if (toyHits >= 2) {
      rest();
      return;
    }
    direction.subVectors(yarn.position, cat.group.position).setY(0);
    goal.copy(cat.group.position).addScaledVector(direction, Math.min(0.15 * scale, direction.length() * 0.45) / Math.max(direction.length(), 1e-6));
    beginJump(goal, 'toy');
  }

  function jumpFrame(dt: number) {
    actionTime = Math.min(1, actionTime + dt / 0.57);
    const lift = 4 * actionTime * (1 - actionTime) * 0.14 * scale;
    cat.group.position.lerpVectors(jumpFrom, jumpTo, actionTime);
    cat.group.position.y += lift;
    if (actionTime < 1) return;
    state = jumpAfter;
    animation = state === 'boxed' ? 'loaf' : 'idle';
    if (pending) {
      const next = pending;
      pending = null;
      request(next);
    }
  }

  return {
    get active() { return active; },
    get portions() { return portions; },
    get canFeed() { return portions < FULL_BOWL; },
    get animationTime() { return animation === 'bat' || animation === 'pounce' ? actionTime : undefined; },
    get label() {
      if (state === 'food') return '밥그릇으로 가는 중';
      if (state === 'toy') return '실타래로 가는 중';
      if (state === 'bat') return '실타래로 노는 중';
      if (state === 'box') return '박스로 가는 중';
      if (state === 'boxed') return '박스에서 식빵 굽는 중';
      if (state === 'jump') return '뛰어오르는 중';
      return LABELS[animation] ?? '';
    },
    setActive(value: boolean) {
      active = bowl.visible = value;
      yarn.visible = value && hasToy;
      box.visible = value && hasBox;
      pending = null;
      travel = 0;
      if (value) {
        animation = 'idle';
        state = portions ? 'food' : 'rest';
        remaining = 2.5;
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
      toyHits = 0;
      request('toy');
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
        animateCat(cat, 'eat', 0, 1, false);
        foodReach = cat.group.worldToLocal(eatingMouth(cat, bitePoint)).z;
        scale = cat.proportions.scale;
        bowl.scale.setScalar(scale);
        box.scale.setScalar(scale);
        boxEntry.copy(box.position).add(direction.set(0, 0, -0.33 * scale));
        yarn.scale.setScalar(scale);
        yarn.position.y = 0.032 * scale;
        if (state === 'eat') state = 'food';
      }
      travel = 0;
      rollYarn(dt);
      if (state === 'jump') {
        jumpFrame(dt);
        return animation;
      }
      if (state === 'bat') {
        playFrame(dt);
        return animation;
      }
      if (state === 'boxed') return animation;
      if (state === 'eat') {
        biteTime -= dt;
        if (biteTime <= 0) {
          portions--;
          showFood();
          biteTime += BITE_TIME;
          if (portions === 0) rest();
        }
        return animation;
      }
      if (state === 'rest') {
        remaining -= dt;
        if (remaining > 0) return animation;
        wander();
      }
      if (state === 'food') goal.copy(bowl.position).addScaledVector(direction.set(0, 0, -1), foodReach);
      if (state === 'box') goal.copy(boxEntry);
      if (state === 'toy') {
        direction.subVectors(yarn.position, cat.group.position).setY(0);
        goal.copy(yarn.position).setY(0).addScaledVector(direction.normalize(), -0.21 * scale);
      }
      direction.subVectors(goal, cat.group.position);
      const distance = direction.length();
      if (distance < 0.006) {
        if (state === 'wander') rest();
        else if (state === 'toy') {
          direction.subVectors(yarn.position, cat.group.position);
          if (turn(Math.atan2(direction.x, direction.z), dt)) {
            state = 'bat';
            animation = 'bat';
            actionTime = 0;
            struck = false;
          } else animation = 'idle';
        } else if (state === 'box') {
          if (turn(0, dt)) beginJump(goal.copy(box.position).setY(0.012 * scale), 'boxed');
          else animation = 'idle';
        }
        else if (turn(0, dt)) {
          state = 'eat';
          cat.group.rotation.y = 0;
          animation = 'eat';
          biteTime = BITE_TIME;
        } else animation = 'idle';
      } else {
        const aligned = turn(Math.atan2(direction.x, direction.z), dt);
        travel = aligned ? distance : 0;
        animation = aligned ? 'walk' : 'idle';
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
