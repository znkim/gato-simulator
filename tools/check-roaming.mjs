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
      for (let i = 0; i < 600; i++) {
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
    run(() => seen.has('실타래로 노는 중') && seen.has('뛰어오르는 중') && roam.label === '주변을 살피는 중');
    assert.ok(maximumHeight > 0.025);
    roam.giveBox();
    run(() => roam.label === '박스에서 식빵 굽는 중');
    assert.ok(cat.group.position.distanceTo(new Vector3(-0.35, 0.012 * cat.proportions.scale, 0.22)) < 0.001);
    roam.feed();
    run(() => roam.portions === 0);
    assert.ok(seen.has('밥 먹는 중'));
    roam.setActive(false);
    assert.equal(cat.group.position.lengthSq(), 0);
    cat.dispose();
    console.log(`${name}: played, jumped, loafed in the box, and left to eat`);
  }
} finally {
  await vite.close();
}
