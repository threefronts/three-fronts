import * as THREE from 'three';
import { cityPlan, type MapDef } from '../sim/maps';
import { smooth } from '../sim/rng';
import type { Terrain } from '../sim/terrain';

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
// A river strip fills about half of this disc, a lake nearly all of it: lakes on a river's path lie still.
function openWater(t: Terrain, x: number, z: number) {
  let wet = 0;
  for (let i = 0; i < 24; i++) { const a = i * 0.785, r = 6 + 6 * Math.floor(i / 8); if (t.heightAt(x + Math.cos(a) * r, z + Math.sin(a) * r) < t.waterLevel) wet++; }
  return wet / 24;
}

export function flowTexture(def: MapDef, size: number, terrain: Terrain): THREE.DataTexture {
  const n = Math.floor(size / FLOW_CELL) + 1, data = new Float32Array(n * n * 4), rivers = riversOf(def);
  if (rivers.length) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * FLOW_CELL, z = j * FLOW_CELL, [s, c, k] = flowAt(rivers, x, z);
    data.set([s, c, k && k * (1 - smooth(0.6, 0.85, openWater(terrain, x, z)))], (j * n + i) * 4);
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t;
}
