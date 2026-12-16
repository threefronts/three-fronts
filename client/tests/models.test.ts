import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILDING_MODELS } from '../src/render/buildingGlb';
import { INFANTRY_CLIPS, INFANTRY_PARTS } from '../src/render/infantry';
import { VEHICLE_MODELS } from '../src/render/vehicles';
import { DEFAULT_BALANCE } from '../src/sim/config';

type Gltf = { nodes: { name?: string; extras?: Record<string, number> }[]; animations?: { name: string }[]; meshes: { primitives: { attributes: Record<string, number> }[] }[] };
const glb = (name: string): Gltf => {
  const b = readFileSync(new URL(`../public/models/${name}`, import.meta.url)), len = b.readUInt32LE(12);
  return JSON.parse(b.subarray(20, 20 + len).toString('utf8'));
};
const names = (g: Gltf) => new Set(g.nodes.map((n) => n.name));

describe('model files match what the renderer asks for', () => {
  it('infantry.glb has every clip and every gear/weapon part', () => {
    const g = glb('infantry.glb'), clips = new Set(g.animations?.map((a) => a.name));
    expect(INFANTRY_CLIPS.filter((c) => !clips.has(c))).toEqual([]);
    expect(INFANTRY_PARTS.filter((p) => !names(g).has(p))).toEqual([]);
  });

  it('vehicles.glb has every vehicle, aircraft and their placement data', () => {
    const g = glb('vehicles.glb'), n = names(g);
    expect(VEHICLE_MODELS.filter((m) => !n.has(m))).toEqual([]);
    const extras = (m: string) => g.nodes.find((x) => x.name === m)?.extras ?? {};
    for (const f of ['aegis', 'dominion', 'militia']) {
      expect(extras(`tank_${f}_hull`).turretY).toBeGreaterThan(0);
      expect(extras(`heli_${f}`).tailX).toBeLessThan(0);
    }
    expect(extras('scud_hull').gunY).toBeGreaterThan(0);
    expect(extras('jeep_aegis').gunY).toBeGreaterThan(0);
  });

  it('buildings.glb has every building model, each cut into sim cells', () => {
    const g = glb('buildings.glb');
    expect(BUILDING_MODELS.filter((m) => !names(g).has(m))).toEqual([]);
    for (const m of g.meshes) for (const p of m.primitives) expect(Object.keys(p.attributes)).toContain('_CELL');
    const B = DEFAULT_BALANCE.buildings as Record<string, { w: number; d: number; floors: number }>;
    for (const n of g.nodes) {
      const t = n.name?.replace(/_.*/, ''), e = n.extras;
      if (t && e && B[t]) expect([n.name, e.w, e.d, e.floors]).toEqual([n.name, B[t].w, B[t].d, B[t].floors]);
    }
  });
});
