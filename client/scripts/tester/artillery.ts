import { installAI } from '../../src/ai/brain';
import { cloneBalance, type Difficulty } from '../../src/sim/config';
import { World } from '../../src/sim/world';
for (const seed of [1, 2, 3]) {
  const diffs: Difficulty[] = ['hard', 'medium'];
  const w = new World(diffs.map((_, i) => ({ name: `P${i}`, human: false, team: i })), seed, cloneBalance());
  w.emitFx = false;
  const shells = [0, 0], barr = [0, 0], carp = [0, 0];
  const sp = w.spawnProj.bind(w);
  w.spawnProj = (p) => { if (p.weapon === 'shell' && p.dmg === 110) shells[p.owner]++; else if (p.weapon === 'shell') barr[p.owner]++; else if (p.weapon === 'bomb') carp[p.owner]++; sp(p); };
  installAI(w, diffs.map((diff, pid) => ({ pid, diff })));
  let howMax = [0, 0];
  while (w.time < 1500 && w.winner === -2) { w.step(1 / 30); for (let i = 0; i < 2; i++) howMax[i] = Math.max(howMax[i], w.units.filter((u) => u.owner === i && u.kind === 'howitzer').length); }
  console.log(`seed${seed} @${w.time.toFixed(0)}s winner P${w.winner}: howitzer shells hard=${shells[0]} medium=${shells[1]} | barrage shells hard=${barr[0]} medium=${barr[1]} | carpet bombs hard=${carp[0]} medium=${carp[1]} | peak howitzers ${howMax}`);
}
