import * as THREE from 'three';
import { cityPlan, type MapDef } from '../sim/maps';

type River = [number, number][];
export const riversOf = (def: MapDef): River[] => def.rivers ?? def.streams ?? (def.biome === 'urban' ? [cityPlan(def).river] : []);

const REACH = 18, FADE = 11;
// Returns arc length, side offset and strength; arc length is distance-weighted so streaks don't tear at bends.
export function flowAt(rivers: River[], x: number, z: number): [number, number, number] {
  let s = 0, c = 0, sum = 0, near = 1e9;
  for (const r of rivers) {
    let len = 0;
    for (let i = 1; i < r.length; i++) {
      const [ax, az] = r[i - 1], dx = r[i][0] - ax, dz = r[i][1] - az, l = Math.hypot(dx, dz) || 1;
      const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l))), d = Math.hypot(x - ax - dx * k, z - az - dz * k);
      if (d < REACH) { const w = 1 / (d * d * d * d + 1); s += w * (len + k * l); c += w * ((x - ax) * dz - (z - az) * dx) / l; sum += w; near = Math.min(near, d); }
      len += l;
    }
  }
  return sum ? [s / sum, c / sum, Math.min(1, (REACH - near) / (REACH - FADE))] : [0, 0, 0];
}

export const FLOW_CELL = 2;
export function flowTexture(def: MapDef, size: number): THREE.DataTexture {
  const n = Math.floor(size / FLOW_CELL) + 1, data = new Float32Array(n * n * 4), rivers = riversOf(def);
  if (rivers.length) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) data.set(flowAt(rivers, i * FLOW_CELL, j * FLOW_CELL), (j * n + i) * 4);
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t;
}
