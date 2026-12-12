import { cloneBalance } from '../../src/sim/config';
import { World } from '../../src/sim/world';
import { installAI } from '../../src/ai/brain';
const F = ['aegis', 'dominion', 'militia']; const res: Record<string, number> = {}; const tl: string[] = [];
for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) for (let s = 1; s <= 3; s++) for (const sw of [0, 1]) {
  const fa = sw ? F[j] : F[i], fb = sw ? F[i] : F[j];
  const w = new World([{ name: 'A', human: false, team: 0, faction: fa }, { name: 'B', human: false, team: 1, faction: fb }], s, cloneBalance(), 'valley'); w.emitFx = false;
  installAI(w, [{ pid: 0, diff: 'hard' }, { pid: 1, diff: 'hard' }]);
  let firstKill = -1, firstBar = -1;
  while (w.time < 900 && w.winner === -2) { w.step(1 / 30); if (firstKill < 0 && w.players.some((p) => p.kills)) firstKill = w.time; if (firstBar < 0 && w.buildings.some((b) => b.type === 'barracks' && b.construct >= 1)) firstBar = w.time; }
  const win = w.winner < 0 ? 'draw' : (w.winner === 0 ? fa : fb); const k = `${F[i]}-${F[j]}`; res[`${k}:${win}`] = (res[`${k}:${win}`] ?? 0) + 1;
  tl.push(`${fa}v${fb} s${s} ${win} @${w.time.toFixed(0)} firstKill ${firstKill.toFixed(0)} bar ${firstBar.toFixed(0)}`);
}
console.log(res); console.log(tl.join('\n'));
