import { describe, expect, it } from 'vitest';
import { installAI } from '../src/ai/brain';
import { cloneBalance } from '../src/sim/config';
import { World } from '../src/sim/world';
import { buildRequires } from '../src/sim/factions';

const mk = (a = 'militia', b = 'aegis', map = 'valley', seed = 3) => { const w = new World([{ name: 'a', human: true, team: 0, faction: a }, { name: 'b', human: true, team: 1, faction: b }], seed, cloneBalance(), map); w.emitFx = false; return w; };
const run = (w: World, secs: number) => { for (let t = 0; t < secs * 30; t++) w.step(1 / 30); };
const clear = (w: World) => { for (let r = 0; r < 200; r += 4) for (let k = 0; k < 12; k++) { const x = w.size / 2 + Math.cos(k) * r, z = w.size / 2 + Math.sin(k) * r; if (!w.nav.isBlocked(0, x, z) && !w.nav.isBlocked(0, x + 12, z) && w.terrain.heightAt(x, z) > w.terrain.waterLevel + 1 && w.terrain.slopeAt(x, z, 4) < 0.2) return [x, z]; } throw new Error('no clear ground'); };

describe('MEC workers', () => {
  it('replace builder and truck in skirmish, harvest a fraction of a truck load, and build', () => {
    const w = mk(), mine = () => w.units.filter((u) => u.owner === 0);
    expect(mine().filter((u) => u.kind === 'worker').length).toBe(1);
    expect(mine().some((u) => u.kind === 'builder' || u.kind === 'truck')).toBe(false);
    w.players[0].money = 9000;
    expect(w.queueUnit(0, 'builder')).toBe(false); expect(w.queueUnit(0, 'worker')).toBe(true);
    const hq = w.buildings.find((b) => b.owner === 0 && b.type === 'hq')!;
    const sc = [[24, 0], [-24, 0], [0, 24], [0, -24], [30, 30]].reduce<ReturnType<World['placeBuilding']>>((b, [dx, dz]) => b ?? w.placeBuilding(0, 'supplycenter', hq.cx + dx, hq.cz + dz), null)!;
    expect(sc).toBeTruthy(); run(w, 60);
    expect(sc.done).toBe(true);
    const hauler = mine().find((u) => u.kind === 'worker' && u.order.type === 'harvest');
    expect(hauler).toBeTruthy();
    let peak = 0; for (let i = 0; i < 60 * 30; i++) { w.step(1 / 30); peak = Math.max(peak, hauler!.cargo); }
    expect(peak).toBeCloseTo(w.cfg.supply.capacity * w.cfg.supply.workerLoad, 3);
  }, 60000);

  it('a worker parked in a tunnel pops out at the entrance nearest the new site', () => {
    const w = mk(), [x, z] = clear(w), wk = w.units.find((u) => u.owner === 0 && u.kind === 'worker')!;
    const near = w.addBuilding('tunnel', 0, 0, wk.x + 4, wk.z + 4), far = w.addBuilding('tunnel', 0, 0, x, z);
    run(w, 0.1); w.orderGarrison([wk], near); run(w, 8);
    expect(wk.garrison?.type).toBe('tunnel');
    w.players[0].money = 9000;
    const site = [[18, 0], [-18, 0], [0, 18], [0, -18], [16, 16], [-16, -16]].reduce<ReturnType<World['placeBuilding']>>((b, [dx, dz]) => b ?? w.placeBuilding(0, 'supplycenter', x + dx, z + dz, [wk.id]), null);
    expect(site).toBeTruthy(); expect(wk.garrison).toBe(null);
    expect(Math.hypot(wk.x - far.cx, wk.z - far.cz)).toBeLessThan(16); expect(Math.hypot(wk.x - near.cx, wk.z - near.cz)).toBeGreaterThan(20);
  }, 60000);
});

describe('jeeps carry one', () => {
  it('USA humvee gunner fires from the vehicle; MEC technical carries but China jeep does not', () => {
    const w = mk('aegis', 'dominion'), [x, z] = clear(w);
    const hv = w.spawnUnit('jeep', 0, x, z), sq = [w.spawnUnit('rpg', 0, x + 4, z), w.spawnUnit('squad', 0, x + 5, z)];
    w.orderBoard(sq, hv); run(w, 4);
    expect(hv.riders.length).toBe(1);
    const foe = w.spawnUnit('tank', 1, x + 20, z); w.visT = 1;
    run(w, 6);
    expect(hv.riders[0].firedT).toBeGreaterThan(0); expect(foe.hp).toBeLessThan(foe.maxHp);
    const cn = w.spawnUnit('jeep', 1, x - 30, z), c2 = w.spawnUnit('squad', 1, x - 26, z);
    expect(w.canBoard(c2, cn)).toBe(false);
    const w2 = mk('militia', 'aegis'), [x2, z2] = clear(w2), tech = w2.spawnUnit('jeep', 0, x2, z2), wk = w2.units.find((u) => u.owner === 0 && u.kind === 'worker')!;
    expect(w2.canBoard(wk, tech)).toBe(true);
  }, 60000);
});

