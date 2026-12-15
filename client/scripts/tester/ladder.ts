import { runGame } from '../simulate';
import type { Difficulty } from '../../src/sim/config';

const pairs: [Difficulty, Difficulty][] = [['hard', 'medium'], ['medium', 'easy'], ['hard', 'easy']];
const seeds = 8;
for (const [a, b] of pairs) {
  let wa = 0, wb = 0, dr = 0; const times: number[] = []; const kd: number[] = [];
  for (let s = 1; s <= seeds; s++) for (const order of [[a, b], [b, a]] as Difficulty[][]) {
    const { w } = runGame(s, order, [0, 1]);
    if (w.winner < 0) { dr++; continue; }
    const winD = order[w.winner];
    if (winD === a) wa++; else wb++;
    times.push(w.time);
    const p = w.players[w.winner];
    kd.push(p.kills / Math.max(1, p.lost));
  }
  const avg = times.reduce((x, y) => x + y, 0) / times.length;
  console.log(`${a} vs ${b}: ${a} ${wa} - ${b} ${wb}, draws ${dr}, avgLen ${avg.toFixed(0)}s, min ${Math.min(...times).toFixed(0)} max ${Math.max(...times).toFixed(0)}`);
}
