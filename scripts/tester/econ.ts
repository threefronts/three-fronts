import { installAI } from '../../src/ai/brain';
import { cloneBalance, type Difficulty, type Balance } from '../../src/sim/config';
import { World } from '../../src/sim/world';

function game(seed: number, diffs: Difficulty[], cfg: Balance) {
  const w = new World(diffs.map((_, i) => ({ name: `P${i}`, human: false, team: i })), seed, cfg);
  w.emitFx = false;
  const info = { firstHit: -1, powers: [] as string[], queued: [0, 0], money: [[] as number[], [] as number[]], pts: [[] as number[], [] as number[]], income: [[] as number[], [] as number[]], lastKill: 0, kills: 0 };
  const dmg = w.damageUnit.bind(w);
  w.damageUnit = (u, d, by) => { if (info.firstHit < 0 && by >= 0 && u.alive && d > 0) info.firstHit = w.time; if (by >= 0 && u.alive && u.hp - d <= 0) { info.kills++; info.lastKill = w.time; } dmg(u, d, by); };
  const up = w.usePower.bind(w);
  w.usePower = (pid, kind, x, z, x2, z2) => { const ok = up(pid, kind, x, z, x2, z2); if (ok) info.powers.push(`${kind}@${w.time.toFixed(0)}s:P${pid}`); return ok; };
  installAI(w, diffs.map((diff, pid) => ({ pid, diff })));
  let tick = 0;
  while (w.time < 1500 && w.winner === -2) {
    w.step(1 / 30); tick++;
    if (tick % (30 * 30) === 0) for (let i = 0; i < 2; i++) {
      info.money[i].push(Math.round(w.players[i].money)); info.income[i].push(w.players[i].income);
      info.pts[i].push(w.points.filter((p) => p.ownerPlayer === i).length);
    }
  }
  return { w, info };
}

const base = cloneBalance();
const seeds = [1, 2, 3, 4];
const mode = process.argv[2] ?? 'econ';
if (mode === 'econ') {
  for (const s of seeds) for (const [a, b] of [['hard', 'medium'], ['medium', 'easy']] as Difficulty[][]) {
    const { w, info } = game(s, [a, b], base);
    const pw = info.powers.length ? info.powers.join(' ') : 'none';
    console.log(`seed${s} ${a} vs ${b}: winner P${w.winner} @${w.time.toFixed(0)}s firstHit@${info.firstHit.toFixed(0)}s lastKill@${info.lastKill.toFixed(0)}s kills ${info.kills} | spent ${w.players.map((p) => Math.round(p.spent)).join('/')} | money(30s samples) P0 ${info.money[0].slice(0, 12).join(',')} P1 ${info.money[1].slice(0, 12).join(',')} | rigs P0 ${info.pts[0].slice(-1)} P1 ${info.pts[1].slice(-1)} | powers ${pw}`);
  }
}
if (mode === 'rig') {
  const variants: [string, (c: Balance) => void][] = [
    ['default', () => {}],
    ['rig income 3', (c) => { c.points.rig.income = 3; }],
    ['rig income 0', (c) => { c.points.rig.income = 0; }],
    ['depot income 0', (c) => { c.points.depot.income = 0; }],
  ];
  for (const [name, f] of variants) {
    let win = [0, 0], lens: number[] = [];
    for (const s of seeds) for (const o of [0, 1]) {
      const cfg = cloneBalance(); f(cfg);
      const diffs: Difficulty[] = o === 0 ? ['hard', 'medium'] : ['medium', 'hard'];
      const { w } = game(s, diffs, cfg);
      if (w.winner >= 0) win[o === 0 ? w.winner : 1 - w.winner]++;
      lens.push(w.time);
    }
    console.log(`${name}: hard wins ${win[0]} medium wins ${win[1]} of 8, avgLen ${(lens.reduce((a, b) => a + b, 0) / lens.length).toFixed(0)}s`);
  }
}
