// 현재 고양이를 GLB(메시 + 골격 + 스킨 가중치)로 내보낸다. Blender 등에서 후처리할 때 사용.
// 무늬는 셰이더에서 계산되므로 포함되지 않는다 (_ACANON / _APARTA / _APARTB 속성은 함께 저장됨).

import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type { Cat } from './cat/Cat';

export async function exportCatGLB(cat: Cat, filename: string) {
  if (!cat.mesh) return;
  cat.resetPose();
  cat.group.updateMatrixWorld(true);
  const exporter = new GLTFExporter();
  const result = (await exporter.parseAsync(cat.mesh, { binary: true, onlyVisible: false })) as ArrayBuffer;
  const url = URL.createObjectURL(new Blob([result], { type: 'model/gltf-binary' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
