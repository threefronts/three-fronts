import { describe, expect, it } from 'vitest';
import { cloneBalance } from '../src/sim/config';
import { fire } from '../src/sim/combat';
import { World } from '../src/sim/world';

const duel = () => { const w = new World([{ name: 'a', human: true, team: 0, faction: 'aegis' }, { name: 'b', human: true, team: 1, faction: 'dominion' }], 3, cloneBalance(), 'valley'); w.emitFx = false; return w; };
const run = (w: World, s: number) => { for (let i = 0; i < s * 30; i++) w.step(1 / 30); };
const mid = (w: World) => w.size / 2;

describe('group moves', () => {
  it('a bunched group keeps its shape and travels at its slowest member speed', () => {
    const w = duel(), x = mid(w), z = mid(w);
    const tank = w.spawnUnit('tank', 0, x, z), jeep = w.spawnUnit('jeep', 0, x + 6, z), squad = w.spawnUnit('squad', 0, x, z + 6);
    w.orderMove([tank, jeep, squad], x - 30, z);
    expect(jeep.order.fx - tank.order.fx).toBeCloseTo(6, 0);
    expect(squad.order.fz - tank.order.fz).toBeCloseTo(6, 0);
    run(w, 3);
    const slow = w.def(0, 'tank').speed;
    for (const u of [tank, jeep, squad]) expect(u.v).toBeLessThanOrEqual(slow + 1e-6);
  });

  it('a scattered selection does not slow down', () => {
    const w = duel(), x = mid(w), z = mid(w), tank = w.spawnUnit('tank', 0, x, z), jeep = w.spawnUnit('jeep', 0, x + 60, z);
    w.orderMove([tank, jeep], x, z - 40);
    expect(jeep.order.cap).toBe(Infinity);
  });
});

describe('vehicle acceleration', () => {
  it('ramps up from rest; infantry start almost at once', () => {
    const w = duel(), x = mid(w), z = mid(w), tank = w.spawnUnit('tank', 0, x, z), squad = w.spawnUnit('squad', 0, x, z + 10);
    w.orderMove([tank], x + 40, z); w.orderMove([squad], x + 40, z + 10);
    run(w, 0.2);
    expect(tank.v).toBeLessThan(w.def(0, 'tank').speed * 0.4);
    expect(squad.v).toBeGreaterThan(tank.v * 2);
  });
});

describe('return fire', () => {
  it('idle armed units near a victim attack-move onto the shooter', () => {
    const w = duel(), x = mid(w), z = mid(w), victim = w.spawnUnit('truck', 0, x, z), tank = w.spawnUnit('tank', 0, x + 10, z), builder = w.spawnUnit('builder', 0, x, z + 8);
    const enemy = w.spawnUnit('tank', 1, x + 70, z); run(w, 1 / 30);
    w.damageUnit(victim, 10, 1, enemy);
    expect(tank.order.type).toBe('attackMove');
    expect(builder.order.type).toBe('idle');
  });
});

describe('weapon cycles', () => {
  it('a magazine fires its clip quickly, then reloads', () => {
    const w = duel(), x = mid(w), z = mid(w), jeep = w.spawnUnit('jeep', 0, x, z), dummy = w.spawnUnit('truck', 1, x + 20, z), d = w.def(0, 'jeep');
    const cds: number[] = [];
    for (let i = 0; i < d.clip!; i++) { fire(w, jeep, dummy); cds.push(jeep.cd); w.time += jeep.cd; }
    expect(Math.max(...cds.slice(0, -1))).toBeLessThan(d.cooldown * 1.2);
    expect(cds[cds.length - 1]).toBeGreaterThan(d.reload! * 0.85);
  });

  it('a spin-up gun fires faster the longer it keeps firing', () => {
    const w = duel(), x = mid(w), z = mid(w), aa = w.spawnUnit('aa', 1, x, z), dummy = w.spawnUnit('heli', 0, x + 20, z);
    const cds: number[] = [];
    for (let i = 0; i < 6; i++) { fire(w, aa, dummy); cds.push(aa.cd); w.time += aa.cd; }
    expect(cds[5]).toBeLessThan(cds[0] * 0.65);
  });
});

describe('downed helicopters', () => {
  it('spiral in and burst on impact', () => {
    const w = duel(), x = mid(w), z = mid(w), heli = w.spawnUnit('heli', 0, x, z), below = w.spawnUnit('squad', 1, x, z);
    run(w, 2); heli.order.type = 'hold'; const y0 = heli.y;
    w.killUnit(heli, 1); below.x = heli.x; below.z = heli.z;
    run(w, 0.3);
    expect(heli.y).toBeLessThan(y0);
    run(w, 3);
    expect(heli.y).toBeLessThan(w.terrain.heightAt(heli.x, heli.z) + 0.2);
    expect(below.hp).toBeLessThan(below.maxHp);
  });
});

describe('pinned infantry', () => {
  it('hits pin infantry down: slower and harder to hurt', () => {
    const w = duel(), x = mid(w), z = mid(w), squad = w.spawnUnit('squad', 0, x, z);
    w.damageUnit(squad, 10, 1); const after1 = squad.hp;
    expect(squad.pinT).toBeGreaterThan(w.time);
    w.damageUnit(squad, 10, 1);
    expect(after1 - squad.hp).toBeCloseTo(10 * w.cfg.combat.proneDmg, 5);
  });
});
