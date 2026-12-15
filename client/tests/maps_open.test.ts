import { describe, expect, it } from 'vitest';
import { PUBLIC_MAPS, getMap } from '../src/sim/maps';
import { checkPlacement } from '../src/sim/placement';
import { World } from '../src/sim/world';

const mk = (id: string, seed = 7, n = getMap(id).slots.length) => new World(getMap(id).slots.slice(0, n).map((_, i) => ({ name: 'p' + i, human: false, team: i, slot: i })), seed, undefined, id);

describe('maps leave room to build', () => {
  for (const m of PUBLIC_MAPS) it(`${m.id}: every base has open build space`, () => {
    const w = mk(m.id), env = w.buildEnv();
    for (const p of w.players) {
      let ok = 0, n = 0;
      for (let x = p.baseX - 60; x <= p.baseX + 60; x += 6) for (let z = p.baseZ - 60; z <= p.baseZ + 60; z += 6) {
        const d = Math.hypot(x - p.baseX, z - p.baseZ); if (d < 16 || d > 60) continue;
        n++; if (checkPlacement(env, 5, 4, x, z).ok) ok++;
      }
      expect(ok / n, `slot ${p.slot}`).toBeGreaterThan(0.78);
    }
  }, 30000);

  it('city fills all four quadrants evenly', () => {
    const w = mk('city'), C = w.size / 2, v = [0, 0, 0, 0];
    for (const b of w.buildings) if (b.owner < 0) v[(b.cx > C ? 1 : 0) + (b.cz > C ? 2 : 0)] += b.w * b.d * b.floors;
    expect(Math.min(...v) / Math.max(...v)).toBeGreaterThan(0.8);
  });

  for (const [seed, n] of [[7, 6], [3, 6], [7, 4]]) it(`dunes ${n}p seed ${seed}: every base has a rig within 1.3x walking distance of the others`, () => {
    const w = mk('dunes', seed, n), NC = w.nav.nc, rigs = w.points.filter((p) => p.kind === 'rig');
    const paths = w.players.map((p) => { const f = w.nav.field(0, p.baseX, p.baseZ)!; return Math.min(...rigs.map((r) => f.dist[w.nav.cellOf(r.z) * NC + w.nav.cellOf(r.x)])); });
    expect(Math.max(...paths) / Math.min(...paths), paths.map(Math.round).join(',')).toBeLessThan(1.3);
  }, 30000);
});
