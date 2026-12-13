import { describe, expect, it } from 'vitest';
import { cloneBalance } from '../src/sim/config';
import { World } from '../src/sim/world';

const mk = () => { const w = new World([{ name: 'a', human: true, team: 0, faction: 'militia' }, { name: 'b', human: true, team: 1, faction: 'aegis' }], 3, cloneBalance(), 'valley'); w.emitFx = false; return w; };
const run = (w: World, secs: number) => { for (let t = 0; t < secs * 30; t++) w.step(1 / 30); };

describe('late units', () => {
  it('car bomb detonates on its first shot and takes itself out', () => {
    const w = mk(), x = w.size / 2, z = w.size / 2;
    const v = w.spawnUnit('vbied', 0, x, z), s = w.spawnUnit('squad', 1, x + 2, z);
    run(w, 3);
    expect(v.alive).toBe(false);
    expect(s.alive).toBe(false);
  });
});
