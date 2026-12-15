import { cloneBalance, type Balance, type Difficulty } from '../../src/sim/config';
import { World } from '../../src/sim/world';
import { installAI } from '../../src/ai/brain';
const V: [string, (c: Balance) => void][] = [
 ['current', () => {}],
 ['hard minStrike12', (c) => { c.ai.hard.minStrike = 12; }],
 ['hard reserve40', (c) => { c.ai.hard.reserve = 40; }],
 ['hard minStrike12 ratio1.3 reserve40', (c) => { c.ai.hard.minStrike = 12; c.ai.hard.attackRatio = 1.3; c.ai.hard.reserve = 40; }],
];
const only = process.argv[2];
for (const [n, f] of V) { if (only && !n.startsWith(only)) continue; let h = 0, m = 0, d = 0; const len: number[] = []; const comp = { hard: {} as any, medium: {} as any };
 for (let s = 1; s <= 6; s++) for (const o of [0, 1]) { const c = cloneBalance(); f(c); const df: Difficulty[] = o ? ['medium', 'hard'] : ['hard', 'medium'];
  const w = new World(df.map((_, i) => ({ name: 'P' + i, human: false, team: i })), s, c, 'valley'); w.emitFx = false; installAI(w, df.map((diff, pid) => ({ pid, diff })));
  const seen = new Set<number>();
  while (w.time < 1000 && w.winner === -2) { w.step(1 / 30); for (const u of w.units) if (!seen.has(u.id)) { seen.add(u.id); const cm = comp[df[u.owner] as 'hard']; cm[u.kind] = (cm[u.kind] ?? 0) + 1; } }
  len.push(Math.round(w.time)); if (w.winner < 0) d++; else if (df[w.winner] === 'hard') h++; else m++; }
 console.log(n, `hard ${h} med ${m} draw ${d} len ${len.join(',')}`); console.log(' comp', JSON.stringify(comp)); }
