import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Cat } from './cat/Cat';
import { headLayout, lerp, TAIL_BONES } from './cat/rig';
import { tune } from './cat/tune';

type Region = 'head' | 'back' | 'tail' | 'leg';
const segments: [Region, string, string, number][] = [
  ['head', 'neck2', 'head', 0.025],
  ['back', 'hips', 'spine2', 0.063],
  ['back', 'spine2', 'chest', 0.066],
  ['back', 'chest', 'neck2', 0.045],
];
for (const side of ['.L', '.R']) {
  segments.push(
    ['leg', 'upperArm' + side, 'frontPaw' + side, 0.022],
    ['leg', 'thigh' + side, 'hock' + side, 0.029],
    ['leg', 'hock' + side, 'hindPaw' + side, 0.018],
  );
}
for (let i = 1; i <= TAIL_BONES; i++) {
  segments.push(['tail', `tail${i}`, `tail${Math.min(i + 1, TAIL_BONES)}`, 0.021 - i * 0.0012]);
}

export function createPetting(cat: Cat, camera: THREE.Camera, controls: OrbitControls, canvas: HTMLCanvasElement) {
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const start = new THREE.Vector3(), end = new THREE.Vector3();
  const rayPoint = new THREE.Vector3(), axisPoint = new THREE.Vector3();
  const hit = new THREE.Vector3(), localHit = new THREE.Vector3();
  const lastHit = new THREE.Vector3(), dragDirection = new THREE.Vector3();
  const towardHand = new THREE.Vector3();
  const ellipsoidRay = new THREE.Ray(), ellipsoidToWorld = new THREE.Matrix4(), worldToEllipsoid = new THREE.Matrix4();
  const ellipsoid = new THREE.Sphere(new THREE.Vector3(), 1);
  const sample = new THREE.Vector3();
  const triangle = new THREE.Triangle();
  let tailNear = false;
  let pickedMesh: THREE.SkinnedMesh | null = null;
  const earVertices = new Map<number, THREE.Vector3>();
  const uniforms = cat.material.userData.uniforms;
  const contact = uniforms.uPetContact.value as THREE.Vector4;
  const trail = uniforms.uPetTrail.value as THREE.Vector4;
  const direction = uniforms.uPetDirection.value as THREE.Vector3;
  const trailDirection = uniforms.uPetTrailDirection.value as THREE.Vector3;
  let enabled = false;
  let pointerId: number | null = null;
  let hasPointer = false;
  let wasTouching = false;
  let comfort = 0;
  let tailAvoidance = 0;
  let audio: AudioContext | undefined;
  let volume: GainNode | undefined;

  function startAudio() {
    if (!window.AudioContext) return;
    try {
      if (!audio) {
        audio = new AudioContext();
        volume = audio.createGain();
        volume.gain.value = 0;
        const bass = audio.createOscillator();
        bass.type = 'triangle';
        bass.frequency.value = 48;
        const pulse = audio.createOscillator();
        pulse.frequency.value = 24;
        const depth = audio.createGain();
        depth.gain.value = 0.47;
        const envelope = audio.createGain();
        envelope.gain.value = 0.5;
        pulse.connect(depth).connect(envelope.gain);
        bass.connect(envelope).connect(volume).connect(audio.destination);
        bass.start();
        pulse.start();
      }
      if (audio.state === 'suspended') void audio.resume().catch(() => {});
    } catch {
      // Web Audio를 쓸 수 없는 환경에서도 털과 표정은 반응한다.
    }
  }

  function track(event: PointerEvent) {
    const bounds = canvas.getBoundingClientRect();
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, 1 - (event.clientY - bounds.top) / bounds.height * 2);
    hasPointer = true;
  }

  function pick(): Region | null {
    tailNear = false;
    if (!hasPointer || !cat.group.visible) return null;
    ray.setFromCamera(pointer, camera);
    cat.group.updateMatrixWorld(true);
    let nearest = Infinity;
    let region: Region | null = null;
    const P = cat.proportions;
    const scale = P.scale;
    for (const [kind, a, b, radius] of segments) {
      cat.bones[a].getWorldPosition(start);
      cat.bones[b].getWorldPosition(end);
      if (a === b && kind === 'tail') cat.bones[a].localToWorld(end.copy(cat.rest[a]));
      const t = kind === 'tail' ? (Number(a.slice(4)) - 0.5) / TAIL_BONES : 0;
      const r = scale * (kind === 'tail' ? 0.0155 * P.tailThick * lerp(1.32, 0.6, Math.pow(t, 0.7)) + P.fluff * 1.8
        : kind === 'back' ? radius * P.girth : kind === 'leg' ? radius * P.limb : radius);
      const distanceSq = start.equals(end)
        ? ray.ray.closestPointToPoint(start, rayPoint).distanceToSquared(axisPoint.copy(start))
        : ray.ray.distanceSqToSegment(start, end, rayPoint, axisPoint);
      if (kind === 'tail' && distanceSq <= (r + 0.012 * scale) ** 2 && rayPoint.distanceTo(ray.ray.origin) < nearest) {
        tailNear = true;
        towardHand.copy(rayPoint);
      }
      if (distanceSq > r * r) continue;
      const depth = rayPoint.distanceTo(ray.ray.origin) - Math.sqrt(r * r - distanceSq);
      if (depth >= nearest || depth < 0) continue;
      nearest = depth;
      region = kind;
    }
    const head = cat.bones.head;
    const layout = headLayout(P, [0, 0, 0]);
    const hs = P.headScale * scale;
    const hitEllipsoid = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
      ellipsoidToWorld.makeScale(rx * hs, ry * hs, rz * hs).setPosition(x * hs, y * hs, z * hs).premultiply(head.matrixWorld);
      ellipsoidRay.copy(ray.ray).applyMatrix4(worldToEllipsoid.copy(ellipsoidToWorld).invert());
      if (!ellipsoidRay.intersectSphere(ellipsoid, sample)) return;
      const depth = sample.applyMatrix4(ellipsoidToWorld).distanceTo(ray.ray.origin);
      if (depth < nearest) { nearest = depth; region = 'head'; }
    };
    hitEllipsoid(0, 0.01, 0.04, layout.crx, 0.04 * tune.headH, 0.04 * tune.headL);
    hitEllipsoid(0, -0.016 + tune.muzzleY, 0.082 + P.muzzle + tune.muzzleZ, 0.017 * tune.muzzleW, 0.012, 0.015);
    const mesh = cat.mesh;
    if (mesh && ray.ray.distanceSqToPoint(head.getWorldPosition(sample)) < (0.16 * hs) ** 2) {
      const indices = mesh.geometry.index!;
      const first = Number(mesh.geometry.userData.earIndexStart);
      if (mesh !== pickedMesh) {
        earVertices.clear();
        pickedMesh = mesh;
        for (let i = first; i < indices.count; i++) {
          const key = indices.getX(i);
          if (!earVertices.has(key)) earVertices.set(key, new THREE.Vector3());
        }
      }
      for (const [index, position] of earVertices) mesh.getVertexPosition(index, position).applyMatrix4(mesh.matrixWorld);
      for (let i = first; i < indices.count; i += 3) {
        triangle.a.copy(earVertices.get(indices.getX(i))!);
        triangle.b.copy(earVertices.get(indices.getX(i + 1))!);
        triangle.c.copy(earVertices.get(indices.getX(i + 2))!);
        if (!ray.ray.intersectTriangle(triangle.a, triangle.b, triangle.c, false, sample)) continue;
        const depth = sample.distanceTo(ray.ray.origin);
        if (depth < nearest) { nearest = depth; region = 'head'; }
      }
    }
    if (region) ray.ray.at(nearest, hit);
    return region;
  }

  function release(event?: PointerEvent) {
    if (pointerId === null || (event && event.pointerId !== pointerId)) return;
    const id = pointerId;
    pointerId = null;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    if (!event || event.pointerType !== 'mouse' || event.type === 'pointercancel') hasPointer = false;
    controls.enabled = true;
    if (volume && audio) volume.gain.setTargetAtTime(0, audio.currentTime, 0.08);
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (!enabled || !event.isPrimary || event.button !== 0) return;
    track(event);
    if (!pick()) return;
    controls.enabled = false;
    pointerId = event.pointerId;
    canvas.setPointerCapture(pointerId);
    startAudio();
  }, { capture: true });
  canvas.addEventListener('pointermove', (event) => {
    if (enabled && event.isPrimary && (pointerId === event.pointerId || event.buttons === 0)) track(event);
  });
  canvas.addEventListener('pointerleave', () => {
    if (pointerId === null) hasPointer = false;
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(event, release);
  }
  window.addEventListener('blur', () => {
    release();
    hasPointer = false;
  });

  return {
    setEnabled(value: boolean) {
      enabled = value;
      canvas.style.cursor = enabled ? 'grab' : '';
      if (!enabled) {
        release();
        hasPointer = false;
      }
    },
    update(dt: number, manualBlink: number) {
      const region = enabled ? pick() : null;
      const touching = pointerId !== null && region !== null && region !== 'tail';
      const happy = touching && region === 'head';
      comfort = THREE.MathUtils.damp(comfort, happy ? 1 : 0, happy ? 4 : 2.5, dt);
      if (volume && audio) volume.gain.setTargetAtTime(happy ? comfort * 0.12 : 0, audio.currentTime, 0.08);
      if (comfort > 0.001) {
        cat.setBlink(Math.max(manualBlink, Number(uniforms.uBlink.value), comfort));
        cat.bones.head.rotateX(-0.1 * comfort);
      }
      let avoid = 0;
      if (region === 'tail' || (!region && tailNear)) {
        if (region === 'tail') towardHand.copy(hit);
        cat.bones.hips.worldToLocal(towardHand);
        avoid = towardHand.x >= 0 ? 1 : -1;
      }
      tailAvoidance = THREE.MathUtils.damp(tailAvoidance, avoid, avoid ? 12 : 4, dt);
      if (Math.abs(tailAvoidance) > 0.001) {
        for (let i = 1; i <= TAIL_BONES; i++) cat.bones[`tail${i}`].rotateY(tailAvoidance * 0.17);
      }

      trail.w *= Math.exp(-dt * 3);
      if (touching && cat.mesh) {
        cat.mesh.worldToLocal(localHit.copy(hit));
        const distance = localHit.distanceTo(lastHit);
        if (!wasTouching) {
          direction.set(0, -0.3, -1).normalize();
          lastHit.copy(localHit);
        } else if (distance > 0.003 * cat.proportions.scale) {
          dragDirection.subVectors(localHit, lastHit).normalize();
          direction.lerp(dragDirection, 0.45).normalize();
          if (distance > 0.012 * cat.proportions.scale) {
            trail.copy(contact);
            trailDirection.copy(direction);
            lastHit.copy(localHit);
          }
        }
        contact.set(localHit.x, localHit.y, localHit.z, THREE.MathUtils.damp(wasTouching ? contact.w : 0, 1, 12, dt));
      } else {
        contact.w *= Math.exp(-dt * 4);
      }
      wasTouching = touching;
    },
  };
}
