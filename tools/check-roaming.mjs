import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { createServer } from 'vite';

const vite = await createServer({
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true },
  appType: 'custom',
});

try {
  const { Cat } = await vite.ssrLoadModule('/src/cat/Cat.ts');
  const { defaultGenome } = await vite.ssrLoadModule('/src/cat/genome.ts');
  const { animateCat } = await vite.ssrLoadModule('/src/cat/animation.ts');
  const { createRoaming } = await vite.ssrLoadModule('/src/roaming.ts');
  for (const [name, age, shortLegs] of [['adult', 1, false], ['kitten', 0, false], ['short legs', 1, true]]) {
    const cat = new Cat({ ...defaultGenome(), shortLegs }, age);
    for (const mode of ['curl', 'scratch', 'groinGroom', 'hairball']) {
      for (let i = 0; i < 10; i++) {
        animateCat(cat, mode, i / 11, 1, true);
        for (const bone of Object.values(cat.bones)) assert.ok(bone.quaternion.toArray().every(Number.isFinite), mode);
      }
    }
    const roam = createRoaming(cat, new Scene());
    roam.setActive(true);
    const seen = new Set();
    let maximumHeight = 0;
    let time = 0;
    function run(until) {
      for (let i = 0; i < 2000; i++) {
        time += 0.05;
        const mode = roam.beforeFrame(0.05);
        animateCat(cat, mode, roam.animationTime ?? time, 0.75, true);
        roam.afterPose(0.05);
        seen.add(roam.label);
        maximumHeight = Math.max(maximumHeight, cat.group.position.y);
        if (until()) return;
      }
      assert.fail(`${name}: ${roam.label} after ${[...seen].join(', ')}`);
    }
    roam.giveToy();
    run(() => seen.has('실타래를 노리는 중') && seen.has('실타래로 노는 중') && (roam.label === '숨 고르는 중' || roam.label === '그루밍 중'));
    if (seen.has('뛰어오르는 중')) assert.ok(maximumHeight > 0.025);
    roam.throwToy(new Vector3(0.4, 0, -0.3));
    run(() => roam.label === '실타래로 가는 중');
    run(() => roam.label === '실타래를 노리는 중');
    roam.giveBox();
    run(() => roam.label === '박스에서 식빵 굽는 중');
    assert.ok(cat.group.position.distanceTo(new Vector3(-0.35, 0.012 * cat.proportions.scale, 0.22)) < 0.001);
    roam.feed();
    run(() => seen.has('밥 먹는 중') && roam.label !== '밥 먹는 중' && roam.label !== '밥그릇으로 가는 중' && roam.label !== '뛰어오르는 중');
    assert.ok(roam.portions < 12, 'ate something');
    roam.needs.energy = 0.2;
    run(() => roam.label === '박스에서 자는 중' || roam.label === '자는 중');
    run(() => roam.label === '하품하는 중');
    roam.needs.hunger = 0.9;
    run(() => roam.label === '밥 먹는 중');
    // 목이 마르면 물그릇으로 가서 마시고, 다 마시면 다른 일을 한다
    roam.needs.thirst = 0.9;
    run(() => roam.label === '물 마시는 중');
    run(() => roam.label !== '물 마시는 중');
    assert.ok(roam.needs.thirst < 0.5, 'drank');
    // 그릇을 받침대에 올리면 서서 먹는다 (다시 그릇 앞으로 간다)
    roam.feed();
    roam.setRaised(true);
    roam.needs.hunger = 0.9;
    run(() => roam.label === '밥 먹는 중');
    roam.setRaised(false);
    // 자세가 바뀔 때 섞어도 본 값이 깨지지 않는다
    for (const [i, mode] of ['idle', 'sleep', 'walk', 'stretch', 'idle'].entries()) {
      for (let k = 0; k < 8; k++) {
        animateCat(cat, mode, i + k * 0.1, 1, true, null, 0.1);
        for (const bone of Object.values(cat.bones)) assert.ok(bone.quaternion.toArray().every(Number.isFinite), 'blend ' + mode);
      }
    }
    roam.setActive(false);
    assert.equal(cat.group.position.lengthSq(), 0);
    cat.dispose();
    console.log(`${name}: ${[...seen].join(', ')}`);
  }
} finally {
  await vite.close();
}
