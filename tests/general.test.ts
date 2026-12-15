import { describe, expect, it } from 'vitest';
import { World } from '../src/sim/world';

const mk = () => { const w = new World([{ name: 'a', human: true, team: 0, faction: 'aegis' }, { name: 'b', human: false, team: 1, faction: 'dominion' }], 3); w.emitFx = false; return w; };

describe("General's Points", () => {
  it('kills earn CP for the killer and a share for the loser, ranking the general up', () => {
    const w = mk(), [a, b] = w.players, cost = w.def(1, 'tank').cost;
    w.killUnit(w.spawnUnit('tank', 1, 100, 100), 0);
    expect(a.cp).toBe(cost); expect(b.cp).toBeCloseTo(cost * w.cfg.general.loss);
    while (a.gen < 2) w.killUnit(w.spawnUnit('tank', 1, 100, 100), 0);
    expect(a.cp).toBeGreaterThanOrEqual(w.cfg.general.ranks[1]);
  });

  it('picks are gated by tree, tier rank and budget; powers need a pick but no money', () => {
    const w = mk(), a = w.players[0];
    expect(w.canPower(0, 'scan')).toBe(false); expect(w.canPower(0, 'flare')).toBe(false);
    expect(w.pick(0, 'smoke')).toBe(false);
    expect(w.pick(0, 'precision')).toBe(false);
    expect(w.pick(0, 'scan')).toBe(true);
    expect(w.pick(0, 'repair')).toBe(false);
    a.money = 0; expect(w.usePower(0, 'scan', 100, 100)).toBe(true); expect(a.money).toBe(0);
    expect(w.canPower(0, 'scan')).toBe(false); expect(w.canPower(0, 'flare')).toBe(false);
  });

  it('veterancy perks promote one unit type', () => {
    const w = mk(); w.players[0].picks.push('vetTanks'); w.players[1].picks.push('vetRifles');
    expect(w.spawnUnit('tank', 0, 100, 100).rank).toBe(1); expect(w.spawnUnit('heli', 0, 100, 100).rank).toBe(0);
    expect(w.spawnUnit('squad', 1, 100, 100).rank).toBe(1); expect(w.spawnUnit('rpg', 1, 100, 100).rank).toBe(0);
  });

  it('smoke hides its area from the enemy until a scan cuts through', () => {
    const w = mk(), x = 128, z = 128;
    w.spawnUnit('squad', 0, x, z); w.spawnUnit('tank', 1, x + 30, z); w.stepVision(1);
    expect(w.visible(1, x, z)).toBe(true);
    w.unleashPower(0, 'smoke', x, z); w.stepVision(1);
    expect(w.visible(1, x, z)).toBe(false); expect(w.visible(0, x, z)).toBe(true);
    w.unleashPower(1, 'scan', x, z); w.stepVision(1);
    expect(w.visible(1, x, z)).toBe(true);
  });
});

describe('Power plant', () => {
  it('pays no income but speeds up its holder\'s production', () => {
    const w = new World([{ name: 'a', human: true, team: 0 }, { name: 'b', human: false, team: 1 }, { name: 'c', human: false, team: 2 }, { name: 'd', human: false, team: 3 }], 3, undefined, 'anvil'); w.emitFx = false;
    const pt = w.points.find((p) => p.kind === 'plant')!;
    const b = w.addBuilding('barracks', 0, 0, w.players[0].baseX + 22, w.players[0].baseZ); w.players[0].money = 1e4;
    const speed = (own: boolean) => { pt.owner = own ? 0 : -1; pt.ownerPlayer = own ? 0 : -1; b.queue = [{ kind: 'squad', t: 10 }]; w.step(1); return 10 - (b.queue[0]?.t ?? 0); };
    expect(w.cfg.points.plant.income).toBe(0);
    expect(speed(true) / speed(false)).toBeCloseTo(1 + w.cfg.points.plant.speed!);
  });
});
