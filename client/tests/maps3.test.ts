import { describe, expect, it } from 'vitest';
import { PUBLIC_MAPS, getMap } from '../src/sim/maps';
import { unreachable } from '../src/sim/connect';
import { World } from '../src/sim/world';

const IDS = ['plain6', 'crown', 'anvil', 'meadow', 'crossfire'];
const mk = (id: string) => new World(getMap(id).slots.map((_, i) => ({ name: 'p' + i, human: false, team: i, slot: i })), 7, undefined, id);
const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) <= Math.max(v, b[i]) * 0.02);

describe('skirmish maps 3', () => {
  for (const id of IDS) it(`${id} is public, connected, deterministic and fair`, () => {
    const m = getMap(id), C = m.size / 2;
    expect(m.id).toBe(id); expect(PUBLIC_MAPS.some((x) => x.id === id)).toBe(true);
    const a = mk(id), b = mk(id);
    for (const cls of [0, 1] as const) expect(unreachable(a, cls).lost, `cls${cls}`).toEqual([]);
    expect(a.buildings.filter((x) => x.owner < 0).length).toBe(m.props!.length);
    expect(b.terrain.h.every((v, k) => v === a.terrain.h[k])).toBe(true);
    expect(b.buildings.map((x) => `${x.type}${x.cx},${x.cz}`)).toEqual(a.buildings.map((x) => `${x.type}${x.cx},${x.cz}`));
    const sig = ([x, z]: [number, number]) => [Math.hypot(x - C, z - C), ...m.slots.map(([u, v]) => Math.hypot(u - x, v - z)).sort((p, q) => p - q),
      ...(['rig', 'plant', 'supply'] as const).flatMap((k) => m.points.filter((p) => p[0] === k).map(([, u, v]) => Math.hypot(u - x, v - z)).sort((p, q) => p - q))];
    const s0 = sig(m.slots[0]);
    for (const s of m.slots) expect(near(sig(s), s0), `slot ${s}`).toBe(true);
  }, 30000);
});

describe('fixed maps', () => {
  for (const id of ['valley', 'city', 'dunes']) it(`${id} is identical for any player count and dice seed`, () => {
    const props = (w: World) => w.buildings.filter((b) => b.owner < 0).map((b) => `${b.type}@${b.gx},${b.gz}`).sort();
    const two = new World([{ name: 'a', human: false, team: 0 }, { name: 'b', human: false, team: 1 }], 2, undefined, id);
    const full = mk(id);
    expect(props(two)).toEqual(props(full));
    const N = full.terrain.n, offBase = (k: number) => getMap(id).slots.every(([x, z]) => Math.hypot(x - k % N, z - ((k / N) | 0)) > 40);
    expect(two.terrain.h.every((v, k) => v === full.terrain.h[k] || !offBase(k))).toBe(true);
  });
});
