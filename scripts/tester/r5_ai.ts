import { cloneBalance } from '../../src/sim/config';
import { runGame } from '../simulate';
const variants: Record<string, (c: ReturnType<typeof cloneBalance>) => void> = {
  current: () => {},
  noRetreat: (c) => { c.ai.hard.retreat = false; },
  strike10: (c) => { c.ai.hard.minStrike = 10; c.ai.hard.attackRatio = 1.35; },
};
for (const [name, fn] of Object.entries(variants)) {
  let hard = 0, med = 0;
  for (const seed of [1, 2, 3, 4]) {
    const cfg = cloneBalance(); fn(cfg);
    const swap = seed % 2 === 0, { w } = runGame(seed, swap ? ['medium', 'hard'] : ['hard', 'medium'], [0, 1], 1500, cfg);
    const hardTeam = swap ? 1 : 0;
    if (w.winner === hardTeam) hard++; else if (w.winner >= 0) med++;
  }
  console.log(name, 'hard', hard, 'medium', med);
}
