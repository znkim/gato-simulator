import { buildAnatomy } from './anatomy';
import { buildCatMesh, QUALITY_FULL, QUALITY_PREVIEW } from './buildMesh';
import type { Proportions, V3 } from './rig';
import { tune, type Tune } from './tune';

export interface MeshRequest {
  proportions: Proportions;
  joints: Record<string, V3>;
  canonJoints: Record<string, V3>;
  tune: Tune;
  preview: boolean;
}

self.onmessage = ({ data }: MessageEvent<MeshRequest>) => {
  const { proportions, joints, canonJoints } = data;
  Object.assign(tune, data.tune);
  const anatomy = buildAnatomy(proportions, joints);
  const mesh = buildCatMesh(anatomy, proportions, joints, canonJoints, data.preview ? QUALITY_PREVIEW : QUALITY_FULL);
  const buffers = Object.values(mesh).flatMap((value) => ArrayBuffer.isView(value) ? [value.buffer] : []);
  self.postMessage(mesh, { transfer: buffers });
};