describe('Chinook', () => {
  it('lands to load, flies troops, lands to unload, and is a ground target while landed', () => {
    const w = mk('aegis', 'dominion'), [x, z] = clear(w);
    const ch = w.spawnUnit('chinook', 0, x, z), sq = [0, 1, 2, 3].map((i) => w.spawnUnit('squad', 0, x + 10 + i * 2, z + 6));
    run(w, 1); expect(ch.y).toBeGreaterThan(w.terrain.heightAt(x, z) + 6);
    w.orderBoard(sq, ch); run(w, 10);
    expect(ch.deployT).toBeGreaterThanOrEqual(0); expect(ch.armor).toBe('veh'); expect(ch.riders.length).toBe(4);
    expect(ch.y).toBeLessThan(w.terrain.heightAt(ch.x, ch.z) + 0.5);
    w.orderMove([ch], x + 60, z); w.orderUnload([ch]); run(w, 1);
    expect(ch.armor).toBe('air'); expect(ch.riders.length).toBe(4);
    run(w, 14);
    expect(ch.riders.length).toBe(0); expect(sq.every((u) => !u.ride && Math.hypot(u.x - ch.x, u.z - ch.z) < 14)).toBe(true);
  }, 60000);

  it('shot down in flight, the riders die with it', () => {
    const w = mk('aegis', 'dominion'), [x, z] = clear(w);
    const ch = w.spawnUnit('chinook', 0, x, z), sq = w.spawnUnit('squad', 0, x + 6, z);
    w.orderBoard([sq], ch); run(w, 8); expect(sq.ride).toBe(ch);
    w.orderMove([ch], x + 80, z); run(w, 2); expect(ch.armor).toBe('air');
    w.damageUnit(ch, 1e6, 1); expect(sq.alive).toBe(false);
  }, 60000);
});

describe('AI', () => {
  it('hard MEC builds tunnels with workers and moves units through them; no duplicate utility buildings', () => {
    const w = mk('militia', 'aegis', 'valley', 3); installAI(w, [{ pid: 0, diff: 'hard' }, { pid: 1, diff: 'hard' }]);
    let tun = 0, bays = 0;
    while (w.time < 600 && w.winner === -2) { w.step(1 / 30); if (w.tickN % 30 === 0) { tun += w.units.filter((u) => u.owner === 0 && u.garrison?.type === 'tunnel').length; bays = Math.max(bays, w.buildings.filter((b) => b.owner === 1 && b.type === 'recoverybay' && !b.dead).length); } }
    expect(w.buildings.filter((b) => b.owner === 0 && b.type === 'tunnel').length).toBeGreaterThanOrEqual(2);
    expect(tun).toBeGreaterThan(50);
    expect(w.units.filter((u) => u.owner === 0 && u.kind === 'worker').length).toBeGreaterThan(4);
    expect(bays).toBeLessThanOrEqual(1);
  }, 180000);
});

describe('campaign', () => {
  it('MEC-side missions use workers instead of builders and can train them when builders are unlocked', async () => {
    const { missionWorld } = await import('../src/campaign/mission');
    const { STORY } = await import('../src/campaign/story');
    const ids = STORY.campaigns.flatMap((c) => (c.faction === 'militia' ? c.missions : []));
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      const { w, r } = missionWorld(id);
      run(w, 1);
      expect(r.units(r.me, ['builder']).length).toBe(0);
      if (w.allows(r.me, 'units', 'builder')) { w.players[r.me].money = 1e4; if (w.buildings.some((b) => b.owner === r.me && b.type === 'hq' && b.done)) expect(w.queueUnit(r.me, 'worker')).toBe(true); }
    }
  }, 120000);
});

describe('fog rules', () => {
  it('buildings only go where you can see; passive income needs the tech lab; captured points give vision', () => {
    const w = mk('militia', 'aegis'), p = w.players[0], foe = w.players[1];
    p.money = 1e5; run(w, 0.5);
    expect(w.visible(p.team, foe.baseX + 20, foe.baseZ)).toBe(false);
    expect(w.placeBuilding(0, 'barracks', foe.baseX + 24, foe.baseZ + 24)).toBe(null);
    const hq = w.buildings.find((b) => b.owner === 0 && b.type === 'hq')!;
    const near = [[22, 0], [-22, 0], [0, 22], [0, -22]].reduce<ReturnType<World['placeBuilding']>>((b, [dx, dz]) => b ?? w.placeBuilding(0, 'barracks', hq.cx + dx, hq.cz + dz), null);
    expect(near).toBeTruthy();
    const need = (f: string, t: 'market' | 'farm' | 'dropzone') => { const r = buildRequires(f, t); return r.includes('techlab') || r.some((x) => buildRequires(f, x).includes('techlab')); };
    for (const f of ['aegis', 'dominion', 'militia']) for (const t of ['market', 'farm', 'dropzone'] as const) expect(need(f, t)).toBe(true);
    const rig = w.points.find((q) => q.kind === 'rig')!;
    expect(w.visible(p.team, rig.x + 20, rig.z)).toBe(false);
    rig.owner = p.team; rig.ownerPlayer = 0; run(w, 0.5);
    expect(w.visible(p.team, rig.x + 20, rig.z)).toBe(true);
  }, 60000);
});
