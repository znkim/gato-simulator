import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createServer } from 'vite';

const vite = await createServer({
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true },
  appType: 'custom',
});
const paws = ['hindPaw.L', 'frontPaw.L', 'hindPaw.R', 'frontPaw.R'];
const shapes = [
  ['adult', 1, {}],
  ['kitten', 0, {}],
  ['short legs', 1, { shortLegs: true, legLength: 0 }],
  ['heavy adult', 1, { build: 1, weight: 1 }],
];

try {
  const { Cat } = await vite.ssrLoadModule('/src/cat/Cat.ts');
  const { defaultGenome } = await vite.ssrLoadModule('/src/cat/genome.ts');
  const { PAW_H } = await vite.ssrLoadModule('/src/cat/rig.ts');
  const { animateCat, gait } = await vite.ssrLoadModule('/src/cat/animation.ts');
  for (const [shape, age, overrides] of shapes) {
    const cat = new Cat({ ...defaultGenome(), ...overrides }, age);
    const samples = 96, step = 1 / (samples * 1.05);
    for (const pose of ['sit', 'loaf', 'walk']) {
      let gap = 0, slide = 0, penetration = 0;
      const previous = [];
      for (let i = 0; i < (pose === 'walk' ? samples : 1); i++) {
        animateCat(cat, pose, i * step, 1, pose === 'walk');
        for (const [j, paw] of paws.entries()) {
          const position = cat.bones[paw].getWorldPosition(new Vector3());
          const height = position.y - PAW_H * cat.proportions.scale;
          if (pose === 'walk' && !gait.down[j]) {
            penetration = Math.max(penetration, -height);
            previous[j] = undefined;
            continue;
          }
          gap = Math.max(gap, Math.abs(height));
          if (previous[j]) slide = Math.max(slide, Math.abs(position.z - previous[j].z + gait.speed * step));
          previous[j] = position;
        }
      }
      console.log(`${shape} / ${pose}: gap ${(gap * 1000).toFixed(1)} mm, slide ${(slide * 1000).toFixed(1)} mm/sample`);
      assert.ok(gap < 0.006, `${shape} / ${pose}: expected paw height within 6 mm`);
      assert.ok(slide < 0.002, `${shape} / ${pose}: expected less than 2 mm of slide per sample`);
      assert.ok(penetration < 0.006, `${shape} / ${pose}: expected lifted paws to clear the floor`);
    }
    cat.dispose();
  }
} finally {
  await vite.close();
}
