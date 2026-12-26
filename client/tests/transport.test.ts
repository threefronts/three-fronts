import { describe, expect, it } from 'vitest';
import { installAI } from '../src/ai/brain';
import { cloneBalance } from '../src/sim/config';
import { findTarget } from '../src/sim/combat';
import { loadWorld, pack, saveWorld, unpack } from '../src/host/save';
import { World } from '../src/sim/world';

const mk = () => { const w = new World([{ name: 'a', human: true, team: 0, faction: 'aegis' }, { name: 'b', human: true, team: 1, faction: 'dominion' }], 3, cloneBalance(), 'valley'); w.emitFx = false; return w; };
const run = (w: World, secs: number) => { for (let t = 0; t < secs * 30; t++) w.step(1 / 30); };
const mid = (w: World) => w.size / 2;

describe('transports and medics', () => {
  it('infantry board an APC, ride along hidden, unload on arrival', () => {
    const w = mk(), x = mid(w), z = mid(w);
    const v = w.spawnUnit('apc', 0, x, z), sq = [0, 1, 2].map((i) => w.spawnUnit('squad', 0, x + 8 + i * 2, z + 4));
    w.orderBoard(sq, v); run(w, 6);
    expect(v.riders.length).toBe(3); expect(sq.every((u) => u.ride === v)).toBe(true);
    const foe = w.spawnUnit('squad', 1, x + 10, z); w.visT = 1; run(w, 0.1);
    expect(findTarget(w, foe)).toBe(v);
    w.killUnit(foe, -1);
    w.orderMove([v], x + 40, z); w.orderUnload([v]); expect(v.order.type).toBe('unload');
    run(w, 4); expect(Math.hypot(sq[0].x - v.x, sq[0].z - v.z)).toBeLessThan(0.01);
    run(w, 10);
    expect(v.riders.length).toBe(0); expect(sq.every((u) => !u.ride && Math.hypot(u.x - (x + 40), u.z - z) < 12)).toBe(true);
  }, 60000);

  it('a destroyed APC ejects its passengers hurt; capacity is enforced; full carrier swaps out the weakest', () => {
    const w = mk(), x = mid(w), z = mid(w), v = w.spawnUnit('apc', 0, x, z);
    const sq = Array.from({ length: 6 }, (_, i) => w.spawnUnit('squad', 0, x + 3 + i, z + 3));
    for (const u of sq) w.board(u, v);
    expect(v.riders.length).toBe(4); expect(sq[4].ride).toBe(null);
    sq[2].hp = 20; w.orderBoard([sq[5]], v, true);
    expect(sq[2].ride).toBe(null); expect(v.riders.length).toBe(3);
    run(w, 3); expect(sq[5].ride).toBe(v);
    w.unloadOne(0, v.id, sq[0].id); expect(sq[0].ride).toBe(null); expect(v.riders.length).toBe(3);
    w.damageUnit(v, 1e6, 1);
    expect(v.alive).toBe(false); expect(sq.filter((u) => u.ride).length).toBe(0);
    expect(sq[1].hp).toBeLessThan(sq[1].maxHp * 0.6);
  }, 60000);

  it('APC passengers fire their own weapons from inside', () => {
    const w = mk(), x = mid(w), z = mid(w), v = w.spawnUnit('apc', 0, x, z), r = w.spawnUnit('rpg', 0, x + 2, z);
    w.board(r, v); const foe = w.spawnUnit('tank', 1, x + 20, z); w.visT = 1;
    run(w, 6);
    expect(r.ride).toBe(v); expect(r.firedT).toBeGreaterThan(0); expect(foe.hp).toBeLessThan(foe.maxHp);
  }, 60000);

  it('medics heal nearby infantry, Advanced Triage speeds it up, vehicles are ignored', () => {
    const heal = (triage: boolean) => {
      const w = mk(), x = mid(w), z = mid(w); if (triage) w.grantUpgrade(0, 'triage');
      w.spawnUnit('medic', 0, x, z); const s = w.spawnUnit('squad', 0, x + 4, z), t = w.spawnUnit('tank', 0, x - 4, z);
      s.hp = 20; t.hp = 100; run(w, 4); return [s.hp, t.hp];
    };
    const [a, ta] = heal(false), [b] = heal(true);
    expect(a).toBeGreaterThan(30); expect(b).toBeGreaterThan(a); expect(ta).toBe(100);
  }, 60000);

  it('cargo survives save/load and the restored game continues identically', async () => {
    const w = mk(), x = mid(w), z = mid(w), v = w.spawnUnit('apc', 0, x, z);
    const sq = [0, 1].map((i) => w.spawnUnit('squad', 0, x + 2 + i, z)); for (const u of sq) w.board(u, v);
    w.orderMove([v], x + 50, z + 10); w.orderUnload([v]); w.spawnUnit('medic', 0, x - 20, z);
    run(w, 1);
    const d = await unpack(await pack(saveWorld(w)));
    const { w: w2 } = loadWorld(d); w2.emitFx = false;
    const v2 = w2.units.find((u) => u.id === v.id)!;
    expect(v2.riders.map((r) => r.id)).toEqual(sq.map((u) => u.id)); expect(v2.riders[0].ride).toBe(v2);
    run(w, 12); run(w2, 12);
    const sig = (k: World) => JSON.stringify(k.units.map((u) => [u.id, u.x, u.z, u.hp, u.ride?.id ?? 0]));
    expect(sig(w2)).toBe(sig(w)); expect(v2.riders.length).toBe(0);
  }, 60000);

  it('hard AI builds and uses APCs and (USA) medics', () => {
    const w = new World([{ name: 'a', human: false, team: 0, faction: 'aegis' }, { name: 'b', human: false, team: 1, faction: 'militia' }], 1, cloneBalance(), 'valley'); w.emitFx = false;
    installAI(w, [{ pid: 0, diff: 'hard' }, { pid: 1, diff: 'hard' }]);
    const seen = new Set<string>(); let rode = 0;
    while (w.time < 900 && w.winner === -2) { w.step(1 / 30); if (w.tickN % 30 === 0) for (const u of w.units) { if (u.kind === 'apc' || u.kind === 'medic') seen.add(`${u.owner}${u.kind}`); if (u.ride) rode++; } }
    expect(seen.has('0medic')).toBe(true); expect(seen.has('1medic')).toBe(false);
    expect([...seen].some((s) => s.endsWith('apc'))).toBe(true); expect(rode).toBeGreaterThan(0);
  }, 120000);
});
