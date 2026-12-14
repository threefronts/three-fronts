import { describe, expect, it } from 'vitest';
import { installAI } from '../src/ai/brain';
import { missionWorld, type Run } from '../src/campaign/mission';
import { HERO, cloneBalance } from '../src/sim/config';
import { loadWorld, pack, saveWorld, unpack, type SaveData } from '../src/host/save';
import { World } from '../src/sim/world';

const T = 240000;
const run = (w: World, secs: number, cmds?: (w: World, tick: number) => void) => { for (let t = 0; t < secs * 30; t++) { cmds?.(w, t); w.step(1 / 30); } };
const hash = (w: World, r?: Run | null) => JSON.stringify([
  w.time, w.tickN, w.rng.state, w.winner, w.pending.length, w.projectiles.length,
  w.units.map((u) => [u.id, u.kind, u.x, u.z, u.hp, u.order.type, u.deployT]),
  w.buildings.map((b) => [b.id, b.health, b.construct, b.research?.t ?? -1, b.queue.length, b.collapsed]),
  w.players.map((p) => [p.money, p.heroCd, [...p.upgrades], p.defeated]), w.points.map((p) => [p.owner, p.prog, p.stock]),
  r?.info().goals.map((g) => g.st), r?.s.flags,
]);
const orders = (w: World, tick: number) => {
  if (tick % 150 !== 0) return;
  const mine = w.units.filter((u) => u.owner === 0 && u.kind !== 'builder' && u.kind !== 'truck' && u.kind !== 'howitzer');
  w.orderMove(mine, w.size / 2 + (tick % 300 ? 20 : -20), w.size / 2, true);
};
const roundTrip = async (d: SaveData) => { const z = await pack(d); expect(z.length).toBeLessThan(1.5e6); return unpack(z); };

describe('save games', () => {
  it('a restored skirmish continues bit-identically (construction, research, deployed howitzer, hero timer, pending barrage)', async () => {
    const w = new World([{ name: 'a', human: false, team: 0, faction: 'aegis' }, { name: 'b', human: false, team: 1, faction: 'dominion' }], 7, cloneBalance(), 'valley');
    w.emitFx = false; installAI(w, [{ pid: 0, diff: 'hard' }, { pid: 1, diff: 'medium' }]);
    run(w, 200);
    const p = w.players[0], hq = w.buildings.find((b) => b.owner === 0 && b.type === 'hq')!;
    p.money += 5000;
    const site = [[30, 30], [-30, -30], [30, -30], [-30, 30], [0, 40], [40, 0], [0, -40], [-40, 0]].reduce<ReturnType<World['placeBuilding']>>((b, [dx, dz]) => b ?? w.placeBuilding(0, 'barracks', hq.cx + dx, hq.cz + dz, w.units.filter((u) => u.owner === 0 && u.kind === 'builder').map((u) => u.id)), null);
    const [upId] = Object.entries(w.cfg.upgrades).find(([, u]) => w.buildings.some((b) => b.owner === 0 && b.type === u.building && b.done && !b.dead && !b.research)) ?? [];
    if (upId) w.buildings.find((b) => b.owner === 0 && b.type === w.cfg.upgrades[upId].building && b.done && !b.dead && !b.research)!.research = { id: upId, t: 40 };
    const how = w.spawnUnit('howitzer', 0, hq.cx + 12, hq.cz); w.toggleDeploy([how]);
    w.killUnit(w.spawnUnit(HERO.aegis, 0, hq.cx, hq.cz + 12), 1);
    w.schedule(12, { k: 'shell', x: hq.cx + 40, z: hq.cz, dmg: 80, splash: 6, w: 'shell', pid: 1 });
    run(w, 5);
    expect(site && !site.done).toBe(true); expect(p.heroCd).toBeGreaterThan(0); expect(w.pending.length).toBeGreaterThan(0);
    const d = await roundTrip(saveWorld(w));
    run(w, 60, orders); const a = hash(w);
    const { w: w2 } = loadWorld(d); w2.emitFx = false;
    expect(w2.units.length).toBeGreaterThan(5); expect(w2.ais.length).toBe(2);
    run(w2, 60, orders);
    expect(hash(w2)).toBe(a);
  }, T);

  it('a restored campaign mission keeps objectives, flags and AI going', async () => {
    const { w, r } = missionWorld('chn1');
    run(w, 90);
    const d = await roundTrip(saveWorld(w, r));
    run(w, 60, orders); const a = hash(w, r);
    const { w: w2, mission } = loadWorld(d); w2.emitFx = false;
    expect(mission?.m.id).toBe('chn1'); expect(w2.allowed?.pid).toBe(0); expect(w2.autoWin).toBe(false);
    run(w2, 60, orders);
    expect(hash(w2, mission)).toBe(a);
  }, T);
});
