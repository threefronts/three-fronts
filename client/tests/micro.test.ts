import { describe, expect, it } from 'vitest';
import { cloneBalance } from '../src/sim/config';
import { explode, fire } from '../src/sim/combat';
import { World } from '../src/sim/world';

const duel = (a: string, b: string) => { const w = new World([{ name: 'a', human: true, team: 0, faction: a }, { name: 'b', human: true, team: 1, faction: b }], 3, cloneBalance(), 'valley'); w.emitFx = false; return w; };
const run = (w: World, s: number) => { for (let i = 0; i < s * 30; i++) w.step(1 / 30); };

describe('javelin lock-on', () => {
  it('holds fire until locked, then a guided missile always hits', () => {
    const w = duel('aegis', 'dominion'), x = w.size / 2, z = w.size / 2, L = w.cfg.abilities.lock;
    const jav = w.spawnUnit('rpg', 0, x, z), tank = w.spawnUnit('tank', 1, x + 24, z);
    tank.cd = 1e9; w.orderAttack([jav], tank, false, true);
    run(w, L.time * 0.8);
    expect(w.projectiles.length).toBe(0); expect(tank.hp).toBe(tank.maxHp);
    run(w, L.time * 0.5);
    expect(w.projectiles.some((p) => p.guided?.t === tank)).toBe(true);
    w.orderMove([tank], x + 30, z + 40);
    run(w, 2.5);
    expect(tank.hp).toBeLessThan(tank.maxHp);
  });

  it('gives no extra range and stands down on any other order', () => {
    const w = duel('aegis', 'dominion'), x = w.size / 2, z = w.size / 2;
    const jav = w.spawnUnit('rpg', 0, x, z), tank = w.spawnUnit('tank', 1, x + 36, z);
    tank.cd = 1e9; w.orderAttack([jav], tank, false, true);
    run(w, 1); expect(jav.deployT).toBe(-1); expect(jav.x).toBeGreaterThan(x);
    run(w, 4); expect(jav.deployT).toBeGreaterThanOrEqual(0);
    w.orderHold([jav]); run(w, 0.1); expect(jav.deployT).toBe(-1);
  });

  it('only USA Javelins can lock on', () => {
    const w = duel('dominion', 'aegis'), rpg = w.spawnUnit('rpg', 0, w.size / 2, w.size / 2);
    w.orderAttack([rpg], w.spawnUnit('tank', 1, w.size / 2 + 20, w.size / 2), false, true); expect(rpg.order.type).toBe('idle');
  });
});

describe('cannons on the move', () => {
  const spread = (fac: string, moving: boolean) => {
    const w = duel(fac, 'militia'), x = w.size / 2, z = w.size / 2, tank = w.spawnUnit('tank', 0, x, z), dummy = w.spawnUnit('truck', 1, x + 34, z);
    let sum = 0;
    for (let i = 0; i < 200; i++) { w.projectiles.length = 0; fire(w, tank, dummy, moving); const p = w.projectiles[0]; sum += Math.hypot(p.tx - dummy.x, p.tz - dummy.z); }
    return sum / 200;
  };
  it('scatter widely unless the faction has stabilizers', () => {
    expect(spread('dominion', true)).toBeGreaterThan(spread('dominion', false) * 3);
    expect(spread('aegis', true)).toBeCloseTo(spread('aegis', false), 0);
  });
});

describe('tandem warhead', () => {
  it('spends scrap and doubles the next rocket at a vehicle, once', () => {
    const w = duel('militia', 'aegis'), x = w.size / 2, z = w.size / 2, rpg = w.spawnUnit('rpg', 0, x, z), tank = w.spawnUnit('tank', 1, x + 20, z), p = w.players[0];
    p.scrap = w.cfg.fx.tandem.cost * 1.5;
    w.loadTandem(0, [rpg]); expect(rpg.tandem).toBe(true); expect(p.scrap).toBeCloseTo(w.cfg.fx.tandem.cost * 0.5);
    w.loadTandem(0, [rpg]); expect(p.scrap).toBeCloseTo(w.cfg.fx.tandem.cost * 0.5);
    w.projectiles.length = 0; fire(w, rpg, tank); const a = w.projectiles[0];
    expect(rpg.tandem).toBe(false); expect(a.heavy).toBe(true);
    w.projectiles.length = 0; fire(w, rpg, tank); expect(w.projectiles[0].dmg).toBeCloseTo(a.dmg / w.cfg.fx.tandem.dmg);
  });
  it('only MEC RPG Teams carry it', () => {
    const w = duel('aegis', 'militia'), rpg = w.spawnUnit('rpg', 0, w.size / 2, w.size / 2);
    w.players[0].scrap = 100; w.loadTandem(0, [rpg]); expect(rpg.tandem).toBe(false);
  });
});

describe('anti-tank teams vs infantry', () => {
  it('hit infantry weaker than other rocket weapons do', () => {
    const w = duel('militia', 'aegis'), x = w.size / 2, z = w.size / 2, rpg = w.spawnUnit('rpg', 0, x, z), heli = w.spawnUnit('heli', 0, x, z + 30);
    const a = w.spawnUnit('squad', 1, x + 40, z), b = w.spawnUnit('squad', 1, x + 40, z + 30);
    w.step(1 / 30); explode(w, a.x, a.y + 1, a.z, 1, 100, 'rocket', 0, 0, rpg); explode(w, b.x, b.y + 1, b.z, 1, 100, 'rocket', 0, 0, heli);
    expect((a.maxHp - a.hp) / (b.maxHp - b.hp)).toBeCloseTo(w.cfg.combat.atVsInf / w.cfg.dmgMult.rocket.inf);
  });
});

describe('vehicles run over infantry', () => {
  const lane = () => {
    const w = new World([{ name: 'a', human: true, team: 0, faction: 'aegis' }, { name: 'b', human: true, team: 0, faction: 'dominion' }, { name: 'c', human: true, team: 1, faction: 'militia' }], 3, cloneBalance(), 'valley');
    w.emitFx = false; const x = w.size / 2, z = w.size / 2, tank = w.spawnUnit('tank', 0, x, z); tank.cd = 1e9;
    return { w, x, z, tank };
  };
  it('crushes enemy infantry it drives over', () => {
    const { w, x, z, tank } = lane(), foe = w.spawnUnit('squad', 2, x + 14, z);
    foe.cd = 1e9; w.orderMove([tank], x + 30, z); run(w, 6);
    expect(foe.alive ? foe.hp / foe.maxHp : 0).toBeLessThan(0.5);
  });
  it('pushes own and allied infantry aside unharmed', () => {
    const { w, x, z, tank } = lane(), own = w.spawnUnit('squad', 0, x + 10, z), ally = w.spawnUnit('squad', 1, x + 18, z);
    w.orderMove([tank], x + 30, z); run(w, 15);
    for (const s of [own, ally]) { expect(s.alive).toBe(true); expect(s.hp).toBe(s.maxHp); }
    expect(Math.hypot(tank.x - (x + 30), tank.z - z)).toBeLessThan(3);
  });
});
