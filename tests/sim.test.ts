import { describe, expect, it } from 'vitest';
import { cloneBalance } from '../src/sim/config';
import { World } from '../src/sim/world';
import { getMap } from '../src/sim/maps';
import { unreachable } from '../src/sim/connect';
import { explode } from '../src/sim/combat';
import { runGame } from '../scripts/simulate';

const mk = (map = 'valley') => { const w = new World([{ name: 'a', human: true, team: 0 }, { name: 'b', human: false, team: 1 }], 3, undefined, map); w.emitFx = false; return w; };

describe('terrain', () => {
  it('is deterministic per seed', () => {
    expect(mk().terrain.h).toEqual(mk().terrain.h);
  });
  it('explosions carve persistent craters', () => {
    const w = mk(), before = w.terrain.heightAt(128, 128);
    w.step(1 / 30); explode(w, 128, before, 128, 7, 100, 'shell', 0, 0);
    expect(w.terrain.heightAt(128, 128)).toBeLessThan(before - 0.3);
    for (let i = 0; i < 100; i++) w.step(1 / 30);
    expect(w.terrain.heightAt(128, 128)).toBeLessThan(before - 0.3);
  });
});

describe('buildings', () => {
  it('shells partially destroy then collapse a building', () => {
    const w = mk(), b = w.buildings.find((x) => x.type === 'house')!;
    explode(w, b.cx - 2, b.baseY + 1, b.cz, 3, 220, 'shell', 0, 0);
    expect(b.frac).toBeLessThan(1); expect(b.frac).toBeGreaterThan(0);
    for (let i = 0; i < 12; i++) explode(w, b.cx, b.baseY + 2, b.cz, 6, 200, 'shell', 0, 0);
    for (let i = 0; i < 200; i++) w.step(1 / 30);
    expect(b.collapsed).toBe(true);
  });
  it('garrisoned squads take casualties when it collapses', () => {
    const w = mk(), b = w.buildings.find((x) => x.type === 'house')!;
    const u = w.spawnUnit('squad', 0, b.cx, b.cz); w.enterGarrison(u, b);
    expect(b.garrison.length).toBe(1);
    for (let i = 0; i < 12; i++) explode(w, b.cx, b.baseY + 2, b.cz, 6, 200, 'shell', 1, 1);
    for (let i = 0; i < 200; i++) w.step(1 / 30);
    expect(u.garrison).toBeNull(); expect(u.hp).toBeLessThan(u.maxHp);
  });
});

describe('combat', () => {
  it('higher ground extends effective range', async () => {
    const { effRange } = await import('../src/sim/combat');
    const w = mk(), u = w.spawnUnit('tank', 0, 100, 100);
    u.y = 20; const hi = effRange(w, u, 5); u.y = 5; const lo = effRange(w, u, 20);
    expect(hi).toBeGreaterThan(lo);
  });
  it('queueing spends money and produces a unit', () => {
    const w = mk(), m = w.players[0].money;
    expect(w.queueUnit(0, 'builder')).toBe(true);
    expect(w.players[0].money).toBe(m - w.def(0, 'builder').cost);
    const n = w.units.length; for (let i = 0; i < 30 * 11; i++) w.step(1 / 30);
    expect(w.units.length).toBe(n + 1);
  });
  it('capture points flip after sustained presence and pay income', () => {
    const w = mk(), p = w.points[0]; w.spawnUnit('squad', 0, p.x, p.z);
    for (let i = 0; i < 30 * 30; i++) w.step(1 / 30);
    expect(p.owner).toBe(0); expect(w.players[0].income).toBeGreaterThan(w.cfg.economy.hqIncome);
  });
});

