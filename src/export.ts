import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Cat } from './cat/Cat';
import { createCoatBakeMaterial } from './cat/coatMaterial';

const COAT_ATTRIBUTES = ['aCanon', 'aPartA', 'aPartB', 'aInner'];

function bakeTexture(renderer: THREE.WebGLRenderer, geometry: THREE.BufferGeometry,
  material: THREE.ShaderMaterial, width: number, height: number) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const target = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false });
  const previousTarget = renderer.getRenderTarget();
  const pixels = new Uint8Array(width * height * 4);
  try {
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, new THREE.Camera());
    renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
  } finally {
    renderer.setRenderTarget(previousTarget);
    material.dispose();
    target.dispose();
    geometry.dispose();
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is unavailable');
  context.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer), width, height), 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

function bakeCoat(renderer: THREE.WebGLRenderer, geometry: THREE.BufferGeometry, cat: Cat) {
  const count = geometry.getAttribute('position').count;
  const triangles = count / 3;
  const limit = Math.min(renderer.capabilities.maxTextureSize, 4096);
  // 각 삼각형에 고유한 UV를 준다. 삼각형 바깥까지 색을 그려 보간 시 이웃 타일이 비치지 않게 한다.
  const tile = Math.min(8, Math.floor(limit / Math.ceil(Math.sqrt(triangles))));
  if (tile < 5) throw new Error('Not enough space for the coat texture');
  const columns = Math.min(Math.ceil(Math.sqrt(triangles)), Math.floor(limit / tile));
  const width = columns * tile, height = Math.ceil(triangles / columns) * tile;
  const uv = new Float32Array(count * 2), bakeUv = new Float32Array(count * 2);
  const gutter = 1, span = tile - 4;
  const attributes = COAT_ATTRIBUTES.map((key) => geometry.getAttribute(key) as THREE.BufferAttribute);
  for (let i = 0; i < triangles; i++) {
    const x = (i % columns) * tile, y = Math.floor(i / columns) * tile;
    const first = i * 3;
    uv.set([(x + gutter) / width, (y + gutter) / height,
      (x + gutter + span) / width, (y + gutter) / height,
      (x + gutter) / width, (y + gutter + span) / height], first * 2);
    bakeUv.set([x / width, y / height, (x + tile) / width, y / height,
      x / width, (y + tile) / height], first * 2);
    for (const attribute of attributes) {
      for (let k = 0; k < attribute.itemSize; k++) {
        const start = attribute.getComponent(first, k);
        const dx = (attribute.getComponent(first + 1, k) - start) / span;
        const dy = (attribute.getComponent(first + 2, k) - start) / span;
        const base = start - gutter * (dx + dy);
        attribute.setComponent(first, k, base);
        attribute.setComponent(first + 1, k, base + tile * dx);
        attribute.setComponent(first + 2, k, base + tile * dy);
      }
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const bakeGeometry = new THREE.BufferGeometry();
  bakeGeometry.setAttribute('position', geometry.getAttribute('position'));
  bakeGeometry.setAttribute('bakeUv', new THREE.BufferAttribute(bakeUv, 2));
  for (const key of COAT_ATTRIBUTES) {
    bakeGeometry.setAttribute(key, geometry.getAttribute(key));
    geometry.deleteAttribute(key);
  }
  return bakeTexture(renderer, bakeGeometry, createCoatBakeMaterial(cat.material), width, height);
}

export async function exportCatGLB(renderer: THREE.WebGLRenderer, cat: Cat, filename: string) {
  if (!cat.mesh) return;
  const model = clone(cat.mesh) as THREE.SkinnedMesh;
  const geometry = cat.mesh.geometry.toNonIndexed();
  const material = new THREE.MeshStandardMaterial({ roughness: 0.82 });
  const eyeMaterials: THREE.MeshPhysicalMaterial[] = [];
  try {
    model.skeleton.pose();
    model.geometry = geometry;
    model.material = material;
    material.map = bakeCoat(renderer, geometry, cat);
    for (const side of ['L', 'R'] as const) {
      const eye = model.getObjectByName(`eye.${side}.mesh`) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial> | undefined;
      if (!eye) continue;
      const eyeMaterial = eye.material.clone();
      eyeMaterials.push(eyeMaterial);
      eyeMaterial.map = bakeTexture(renderer, new THREE.PlaneGeometry(2, 2), cat.createEyeBakeMaterial(side), 512, 256);
      eye.material = eyeMaterial;
    }
    model.updateMatrixWorld(true);
    const result = (await new GLTFExporter().parseAsync(model, { binary: true })) as ArrayBuffer;
    const url = URL.createObjectURL(new Blob([result], { type: 'model/gltf-binary' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } finally {
    model.skeleton.dispose();
    geometry.dispose();
    material.map?.dispose();
    material.dispose();
    for (const eyeMaterial of eyeMaterials) {
      eyeMaterial.map?.dispose();
      eyeMaterial.dispose();
    }
  }
}
