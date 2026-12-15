import { runGame } from '../simulate';
import { cloneBalance, type Balance, type Difficulty } from '../../src/sim/config';
const variants: [string, (c: Balance) => void][] = [
  ['default', () => {}],
  ['craterScale 0.25', (c) => { c.terrain.craterScale = 0.25; }],
  ['startMoney 1000', (c) => { c.economy.startMoney = 1000; }],
  ['rig 4 depot 2', (c) => { c.points.rig.income = 4; c.points.depot.income = 2; }],
  ['craterScale 0.25 + rig 4 depot 2', (c) => { c.terrain.craterScale = 0.25; c.points.rig.income = 4; c.points.depot.income = 2; }],
];
for (const [name, f] of variants) {
  const lens: number[] = []; let hardW = 0, medW = 0, dr = 0;
  for (let s = 1; s <= 6; s++) for (const o of [0, 1]) {
    const cfg = cloneBalance(); f(cfg);
    const diffs: Difficulty[] = o === 0 ? ['hard', 'medium'] : ['medium', 'hard'];
    const { w } = runGame(s, diffs, [0, 1], 1500, cfg);
    lens.push(w.time);
    if (w.winner < 0) dr++; else if (diffs[w.winner] === 'hard') hardW++; else medW++;
  }
  lens.sort((a, b) => a - b);
  console.log(`${name}: hard ${hardW} medium ${medW} draw ${dr} | len median ${lens[lens.length >> 1].toFixed(0)}s min ${lens[0].toFixed(0)} max ${lens[lens.length - 1].toFixed(0)}`);
}
