// 코 가죽: 털 없는 코 부분을 그림(셰이더 색)이 아니라 형상으로 만든다.
// 윤곽은 coatMaterial 의 코 그림과 같은 식(역삼각형 ↔ 타원 ↔ T자)을 쓰고, 머리 표면을 재서 그 위에 도톰하게 얹는다.
// 콧구멍은 살짝 파고 어둡게 칠한다 (정점 색). three.js 에 의존하지 않는 순수 계산.

import type { Anatomy } from './anatomy';
import { clamp01, lerp, smooth } from './rig';
import { evalSdf } from './sdf';
import { tune as T } from './tune';

export interface NoseData {
  positions: number[];
  colors: number[]; // 밝기 배율 (r = g = b)
  indices: number[];
}

/** 코 윤곽의 치수 (머리 단위, 두개골 중심 기준). 셰이더의 코 그림과 같은 값 */
export function noseFrame() {
  const nH = 0.0082 * T.noseSize * T.noseLen;
  const nTop = T.noseY - 0.0198 + 0.0038 * T.noseSize + T.muzzleY;
  return { nH, nTop, nW: 0.0068 * T.noseSize * T.noseW };
}

export function buildNose(anat: Anatomy): NoseData {
  const out: NoseData = { positions: [], colors: [], indices: [] };
  if (T.noseThick < 0.02) return out;
  const L = anat.head, hs = L.hs, C = L.C;
  const head = anat.prims;
  const { nH, nTop, nW } = noseFrame();
  const wing = smooth(T.noseT / 0.2); // T자 윗막대가 있는 정도
  const topY = (nu: number) => 1 - 0.6 * T.noseCurl * nu * nu;
  // 높이 ny(0 아래 끝 .. 1 윗변)에서의 반폭 (0..1)
  const halfW = (ny: number) => {
    const full = lerp(ny, 0.97 * Math.sqrt(Math.max(0, 1 - (2 * ny - 1) ** 2)), T.noseRound);
    const stem = T.noseStem * (0.14 + 0.3 * ny);
    let w = lerp(full, stem, T.noseT);
    // 윗막대: 윗변을 따라가는 띠. 그 높이에 걸리는 가장 바깥 지점까지 넓어진다
    if (wing > 0) {
      for (let nu = 1; nu > w; nu -= 0.04) {
        const barT = 0.36 * T.noseBar * (1 - 0.45 * nu * nu);
        if (ny > topY(nu) - barT) {
          w = lerp(w, nu, wing);
          break;
        }
      }
    }
    return Math.min(1, Math.max(0.05, w));
  };
  /** 머리 표면의 앞쪽 z (앞에서 뒤로 훑는다) */
  const surfZ = (x: number, y: number): number => {
    const z0 = C[2] + 0.085 * hs, z1 = C[2] + 0.02 * hs;
    const N = 44;
    let prev = z0;
    for (let i = 1; i <= N; i++) {
      const z = z0 + ((z1 - z0) * i) / N;
      if (evalSdf(head, head.length, x, y, z) < 0) {
        let a = prev, b = z;
        for (let k = 0; k < 10; k++) {
          const m = (a + b) / 2;
          if (evalSdf(head, head.length, x, y, m) < 0) b = m;
          else a = m;
        }
        return (a + b) / 2;
      }
      prev = z;
    }
    return z1;
  };

  const NR = 30, NS = 12; // 세로 줄 수, 한쪽 가로 칸 수
  const W = NS * 2 + 1;
  // 줄마다 반폭을 구해 이웃 줄과 고르게 한다 (기둥에서 윗막대로 넘어가는 곳이 계단지지 않게)
  const hw: number[] = [];
  for (let j = 0; j <= NR; j++) hw.push(halfW(j / NR));
  for (let pass = 0; pass < 2; pass++) {
    const c = hw.slice();
    for (let j = 1; j < NR; j++) hw[j] = (c[j - 1] + 2 * c[j] + c[j + 1]) / 4;
  }
  const thick = 0.0011 * hs * T.noseThick;
  for (let j = 0; j <= NR; j++) {
    const r = j / NR;
    for (let i = -NS; i <= NS; i++) {
      const s = i / NS;
      const nu = s * hw[j];
      const ny = r * topY(Math.abs(nu)); // 윗변 양끝은 아래로 말린다 (줄이 겹치지 않게 비율로 줄인다)
      const x = nu * nW * hs;
      const y = C[1] + (nTop - nH + ny * nH) * hs;
      // 가장자리는 살 속으로 묻고 가운데는 도톰하게
      const dome = Math.sqrt(Math.max(0, 1 - s ** 4)) * Math.sqrt(Math.max(0, 1 - (2 * r - 1) ** 6));
      // 콧구멍: 양 날개 안쪽에서 바깥 위로 올라가는 쉼표 모양
      const ax = Math.abs(nu);
      const du = (ax - 0.4) / 0.24, dv = (ny - 0.56 - 0.35 * (ax - 0.4)) / 0.13;
      const hole = T.nostril > 0.02 ? Math.exp(-(du * du + dv * dv) / (0.5 * T.nostril)) * clamp01(hw[j] * 2.2 - 0.5) : 0;
      // 가운데 세로 골: 인중으로 이어진다
      const groove = Math.exp(-(nu * nu) / 0.004) * smooth((0.6 - ny) / 0.5);
      const z = surfZ(Math.abs(x), y) - 0.0005 * hs + thick * dome - 0.0007 * hs * hole * Math.min(1.5, T.nostril) - 0.00025 * hs * groove * dome;
      out.positions.push(x, y, z);
      const c = 1 - 0.82 * Math.min(1, hole * 1.3) - 0.3 * groove;
      out.colors.push(c, c, c);
    }
  }
  for (let j = 0; j < NR; j++) {
    for (let i = 0; i < W - 1; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
      out.indices.push(a, b, c, b, d, c); // 앞(+Z)을 향하는 면
    }
  }
  return out;
}
