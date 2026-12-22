import { describe, expect, it } from 'vitest';
import { cloneBalance } from '../src/sim/config';
import { HULL_REACH, hullGap, hullOf, hullSize, spineGap } from '../src/sim/hull';
import type { Unit } from '../src/sim/entities';
import { World } from '../src/sim/world';

const mk = (a = 'aegis', b = 'dominion') => { const w = new World([{ name: 'a', human: true, team: 0, faction: a }, { name: 'b', human: true, team: 1, faction: b }], 3, cloneBalance(), 'valley'); w.emitFx = false; return w; };
const run = (w: World, secs: number) => { for (let t = 0; t < secs * 30; t++) w.step(1 / 30); };

describe('vehicle hulls', () => {
  it('spine distance matches a brute-force search', () => {
    for (let i = 0; i < 300; i++) {
      const f = (k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
      const a = { x: f(1) * 6, z: f(2) * 6, heading: i % 5 ? f(3) * 6.28 : 1 } as Unit, b = { x: f(4) * 6, z: f(5) * 6, heading: i % 5 ? f(6) * 6.28 : 1 } as Unit, ha = f(7) * 2, hb = f(8) * 2;
      let best = Infinity;
      for (let s = -1; s <= 1.0001; s += 0.02) for (let t = -1; t <= 1.0001; t += 0.02) best = Math.min(best, Math.hypot(a.x + Math.cos(a.heading) * ha * s - b.x - Math.cos(b.heading) * hb * t, a.z + Math.sin(a.heading) * ha * s - b.z - Math.sin(b.heading) * hb * t));
      expect(Math.abs(Math.hypot(...spineGap(a, ha, b, hb)) - best)).toBeLessThan(0.06);
    }
  });

  it('parked tanks end up clear of each other nose to tail and side by side, small tanks closer than big ones', () => {
    const settle = (fac: string, dx: number, dz: number) => {
      const w = mk(fac), x = w.size / 2, z = w.size / 2, a = w.spawnUnit('tank', 0, x, z), b = w.spawnUnit('tank', 0, x + dx, z + dz);
      a.heading = b.heading = 0; run(w, 4); expect(hullGap(w, a, b)).toBeGreaterThan(-0.25);
      return Math.hypot(a.x - b.x, a.z - b.z);
    };
    expect(settle('aegis', 2, 0)).toBeGreaterThan(5.8);
    expect(settle('aegis', 0, 1)).toBeLessThan(3.2);
    expect(settle('militia', 2, 0)).toBeLessThan(4);
  });

  it('no hull is longer than the neighbour search reaches', () => {
    for (const f of ['aegis', 'dominion', 'militia']) for (const k of Object.keys(cloneBalance().units)) { const s = hullSize(f, k as never); if (s) expect(s[0] / 2 + 0.15).toBeLessThanOrEqual(HULL_REACH); }
  });

  it('infantry board a long APC from its nose, and a car bomb reaches a long tank head on', () => {
    const w = mk('dominion'), x = w.size / 2, z = w.size / 2, v = w.spawnUnit('apc', 0, x, z), s = w.spawnUnit('squad', 0, x + 12, z);
    v.heading = 0; w.orderBoard([s], v); run(w, 6); expect(s.ride).toBe(v);
    const q = mk('militia', 'aegis'), t = q.spawnUnit('tank', 1, x, z), c = q.spawnUnit('vbied', 0, x + 20, z);
    t.heading = 0; t.hp = 1e5; q.visT = 1; q.orderAttack([c], t); run(q, 8);
    expect(c.alive).toBe(false); expect(1e5 - t.hp).toBeGreaterThan(400);
    expect(hullOf(q, t).h).toBeGreaterThan(1);
  });
});
