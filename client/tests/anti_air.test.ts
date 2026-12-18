import { expect, it } from 'vitest';
import { cloneBalance } from '../src/sim/config';
import { validTarget } from '../src/sim/combat';
import { World } from '../src/sim/world';

it('only weapons that can reach the air target helicopters; car bombs and tank cannons cannot', () => {
  const w = new World([{ name: 'a', human: true, team: 0, faction: 'militia' }, { name: 'b', human: true, team: 1, faction: 'aegis' }], 3, cloneBalance(), 'valley'); w.emitFx = false;
  const heli = w.spawnUnit('heli', 1, 100, 100), at = (k: Parameters<World['spawnUnit']>[0]) => validTarget(w, w.spawnUnit(k, 0, 102, 100), heli);
  expect([at('tank'), at('vbied'), at('aa'), at('squad')]).toEqual([false, false, true, true]);
});