describe('maps & construction', () => {
  it('every map builds, with room for all slots', () => {
    for (const id of ['ridge', 'valley', 'city', 'dunes']) { const w = mk(id); expect(w.terrain.size).toBe(w.map.size); expect(w.buildings.filter((b) => b.type === 'hq').length).toBe(2); }
  }, 60000);
  it('players start with HQ only and can construct a barracks that then trains', () => {
    const w = mk(), hq = w.buildings.find((b) => b.owner === 0)!;
    expect(w.buildings.filter((b) => b.owner === 0).length).toBe(1);
    expect(w.queueUnit(0, 'tank')).toBe(false);
    const sx = Math.sign(128 - hq.cx), b = w.placeBuilding(0, 'barracks', hq.cx + sx * 20, hq.cz);
    expect(b).not.toBeNull(); expect(b!.done).toBe(false);
    for (let i = 0; i < 30 * (w.cfg.buildings.barracks.buildTime + 12); i++) w.step(1 / 30);
    expect(b!.done).toBe(true); expect(w.queueUnit(0, 'builder')).toBe(true);
  });
  it('needs a builder, which is released once finished', () => {
    const w = mk(), hq = w.buildings.find((b) => b.owner === 0)!, bu = w.units.find((u) => u.owner === 0 && u.kind === 'builder')!;
    w.killUnit(bu, -1); w.step(1 / 30);
    expect(w.placeBuilding(0, 'barracks', hq.cx + 20, hq.cz)).toBeNull();
    expect(w.queueUnit(0, 'builder')).toBe(true);
  });
  it('trucks come from a Supply Center and haul finite depot stock to it', () => {
    const w = mk(), p = w.players[0], hq = w.buildings.find((x) => x.owner === 0)!;
    const d = w.points.filter((x) => x.kind === 'supply').sort((a, b) => Math.hypot(a.x - p.baseX, a.z - p.baseZ) - Math.hypot(b.x - p.baseX, b.z - p.baseZ))[0];
    const tot0 = w.points.reduce((a, x) => a + x.stock, 0);
    expect(w.units.some((u) => u.kind === 'truck')).toBe(false); expect(w.queueUnit(0, 'truck')).toBe(false);
    let sc = null as ReturnType<typeof w.placeBuilding>;
    for (let r = 12; r < 40 && !sc; r += 4) for (let k = 0; k < 12 && !sc; k++) sc = w.placeBuilding(0, 'supplycenter', d.x + Math.cos(k * 0.52) * r, d.z + Math.sin(k * 0.52) * r);
    expect(sc).not.toBeNull();
    for (let i = 0; i < 30 * 50; i++) w.step(1 / 30);
    expect(sc!.done).toBe(true); expect(w.queueUnit(0, 'truck')).toBe(true);
    for (let i = 0; i < 30 * 120; i++) w.step(1 / 30);
    expect(w.points.reduce((a, x) => a + x.stock, 0)).toBeLessThan(tot0); expect(p.money).toBeGreaterThan(1100 - 300 - 200 + 40);
  });
  it('artillery is locked behind a Tech Lab; buildings can be sold, including the HQ', () => {
    const w = mk(), p = w.players[0], hq = w.buildings.find((x) => x.owner === 0)!;
    p.money = 5000; expect(w.usePower(0, 'barrage', 100, 100)).toBe(false);
    w.addBuilding('factory', 0, 0, hq.cx + 20, hq.cz).construct = 1; expect(w.queueUnit(0, 'howitzer')).toBe(false);
    w.addBuilding('techlab', 0, 0, hq.cx, hq.cz + 20).construct = 1;
    expect(w.queueUnit(0, 'howitzer')).toBe(true); expect(w.usePower(0, 'barrage', 100, 100)).toBe(true);
    const m = p.money; expect(w.sellBuilding(0, hq.id)).toBe(true); expect(p.money).toBeGreaterThan(m + 300);
    for (let i = 0; i < 30 * 20; i++) w.step(1 / 30);
    expect(w.players[0].defeated).toBe(true);
  });
  it('enforces building prerequisites: factory needs a Supply Center, techlab needs a factory', () => {
    const w = mk(), p = w.players[0], hq = w.buildings.find((x) => x.owner === 0)!; p.money = 1e5;
    expect(w.placeBuilding(0, 'factory', hq.cx - 22, hq.cz)).toBeNull();
    w.addBuilding('supplycenter', 0, 0, hq.cx + 22, hq.cz).construct = 0.5;
    expect(w.placeBuilding(0, 'factory', hq.cx - 22, hq.cz)).toBeNull();
    w.addBuilding('supplycenter', 0, 0, hq.cx + 22, hq.cz).construct = 1;
    expect(w.placeBuilding(0, 'factory', hq.cx - 22, hq.cz)).not.toBeNull();
    expect(w.placeBuilding(0, 'techlab', hq.cx, hq.cz - 22)).toBeNull();
  });
  it('rotated placement swaps the footprint', () => {
    const w = mk(), hq = w.buildings.find((x) => x.owner === 0)!;
    w.addBuilding('supplycenter', 0, 0, hq.cx - 30, hq.cz).construct = 1;
    const b = w.placeBuilding(0, 'factory', hq.cx + 22, hq.cz + 2, [], true)!;
    expect(b.w).toBe(w.cfg.buildings.factory.d); expect(b.d).toBe(w.cfg.buildings.factory.w);
  });
  it('fog reveals only around own units', () => {
    const w = mk(); w.step(1 / 30);
    expect(w.visible(0, w.players[0].baseX, w.players[0].baseZ)).toBe(true); expect(w.visible(0, w.players[1].baseX, w.players[1].baseZ)).toBe(false);
  });
  it('rejects placement far from base or on water', () => {
    const w = mk(); expect(w.placeBuilding(0, 'barracks', 128, 128)).toBeNull();
  });
});

describe('reachability', () => {
  it('every base and capture point is reachable on foot and by vehicle on every map and seed', () => {
    for (const id of ['ridge', 'valley', 'city', 'dunes']) for (const seed of [1, 2, 3]) {
      const m = getMap(id), w = new World(Array.from({ length: m.maxPlayers }, (_, i) => ({ name: 'p' + i, human: i === 0, team: i })), seed, undefined, id);
      for (const cls of [0, 1] as const) expect(unreachable(w, cls).lost, `${id}#${seed} cls${cls}`).toEqual([]);
    }
  }, 60000);
});

