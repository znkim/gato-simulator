import * as THREE from 'three';

export function createPlayProps(scene: THREE.Scene) {
  const yarn = new THREE.Group();
  const base = new THREE.Mesh(new THREE.SphereGeometry(0.032, 24, 16), new THREE.MeshStandardMaterial({ color: '#9b3850', roughness: 0.95 }));
  const threadMaterial = new THREE.MeshStandardMaterial({ color: '#c85f74', roughness: 0.95 });
  for (let band = 0; band < 3; band++) {
    const points = Array.from({ length: 129 }, (_, i) => {
      const fraction = i / 128, y = (fraction - 0.5) * 0.059;
      const radius = Math.sqrt(Math.max(0, 0.032 ** 2 - y ** 2));
      const angle = fraction * Math.PI * 19;
      return new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    });
    const thread = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 128, 0.0016, 4, false), threadMaterial);
    thread.rotation.set(band * 1.04, 0, band * 0.56);
    yarn.add(thread);
  }
  base.castShadow = true;
  yarn.add(base);

  const box = new THREE.Group();
  const cardboard = new THREE.MeshStandardMaterial({ color: '#a9794d', roughness: 0.94 });
  const inner = new THREE.MeshStandardMaterial({ color: '#c49a69', roughness: 0.96 });
  function panel(width: number, height: number, depth: number, x: number, y: number, z: number, material = cardboard) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    box.add(mesh);
  }
  panel(0.36, 0.012, 0.52, 0, 0.006, 0, inner);
  for (const sign of [-1, 1]) {
    panel(0.012, 0.085, 0.52, sign * 0.18, 0.0425, 0);
    panel(0.35, 0.075, 0.012, 0, 0.0375, sign * 0.254);
  }
  box.position.set(-0.35, 0, 0.22);
  yarn.visible = box.visible = false;
  scene.add(yarn, box);
  return { yarn, box };
}
