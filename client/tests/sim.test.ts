import { describe, expect, it } from 'vitest';
import { cloneBalance } from '../src/sim/config';
import { World } from '../src/sim/world';
import { getMap } from '../src/sim/maps';
import { unreachable } from '../src/sim/connect';
import { explode, findTarget } from '../src/sim/combat';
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
  it('artillery and precision strikes are locked behind a Tech Lab; buildings can be sold, including the HQ', () => {
    const w = mk(), p = w.players[0], hq = w.buildings.find((x) => x.owner === 0)!;
    p.picks.push('precision'); expect(w.usePower(0, 'precision', 100, 100)).toBe(false);
    w.addBuilding('factory', 0, 0, hq.cx + 20, hq.cz).construct = 1; expect(w.queueUnit(0, 'howitzer')).toBe(false);
    w.addBuilding('techlab', 0, 0, hq.cx, hq.cz + 20).construct = 1;
    expect(w.queueUnit(0, 'howitzer')).toBe(true); expect(w.usePower(0, 'precision', 100, 100)).toBe(true);
    const m = p.money; expect(w.sellBuilding(0, hq.id)).toBe(true); expect(p.money).toBeGreaterThan(m + 300);
    for (let i = 0; i < 30 * 20; i++) w.step(1 / 30);
    expect(w.players[0].defeated).toBe(false);
  });
  it('a player is defeated only once every building they own is gone; neutral buildings do not count', () => {
    const w = mk(), p = w.players[0], hq = w.buildings.find((x) => x.owner === 0)!;
    w.addBuilding('barracks', 0, 0, hq.cx + 20, hq.cz).construct = 0.2;
    w.addBuilding('house', -1, -1, hq.cx - 40, hq.cz);
    expect(w.sellBuilding(0, hq.id)).toBe(true);
    for (let i = 0; i < 30 * 2; i++) w.step(1 / 30);
    expect(p.defeated).toBe(false);
    for (const b of w.buildings.filter((x) => x.owner === 0)) w.sellBuilding(0, b.id);
    for (let i = 0; i < 30 * 2; i++) w.step(1 / 30);
    expect(p.defeated).toBe(true);
  });
  it('a player whose last building is packed into a convoy stays alive until the convoy dies', () => {
    const w = mk(), p = w.players[0], hq = w.buildings.find((x) => x.owner === 0)!;
    const convoy = w.spawnUnit('convoy', 0, hq.cx, hq.cz); convoy.packed = 'factory';
    expect(w.sellBuilding(0, hq.id)).toBe(true);
    for (let i = 0; i < 30 * 2; i++) w.step(1 / 30);
    expect(p.defeated).toBe(false);
    convoy.alive = false;
    for (let i = 0; i < 30 * 2; i++) w.step(1 / 30);
    expect(p.defeated).toBe(true);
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

describe('construction health', () => {
  const site = () => {
    const w = mk(), p = w.players[0], hq = w.buildings.find((x) => x.owner === 0 && x.type === 'hq')!; p.money = 1e5;
    const b = w.placeBuilding(0, 'barracks', hq.cx + 22, hq.cz)!; return { w, b };
  };
  it('a placed site starts near 0 hp and gains hp as it is built', () => {
    const { w, b } = site();
    expect(b.health).toBeLessThan(0.01); expect(b.frac).toBe(1);
    for (let i = 0; i < 30 * 60 && !b.done; i++) w.step(1 / 30);
    expect(b.done).toBe(true); expect(b.health).toBeCloseTo(1, 3);
  });
  it('without repair the construction-time loss persists after completion', () => {
    const w = mk(), p = w.players[0], b = w.addBuilding('barracks', 0, 0, p.baseX + 20, p.baseZ); b.construct = 0; b.buildTime = 2; b.hp.fill(b.level);
    while (b.construct < 0.5) { b.crew = 1; w.step(1 / 30); }
    b.hp[0] -= 50;
    while (!b.done) { b.crew = 1; w.step(1 / 30); }
    expect(b.hp[0]).toBeCloseTo(b.maxBlockHp - 50, 0); expect(b.health).toBeCloseTo(1 - 50 / (b.total * b.maxBlockHp), 3);
  });
  it('damage during construction persists, crew keeps building and repairs it', async () => {
    const { damageBlocks, damaged } = await import('../src/sim/buildings');
    const { w, b } = site();
    for (let i = 0; i < 30 * 60 && b.construct < 0.5; i++) w.step(1 / 30);
    const [x, y, z] = b.blockPos(0, 0, 0); damageBlocks(w, b, x, y, z, 0.1, 1e4);
    expect(b.aliveCount).toBe(b.total - 1); expect(b.health).toBeLessThan(b.construct - 0.001); expect(damaged(b)).toBe(true);
    const c0 = b.construct; for (let i = 0; i < 30 * 3; i++) w.step(1 / 30);
    expect(b.construct).toBeGreaterThan(c0);
    for (let i = 0; i < 30 * 90 && (!b.done || damaged(b)); i++) w.step(1 / 30);
    expect(b.done).toBe(true); expect(b.aliveCount).toBe(b.total); expect(b.health).toBeGreaterThan(0.99);
  });
});

describe('upgrades', () => {
  it('research costs money, takes time and applies mods to existing units', () => {
    const w = mk(), p = w.players[0]; p.money = 1e4;
    const sq = w.spawnUnit('squad', 0, 100, 100), tk = w.spawnUnit('tank', 0, 104, 100), dmg0 = w.def(0, 'squad').dmg, hp0 = tk.maxHp;
    expect(w.canResearch(0, 'hardened')).toBe(false);
    const bar = w.addBuilding('barracks', 0, 0, p.baseX + 20, p.baseZ);
    expect(w.researchLock(0, 'hardened')).toBe(''); expect(w.research(0, 'hardened')).toBe(true);
    expect(p.money).toBe(1e4 - w.cfg.upgrades.hardened.cost); expect(bar.research?.id).toBe('hardened'); expect(w.canResearch(0, 'hardened')).toBe(false);
    for (let i = 0; i < 30 * (w.cfg.upgrades.hardened.time + 1); i++) w.step(1 / 30);
    expect(p.upgrades.has('hardened')).toBe(true); expect(w.def(0, 'squad').dmg).toBeCloseTo(dmg0 * 1.15); expect(sq.alive).toBe(true);
    w.grantUpgrade(0, 'plating'); expect(tk.maxHp).toBeCloseTo(hp0 * 1.2);
    expect(w.researchLock(0, 'convoys')).toMatch(/Requires/); expect(w.researchLock(0, 'nationalism')).toBe('Unavailable');
  });
  it('cancel and sell refund research in full', () => {
    const w = mk(), p = w.players[0]; p.money = 5000;
    const bar = w.addBuilding('barracks', 0, 0, p.baseX + 20, p.baseZ); w.research(0, 'hardened', bar.id);
    w.cancelResearch(0, bar.id); expect(p.money).toBe(5000); expect(bar.research).toBeNull();
  });
  it('composite armor raises structure hp', () => {
    const w = mk(), hq = w.buildings.find((b) => b.owner === 0 && b.type === 'hq')!, m0 = hq.maxBlockHp;
    w.grantUpgrade(0, 'composite'); expect(hq.maxBlockHp).toBeCloseTo(m0 * 1.2); expect(hq.health).toBeCloseTo(1);
  });
});

describe('market', () => {
  it('needs a Supply Center, pays passive income and its upgrade adds +3/s', () => {
    const w = new World([{ name: 'a', human: true, team: 0, faction: 'militia', sub: 'insurgents' }, { name: 'b', human: false, team: 1 }], 3); w.emitFx = false;
    const p = w.players[0], hq = w.buildings.find((b) => b.owner === 0 && b.type === 'hq')!; p.money = 1e5;
    expect(w.placeBuilding(0, 'market', hq.cx + 22, hq.cz)).toBeNull();
    w.step(1 / 30); const i0 = p.income - p.gatherRate;
    const mk1 = w.addBuilding('market', 0, 0, hq.cx + 22, hq.cz); w.step(1 / 30);
    expect(p.income - p.gatherRate).toBeCloseTo(i0 + w.cfg.buildings.market.income! * p.eff.income);
    w.addBuilding('supplycenter', 0, 0, hq.cx - 24, hq.cz); expect(w.research(0, 'smuggler', mk1.id)).toBe(true);
    for (let i = 0; i < 30 * 31; i++) w.step(1 / 30);
    expect(p.upgrades.has('smuggler')).toBe(true); expect(p.income - p.gatherRate).toBeCloseTo(i0 + (w.cfg.buildings.market.income! + 3) * p.eff.income);
  });
});

describe('abilities', () => {
  it('China infantry gets the horde fire-rate bonus in a crowd', async () => {
    const { rofMult } = await import('../src/sim/abilities');
    const w = new World([{ name: 'a', human: true, team: 0, faction: 'dominion' }, { name: 'b', human: false, team: 1 }], 3); w.emitFx = false;
    const us = Array.from({ length: 6 }, (_, i) => w.spawnUnit('squad', 0, 120 + i * 2, 120)), lone = w.spawnUnit('squad', 0, 200, 60);
    w.step(1 / 30);
    expect(us[0].horde).toBe(true); expect(lone.horde).toBe(false); expect(rofMult(w, us[0])).toBeCloseTo(1.15);
    w.grantUpgrade(0, 'nationalism'); expect(rofMult(w, us[0])).toBeCloseTo(1.3);
  });
  it('howitzers deploy for +25% range, cannot move while deployed, move order packs up', async () => {
    const { effRange } = await import('../src/sim/combat');
    const w = mk(), h = w.spawnUnit('howitzer', 0, 120, 120), r0 = effRange(w, h, h.y);
    w.toggleDeploy([h]); for (let i = 0; i < 30 * 2.2; i++) w.step(1 / 30);
    expect(effRange(w, h, h.y)).toBeCloseTo(r0 * 1.25);
    h.order.type = 'move'; h.order.fx = 160; h.order.fz = 120; const x0 = h.x;
    for (let i = 0; i < 30; i++) w.step(1 / 30); expect(h.x).toBeCloseTo(x0);
    w.orderMove([h], 160, 120); expect(h.deployT).toBe(-1); expect(effRange(w, h, h.y)).toBeCloseTo(r0, 0);
  });
  it('faction powers: repair heals, battle cry buffs, informants reveal', () => {
    const w = new World([{ name: 'a', human: true, team: 0, faction: 'aegis' }, { name: 'b', human: false, team: 1, faction: 'militia' }, { name: 'c', human: false, team: 2, faction: 'dominion' }], 3); w.emitFx = false;
    w.players[0].picks.push('repair'); w.players[1].picks.push('reveal'); w.players[2].picks.push('frenzy');
    const t = w.spawnUnit('tank', 0, 120, 120); t.hp = 10;
    expect(w.usePower(0, 'repair', 120, 120)).toBe(false);
    w.addBuilding('factory', 0, 0, w.players[0].baseX + 22, w.players[0].baseZ);
    expect(w.usePower(1, 'repair', 120, 120)).toBe(false); expect(w.usePower(0, 'repair', 120, 120)).toBe(true); expect(t.hp).toBeGreaterThan(t.maxHp * 0.5);
    const s = w.spawnUnit('squad', 2, 60, 60); w.addBuilding('barracks', 2, 2, w.players[2].baseX + 22, w.players[2].baseZ);
    expect(w.usePower(2, 'frenzy', 60, 60)).toBe(true); expect(s.buffT).toBeGreaterThan(0);
    expect(w.canPower(1, 'reveal')).toBe(false);
    w.addBuilding('market', 1, 1, w.players[1].baseX + 22, w.players[1].baseZ);
    const [x, z] = [w.players[0].baseX, w.players[0].baseZ]; w.step(1 / 30); w.stepVision(1);
    expect(w.visible(1, x, z)).toBe(false); expect(w.usePower(1, 'reveal', x, z)).toBe(true); w.step(1 / 30);
    expect(w.visible(1, x, z)).toBe(true);
  });
});

describe('heroes', () => {
  it('one per player, faction-locked, respawn timer and cheaper rebuild', () => {
    const w = new World([{ name: 'a', human: true, team: 0, faction: 'dominion' }, { name: 'b', human: false, team: 1 }], 3); w.emitFx = false;
    const p = w.players[0]; p.money = 2e4;
    expect(w.queueUnit(0, 'dragon')).toBe(false); expect(w.heroLock(0)).toMatch(/Requires/);
    w.addBuilding('techlab', 0, 0, p.baseX + 22, p.baseZ);
    expect(w.queueUnit(0, 'titan')).toBe(false); expect(w.canBuildHero(0)).toBe(true);
    const m = p.money; expect(w.queueUnit(0, 'dragon')).toBe(true); expect(m - p.money).toBe(w.def(0, 'dragon').cost);
    expect(w.queueUnit(0, 'dragon')).toBe(false); expect(w.canBuildHero(0)).toBe(false);
    for (let i = 0; i < 30 * (w.def(0, 'dragon').buildTime + 2) && !w.heroOf(0); i++) w.step(1 / 30);
    const h = w.heroOf(0)!; expect(h.kind).toBe('dragon'); expect(h.rank).toBe(1); expect(w.queueUnit(0, 'dragon')).toBe(false);
    w.damageUnit(h, 1e6, 1); expect(w.heroOf(0)).toBeNull(); expect(p.heroCd).toBe(w.cfg.hero.respawn);
    expect(w.queueUnit(0, 'dragon')).toBe(false); expect(w.heroLock(0)).toMatch(/Available in/);
    for (let i = 0; i < 30 * (w.cfg.hero.respawn + 1); i++) w.step(1 / 30);
    const m2 = p.money; expect(w.queueUnit(0, 'dragon')).toBe(true);
    expect(m2 - p.money).toBe(Math.round(w.def(0, 'dragon').cost * w.cfg.hero.rebuildCost));
  });
  it('the MEC phantom is untargetable while holding fire', async () => {
    const { findTarget, validTarget } = await import('../src/sim/combat');
    const w = new World([{ name: 'a', human: true, team: 0, faction: 'militia' }, { name: 'b', human: false, team: 1 }], 3); w.emitFx = false;
    const ph = w.spawnUnit('phantom', 0, 120, 120), t = w.spawnUnit('tank', 1, 140, 120);
    w.time = 10; w.hash.clear(); w.hash.add(ph); w.hash.add(t);
    expect(findTarget(w, t)).toBeNull(); expect(validTarget(w, t, ph)).toBe(false); ph.firedT = w.time; expect(validTarget(w, t, ph)).toBe(true);
  });
});

describe('unit collision', () => {
  it('tanks never end up inside each other', () => {
    const w = mk('ridge'), [x, z] = [w.terrain.size / 2, w.terrain.size / 2];
    const a = w.spawnUnit('tank', 0, x, z), b = w.spawnUnit('tank', 0, x + 0.4, z + 0.2), m = w.spawnUnit('tank', 0, x - 20, z);
    w.orderMove([m], x + 20, z);
    let min = 1e9;
    for (let i = 0; i < 600; i++) { w.step(1 / 30); min = Math.min(min, Math.hypot(m.x - a.x, m.z - a.z), Math.hypot(m.x - b.x, m.z - b.z)); }
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(3);
    expect(min).toBeGreaterThan(2.9);
  });
});

describe('combat', () => {
  it('direct-fire shells detonate on the target, not past it', () => {
    const w = mk(); w.terrain.heightAt = (x: number) => 10 + 0.1 * x;
    const a = w.spawnUnit('tank', 0, 112, 128), b = w.spawnUnit('tank', 1, 128, 128);
    a.hp = a.maxHp = b.hp = b.maxHp = 1e7; b.order.type = 'idle'; a.order.type = 'attack'; a.order.target = b;
    let shots = 0, hits = 0;
    const od = w.damageUnit.bind(w);
    w.damageUnit = (u, dmg, by, src = null) => { if (u === b && src === a) hits++; od(u, dmg, by, src); };
    const sp = w.spawnProj.bind(w);
    w.spawnProj = (p) => { if (p.src === a) shots++; return sp(p); };
    for (let i = 0; i < 30 * 25; i++) w.step(1 / 30);
    expect(shots).toBeGreaterThan(5);
    expect(hits / shots).toBeGreaterThan(0.9);
  });
});

describe('builders', () => {
  const hq = (w: World) => w.buildings.find((b) => b.owner === 0 && b.type === 'hq')!;
  it('work through shift-queued buildings in order instead of abandoning scaffolds', () => {
    const w = mk(), h = hq(w), bu = w.units.find((u) => u.owner === 0 && u.kind === 'builder')!;
    const a = w.placeBuilding(0, 'barracks', h.cx + 24, h.cz, [bu.id])!, b = w.placeBuilding(0, 'barracks', h.cx - 24, h.cz, [bu.id], false, true)!;
    expect(a && b).toBeTruthy();
    for (let i = 0; i < 30 * 90 && !(a.done && b.done); i++) w.step(1 / 30);
    expect(a.done && b.done).toBe(true);
  });
  it('repair neutral buildings at the builder owner’s expense', () => {
    const run = (order: boolean) => {
      const w = mk(), h = hq(w), bu = w.units.find((u) => u.owner === 0 && u.kind === 'builder')!;
      const n = w.addBuilding('house', -1, -1, h.cx + 14, h.cz + 14); n.hp.fill(1, 0, n.total); n.hp[0] = 0.1;
      if (order) w.orderBuild([bu], n);
      for (let i = 0; i < 30 * 30; i++) w.step(1 / 30);
      return { hp: n.hp[0], money: w.players[0].money };
    };
    const rep = run(true), idle = run(false);
    expect(rep.hp).toBeGreaterThan(idle.hp);
    expect(rep.money).toBeLessThan(idle.money);
  });
});

describe('arbitrary-angle building placement', () => {
  it('places buildings at any yaw, validates OBB overlap, and maps rotated blocks into nav', async () => {
    const { checkPlacement } = await import('../src/sim/placement');
    const { blockAt } = await import('../src/sim/buildings');
    const w = mk(), h = w.buildings.find((b) => b.owner === 0 && b.type === 'hq')!;
    w.players[0].money = 1e5;
    const yaw = Math.PI / 5;
    const b = w.placeBuilding(0, 'barracks', h.cx + 22, h.cz, [], false, false, yaw + Math.PI / 2, yaw)!;
    expect(b).toBeTruthy();
    expect(b.yaw).toBeCloseTo(yaw, 5);
    expect(b.dir).toBeCloseTo(yaw + Math.PI / 2, 5);
    const [bx, by, bz] = b.blockPos(0, 0, 0);
    expect(blockAt(w, bx, by, bz)?.[0]).toBe(b);
    const env = w.buildEnv();
    expect(checkPlacement(env, b.w, b.d, b.cx + 2, b.cz + 2, yaw).ok).toBe(false);
    expect(checkPlacement(env, b.w, b.d, h.cx - 22, h.cz, -Math.PI / 6).ok).toBe(true);
  });
});

describe('tactical orders', () => {
  it('hold position stays put, scatter spreads outward, and move waypoints chain in order', () => {
    const w = mk();
    const a = w.spawnUnit('tank', 0, 120, 120), b = w.spawnUnit('tank', 0, 123, 120);
    w.orderHold([a]);
    const enemy = w.spawnUnit('squad', 1, 165, 120); enemy.order.type = 'idle';
    for (let i = 0; i < 60; i++) w.step(1 / 30);
    expect(Math.hypot(a.x - 120, a.z - 120)).toBeLessThan(2);

    const d0 = Math.hypot(a.x - b.x, a.z - b.z);
    w.orderScatter([a, b]);
    for (let i = 0; i < 90; i++) w.step(1 / 30);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(d0 + 6);

    const m = w.spawnUnit('jeep', 0, 100, 120);
    w.orderMove([m], 112, 120, false, false);
    w.orderMove([m], 112, 134, false, true);
    expect(m.order.waypoints.length).toBe(1);
    for (let i = 0; i < 30 * 10; i++) w.step(1 / 30);
    expect(Math.hypot(m.x - 112, m.z - 134)).toBeLessThan(4);
  });

  it('guard engages within leash and returns to post, and force-fire damages neutral structures', () => {
    const w = mk();
    const g = w.spawnUnit('tank', 0, 120, 120);
    w.orderGuard([g], 120, 120);
    g.x = 135; g.z = 120;
    for (let i = 0; i < 30 * 6; i++) w.step(1 / 30);
    expect(Math.hypot(g.x - 120, g.z - 120)).toBeLessThan(5);

    const house = w.buildings.find((b) => b.owner < 0 && b.type === 'house' && !w.nav.isBlocked(0, b.cx - 18, b.cz) && Math.abs(w.terrain.heightAt(b.cx - 18, b.cz) - w.terrain.heightAt(b.cx, b.cz)) < 1)!;
    const t = w.spawnUnit('tank', 0, house.cx - 18, house.cz);
    const hp0 = house.health;
    w.orderForceFire([t], house.cx, house.cz, house);
    for (let i = 0; i < 30 * 5; i++) w.step(1 / 30);
    expect(house.health).toBeLessThan(hp0);
  });
});

describe('crater foxhole cover', () => {
  it('reduces damage to infantry standing in craters but not vehicles', () => {
    const w = mk();
    w.terrain.crater(128, 128, 5, 1.2, 6);
    expect(w.terrain.craterAt(128, 128)).toBeGreaterThan(0.5);

    const infIn = w.spawnUnit('squad', 0, 128, 128);
    const infOut = w.spawnUnit('squad', 0, 160, 160);
    const tankIn = w.spawnUnit('tank', 0, 128, 128);
    const tankOut = w.spawnUnit('tank', 0, 160, 160);
    expect(w.inCraterCover(infIn)).toBe(true);
    expect(w.inCraterCover(infOut)).toBe(false);
    expect(w.inCraterCover(tankIn)).toBe(false);

    const infIn0 = infIn.hp, infOut0 = infOut.hp, tankIn0 = tankIn.hp, tankOut0 = tankOut.hp;
    w.damageUnit(infIn, 20, 1); w.damageUnit(infOut, 20, 1);
    w.damageUnit(tankIn, 40, 1); w.damageUnit(tankOut, 40, 1);
    expect(infIn0 - infIn.hp).toBeCloseTo(15, 2);
    expect(infOut0 - infOut.hp).toBeCloseTo(20, 2);
    expect(tankIn0 - tankIn.hp).toBeCloseTo(tankOut0 - tankOut.hp, 2);
  });
});

describe('night-ops illumination flare', () => {
  it('reveals target area and restores full daylight vision at night', () => {
    const w = mk();
    w.cfg.cycle = { enabled: true, dayLength: 420, start: 0.75, nightVision: 0.5 };
    const u = w.spawnUnit('tank', 0, 128, 128);
    w.stepVision(1);
    // At night (visionMult = 0.5), tank vision (45) is halved to 22.5, so a tile 36m away is hidden
    expect(w.visible(0, 128 + 36, 128)).toBe(false);

    w.players[0].picks.push('flare');
    expect(w.usePower(0, 'flare', 128, 128)).toBe(true);
    w.stepVision(1);
    // Inside flare zone, unit gets full daylight vision (45m) so 36m away is now visible
    expect(w.visible(0, 128 + 36, 128)).toBe(true);
    expect(u.alive).toBe(true);
  });
});

describe('tunnel exit waypoint', () => {
  it('sends evacuated units to the tunnel rally point', () => {
    const w = new World([{ name: 'a', human: true, team: 0, faction: 'militia' }, { name: 'b', human: false, team: 1 }], 3, undefined, 'valley'); w.emitFx = false;
    const hq = w.buildings.find((b) => b.owner === 0 && b.type === 'hq')!, t = w.addBuilding('tunnel', 0, 0, hq.cx + 20, hq.cz);
    const u = w.units.find((x) => x.owner === 0 && x.kind === 'squad')!; w.enterGarrison(u, t);
    w.setRally(0, t.id, hq.cx + 40, hq.cz + 30); w.unload(0, t.id);
    expect(u.garrison).toBeNull(); expect(u.order.type).toBe('move'); expect(u.order.x).toBeCloseTo(hq.cx + 40);
  });
});

describe('fog of war', () => {
  it('artillery only engages targets its team can see', () => {
    const w = mk(), x = w.size / 2, z = w.size / 2, see = () => { w.visT = 1; w.step(1 / 30); };
    const h = w.spawnUnit('howitzer', 0, x, z), foe = w.spawnUnit('tank', 1, x + 80, z); see();
    expect(findTarget(w, h)).toBeNull();
    w.orderAttack([h], foe); for (let i = 0; i < 60; i++) w.step(1 / 30);
    expect(w.projectiles.length).toBe(0); expect(h.x).toBeGreaterThan(x);
    w.spawnUnit('jeep', 0, x + 60, z); see();
    expect(findTarget(w, h)).toBe(foe);
  });
});
