import { cloneBalance, type Balance } from '../../src/sim/config';
import { World } from '../../src/sim/world';
import { installAI } from '../../src/ai/brain';
const V: [string, (c: Balance) => void][] = [
 ['default', () => {}],
 ['minStrike12 ratio1.6 sm', (c) => { for (const d of ['medium','hard'] as const) { c.ai[d].minStrike = 14; c.ai[d].attackRatio = 1.6; } }],
 ['+ startMoney800 hqInc1', (c) => { for (const d of ['medium','hard'] as const) { c.ai[d].minStrike = 14; c.ai[d].attackRatio = 1.6; } c.economy.startMoney = 800; c.economy.hqIncome = 1; }],
];
for (const [n, f] of V) { const ends: number[] = [], fk: number[] = [], fa: number[] = [];
 for (let s = 1; s <= 4; s++) { const c = cloneBalance(); f(c);
  const w = new World([{ name: 'A', human: false, team: 0 }, { name: 'B', human: false, team: 1 }], s, c, 'valley'); w.emitFx = false;
  installAI(w, [{ pid: 0, diff: 'hard' }, { pid: 1, diff: 'hard' }]);
  let k = -1, a = -1;
  while (w.time < 900 && w.winner === -2) { w.step(1 / 30); if (k < 0 && w.players.some((p) => p.kills)) k = w.time; if (a < 0 && w.players.some((p) => p.lost && p.kills > 3)) a = w.time; }
  ends.push(Math.round(w.time)); fk.push(Math.round(k)); fa.push(Math.round(a)); }
 console.log(n, 'end', ends.join(','), 'firstKill', fk.join(','), 'kills>3', fa.join(',')); }
