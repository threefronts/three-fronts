import { describe, expect, it } from 'vitest';
import { cloneBalance } from '../src/sim/config';
import { World } from '../src/sim/world';

describe('force fire', () => {
  it('hits a friendly unit it was ordered onto, as in Generals', () => {
    const w = new World([{ name: 'a', human: true, team: 0, faction: 'militia' }, { name: 'b', human: true, team: 1, faction: 'aegis' }], 3, cloneBalance(), 'valley'); w.emitFx = false;
    const x = w.size / 2, z = w.size / 2, tank = w.spawnUnit('tank', 0, x, z), truck = w.spawnUnit('truck', 0, x + 18, z);
    w.orderForceFire([tank], truck.x, truck.z, truck);
    for (let t = 0; t < 8 * 30; t++) w.step(1 / 30);
    expect(truck.hp).toBeLessThan(truck.maxHp);
  });
});
