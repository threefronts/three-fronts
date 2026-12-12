import { cloneBalance } from '../../src/sim/config';
import { World } from '../../src/sim/world';
import { installAI } from '../../src/ai/brain';
const seed = +(process.argv[2] ?? 2), w = new World([{ name: 'H', human: false, team: 0 }, { name: 'E', human: false, team: 1 }], seed, cloneBalance(), 'valley');
w.emitFx = false; installAI(w, [{ pid: 0, diff: 'hard' }, { pid: 1, diff: 'easy' }]);
const made: Record<string, number>[] = [{}, {}], seen = new Set<number>();
for (let t = 0; w.time < 900 && w.winner === -2; t++) {
  w.step(1 / 30);
  for (const u of w.units) if (!seen.has(u.id)) { seen.add(u.id); made[u.owner][u.kind] = (made[u.owner][u.kind] ?? 0) + 1; }
  if (t % 1800 === 0) console.log(Math.round(w.time), w.players.map((p) => `$${Math.round(p.money)} inc${p.income.toFixed(1)} u${w.units.filter((u) => u.owner === p.id).length} b${w.buildings.filter((b) => b.owner === p.id && !b.dead).map((b) => b.type[0]).join('')}`).join(' | '));
}
console.log('winner', w.winner, 't', Math.round(w.time), JSON.stringify(made));
