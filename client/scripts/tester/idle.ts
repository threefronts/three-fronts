import { installAI } from '../../src/ai/brain';
import { cloneBalance, type Difficulty } from '../../src/sim/config';
import { World } from '../../src/sim/world';
for (const seed of [1, 2, 3, 4]) {
  const diffs: Difficulty[] = ['hard', 'medium'];
  const w = new World(diffs.map((_, i) => ({ name: `P${i}`, human: false, team: i })), seed, cloneBalance());
  w.emitFx = false;
  installAI(w, diffs.map((diff, pid) => ({ pid, diff })));
  const idle = [0, 0], stuck = [0, 0], n = [0, 0], queued = [0, 0], samples = [0, 0], frozen = [0, 0];
  let last = -999, lastSig = '';
  let tick = 0;
  let calmStart = -1, longestCalm = 0;
  let killsAt = 0;
  const dmg = w.damageUnit.bind(w);
  w.damageUnit = (u, d, by) => { if (by >= 0 && u.alive && u.hp - d <= 0) killsAt = w.time; dmg(u, d, by); };
  while (w.time < 1500 && w.winner === -2) {
    w.step(1 / 30); tick++;
    if (tick % 300 === 0) {
      for (let i = 0; i < 2; i++) {
        const us = w.units.filter((u) => u.owner === i && u.alive && u.kind !== 'heli');
        idle[i] += us.filter((u) => u.order.type === 'idle' && !u.garrison).length; n[i] += us.length; samples[i]++;
        stuck[i] += us.filter((u) => u.stuck > 2).length;
        queued[i] += w.buildings.reduce((s, b) => s + (b.owner === i ? b.queue.length : 0), 0);
      }
      const sig = w.units.map((u) => `${u.x.toFixed(0)},${u.z.toFixed(0)}`).join('|');
      if (sig === lastSig) frozen[0]++;
      lastSig = sig;
    }
    if (w.time - killsAt > 60 && calmStart < 0) calmStart = w.time;
    if (killsAt > 0 && w.time - killsAt > 60) longestCalm = Math.max(longestCalm, w.time - killsAt);
  }
  console.log(`seed${seed} @${w.time.toFixed(0)}s winner P${w.winner}: avg idle combat units hard ${(idle[0] / samples[0]).toFixed(1)}/${(n[0] / samples[0]).toFixed(1)} medium ${(idle[1] / samples[1]).toFixed(1)}/${(n[1] / samples[1]).toFixed(1)} | stuck-units avg hard ${(stuck[0] / samples[0]).toFixed(2)} med ${(stuck[1] / samples[1]).toFixed(2)} | queued avg hard ${(queued[0] / samples[0]).toFixed(1)} med ${(queued[1] / samples[1]).toFixed(1)} | frozen-snapshots ${frozen[0]} | longest no-kill gap ${longestCalm.toFixed(0)}s`);
}
