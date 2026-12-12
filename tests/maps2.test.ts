import { describe, expect, it } from 'vitest';
import { CAMPAIGN_MAPS2 } from '../src/campaign/maps2';
import { getMap } from '../src/sim/maps';
import { unreachable } from '../src/sim/connect';
import { World } from '../src/sim/world';

const mk = (id: string) => new World(getMap(id).slots.map((_, i) => ({ name: 'p' + i, human: i === 0, team: i, slot: i })), 7, undefined, id);

describe('campaign maps 2', () => {
  for (const m of CAMPAIGN_MAPS2) it(`${m.id} builds, is connected and deterministic`, () => {
    expect(getMap(m.id).id).toBe(m.id);
    expect(m.hidden).toBe(true);
    expect(m.size).toBeGreaterThanOrEqual(288); expect(m.size).toBeLessThanOrEqual(400);
    const a = mk(m.id), b = mk(m.id);
    for (const cls of [0, 1] as const) expect(unreachable(a, cls).lost, `cls${cls}`).toEqual([]);
    expect(a.buildings.filter((x) => x.owner < 0).length).toBeGreaterThanOrEqual((m.props?.length ?? 0) * 0.75);
    expect(b.terrain.h.every((v, k) => v === a.terrain.h[k])).toBe(true);
    expect(b.buildings.map((x) => `${x.type}${x.cx},${x.cz}`)).toEqual(a.buildings.map((x) => `${x.type}${x.cx},${x.cz}`));
  }, 30000);

  it('m_wending floods only the spillway bed', () => {
    const w = mk('m_wending');
    expect(w.nav.isBlocked(0, 192, 300)).toBe(false);
    w.terrain.waterLevel = 6.6; w.nav.rebuild();
    expect(w.nav.isBlocked(0, 192, 300)).toBe(true);
    expect(w.nav.isBlocked(0, 192, 205)).toBe(false);
    expect(unreachable(w, 0).lost).toEqual([]);
  }, 30000);
});