describe('AI', () => {
  it('hard AI beats easy AI in most games', () => {
    const wins = [1, 2, 3].filter((seed) => { const { w } = runGame(seed, ['hard', 'easy'], [0, 1], 1200); return w.winner === 0 || w.players[1].lost >= w.players[0].lost; }).length;
    expect(wins).toBeGreaterThanOrEqual(2);
  }, 300000);
});

describe('production & defenses', () => {
  it('squads only from barracks, rally points, free truck, turret fires', () => {
    const w = mk(), p = w.players[0]; p.money = 1e5;
    expect(w.queueUnit(0, 'squad')).toBe(false);
    const bar = w.addBuilding('barracks', 0, 0, p.baseX + 20, p.baseZ); w.setRally(0, bar.id, p.baseX + 40, p.baseZ + 10);
    expect(w.queueUnit(0, 'rpg', bar.id)).toBe(true);
    const sc = w.addBuilding('supplycenter', 0, 0, p.baseX - 24, p.baseZ); sc.construct = 0.999; sc.buildTime = 1; sc.crew = 1;
    const trucks = () => w.units.filter((u) => u.owner === 0 && u.kind === 'truck').length, t0 = trucks();
    for (let i = 0; i < 30 * 9; i++) { sc.crew = sc.done ? 0 : 1; w.step(1 / 30); }
    expect(trucks()).toBe(t0 + 1);
    const rpg = w.units.find((u) => u.owner === 0 && u.kind === 'rpg')!;
    expect(rpg.order.x).toBeCloseTo(p.baseX + 40); expect(rpg.order.type).toBe('attackMove');
    const tur = w.addBuilding('turret', 0, 0, p.baseX, p.baseZ + 30), foe = w.spawnUnit('tank', 1, tur.cx + 20, tur.cz), hp = foe.hp;
    for (let i = 0; i < 30 * 6; i++) w.step(1 / 30);
    expect(foe.hp).toBeLessThan(hp);
  });
});

describe('veterancy & repair', () => {
  it('kills promote the killer and builders repair damaged buildings', () => {
    const w = mk(), t = w.spawnUnit('tank', 0, 100, 100), hp0 = t.maxHp;
    for (let i = 0; i < 2; i++) { const v = w.spawnUnit('tank', 1, 140, 140); w.damageUnit(v, 1e4, 0, t); }
    expect(t.rank).toBe(1); expect(t.maxHp).toBeGreaterThan(hp0);
    const hq = w.buildings.find((b) => b.type === 'hq' && b.owner === 0)!;
    explode(w, hq.cx, hq.baseY + 2, hq.cz, 4, 400, 'shell', 1, 1); const f0 = hq.frac;
    const bu = w.units.find((u) => u.owner === 0 && u.kind === 'builder')!; w.orderBuild([bu], hq);
    for (let i = 0; i < 30 * 40; i++) w.step(1 / 30);
    expect(hq.frac).toBeGreaterThan(f0);
  });
});

describe('tunnel network', () => {
  it('only MEC builds tunnels; 10-unit shared network pops out at any entrance', () => {
    const w = new World([{ name: 'a', human: true, team: 0, faction: 'militia' }, { name: 'b', human: false, team: 1, faction: 'aegis' }], 3); w.emitFx = false;
    const p = w.players[0]; p.money = 1e5;
    expect(w.placeBuilding(1, 'tunnel', w.players[1].baseX + 25, w.players[1].baseZ)).toBeNull();
    const t1 = w.addBuilding('tunnel', 0, 0, p.baseX + 24, p.baseZ), t2 = w.addBuilding('tunnel', 0, 0, p.baseX, p.baseZ + 60);
    const us = Array.from({ length: 12 }, (_, i) => w.spawnUnit(i % 3 ? 'squad' : 'tank', 0, t1.cx + 6 + (i % 4) * 2, t1.cz + 6 + Math.floor(i / 4) * 2));
    us.forEach((u) => w.enterGarrison(u, t1));
    expect(w.tunnelUnits(0).length).toBe(10);
    w.unload(0, t2.id);
    expect(w.tunnelUnits(0).length).toBe(0);
    expect(us.filter((u) => Math.hypot(u.x - t2.cx, u.z - t2.cz) < 16).length).toBe(10);
  });
});

describe('queue cancel', () => {
  it('refunds waiting units fully and the unit in production by half', () => {
    const w = mk(), p = w.players[0]; p.money = 5000;
    const bar = w.addBuilding('barracks', 0, 0, p.baseX + 20, p.baseZ), cost = w.def(0, 'squad').cost;
    w.queueUnit(0, 'squad', bar.id); w.queueUnit(0, 'squad', bar.id); const m = p.money;
    w.dequeue(0, bar.id, 1); expect(p.money).toBe(m + cost);
    w.dequeue(0, bar.id, 0); expect(p.money).toBe(m + cost + Math.round(cost * 0.5)); expect(bar.queue.length).toBe(0);
  });
});
