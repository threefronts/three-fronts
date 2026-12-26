import { describe, expect, it } from 'vitest';
import { applyCmd } from '../src/host/commands';
import { loadWorld, pack, saveWorld, unpack } from '../src/host/save';
import { cloneBalance } from '../src/sim/config';
import { World } from '../src/sim/world';

const mk = () => { const w = new World([{ name: 'a', human: true, team: 0, faction: 'aegis' }, { name: 'b', human: true, team: 1, faction: 'dominion' }], 3, cloneBalance(), 'valley'); w.emitFx = false; return w; };
const run = (w: World, secs: number) => { for (let t = 0; t < secs * 30; t++) w.step(1 / 30); };
const until = (w: World, secs: number, ok: () => boolean) => { for (let t = 0; t < secs * 30 && !ok(); t++) w.step(1 / 30); return ok(); };

describe('order queue', () => {
  it('a queued attack-move stays an attack-move', () => {
    const w = mk(), x = w.size / 2, z = w.size / 2, t = w.spawnUnit('tank', 0, x, z);
    applyCmd(w, { c: 'move', ids: [t.id], x: x + 8, z, attack: false }); applyCmd(w, { c: 'move', ids: [t.id], x: x + 8, z: z + 40, attack: true, q: true });
    expect(t.order.type).toBe('move');
    expect(until(w, 8, () => t.order.type !== 'move')).toBe(true); expect(t.order.type).toBe('attackMove');
  });

  it('move, attack, garrison run in order; a plain order drops the rest', () => {
    const w = mk(), x = w.size / 2, z = w.size / 2, s = w.spawnUnit('squad', 0, x, z), foe = w.spawnUnit('truck', 1, x + 20, z), house = w.addBuilding('house', -1, -1, x - 12, z);
    foe.order.type = 'hold'; foe.hp = 30; w.nav.rebuild();
    applyCmd(w, { c: 'move', ids: [s.id], x: x + 5, z, attack: false });
    applyCmd(w, { c: 'attack', ids: [s.id], tk: 'u', tid: foe.id, q: true }); applyCmd(w, { c: 'garrison', ids: [s.id], bid: house.id, q: true });
    expect(s.plan.map((p) => p.k)).toEqual(['attack', 'garrison']);
    expect(until(w, 10, () => s.order.type === 'attack')).toBe(true);
    expect(until(w, 40, () => s.garrison === house)).toBe(true); expect(foe.alive).toBe(false);
    const t = w.spawnUnit('tank', 0, x, z + 10); w.orderMove([t], x + 20, z + 10); w.orderMove([t], x, z + 30, false, true);
    w.orderHold([t]); expect(t.plan).toEqual([]);
  });

  it('a howitzer deploys where its queued move ends', () => {
    const w = mk(), x = w.size / 2, z = w.size / 2, h = w.spawnUnit('howitzer', 0, x, z);
    applyCmd(w, { c: 'move', ids: [h.id], x: x + 10, z, attack: false }); applyCmd(w, { c: 'deploy', ids: [h.id], q: true });
    expect(h.deployT).toBe(-1); expect(until(w, 15, () => h.deployT >= 0)).toBe(true); expect(Math.hypot(h.x - x - 10, h.z - z)).toBeLessThan(2);
  });

  it('a builder finishes queued sites, then its queued move', () => {
    const w = mk(), b = w.units.find((u) => u.owner === 0 && u.kind === 'builder')!, x = b.x, z = b.z, sites = [w.addBuilding('barracks', 0, 0, x + 14, z), w.addBuilding('barracks', 0, 0, x + 14, z + 16)];
    for (const s of sites) { s.construct = 0; s.buildTime = 2; w.orderBuild([b], s, true); }
    w.nav.rebuild(); w.orderBuild([b], sites[1], true); expect(b.plan.length).toBe(1);
    w.orderMove([b], x, z, false, true);
    expect(until(w, 60, () => sites.every((s) => s.done))).toBe(true);
    expect(until(w, 3, () => b.order.type === 'move')).toBe(true);
  });

  it('survives save and load', async () => {
    const w = mk(), x = w.size / 2, z = w.size / 2, t = w.spawnUnit('tank', 0, x, z), foe = w.spawnUnit('truck', 1, x + 60, z);
    w.orderMove([t], x + 10, z); w.orderAttack([t], foe, true); w.orderMove([t], x, z, true, true);
    const { w: w2 } = loadWorld(await unpack(await pack(saveWorld(w)))); w2.emitFx = false;
    expect(w2.units.find((u) => u.id === t.id)!.plan[0]).toMatchObject({ k: 'attack', t: w2.units.find((u) => u.id === foe.id) });
    run(w, 15); run(w2, 15);
    const sig = (k: World) => JSON.stringify(k.units.map((u) => [u.id, u.x, u.z, u.hp, u.order.type, u.plan.length]));
    expect(sig(w2)).toBe(sig(w));
  });
});

describe('retreat', () => {
  it('sends each unit to the nearest repair building, where it heals', () => {
    const w = mk(), hq = w.buildings.find((b) => b.owner === 0 && b.type === 'hq')!, c = w.size / 2, dir = Math.atan2(c - hq.cz, c - hq.cx);
    const us = Array.from({ length: 12 }, (_, i) => w.spawnUnit(i % 2 ? 'tank' : 'squad', 0, hq.cx + Math.cos(dir) * 45 + (i % 4) * 4, hq.cz + Math.sin(dir) * 45 + (i >> 2) * 4));
    for (const u of us) u.hp = u.maxHp * 0.3;
    w.orderMove(us, c, c); w.orderMove(us, c, c + 10, false, true);
    applyCmd(w, { c: 'retreat', ids: us.map((u) => u.id) }); expect(us.every((u) => !u.plan.length)).toBe(true);
    run(w, 35);
    for (const u of us) { expect(Math.hypot(u.x - hq.cx, u.z - hq.cz)).toBeLessThan(w.cfg.economy.repairRadius); expect(u.hp).toBeGreaterThan(u.maxHp * 0.3); }
  });
});
