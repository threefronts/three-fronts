import { installAI } from '../../src/ai/brain';
import { cloneBalance, type Difficulty } from '../../src/sim/config';
import { World } from '../../src/sim/world';

type Log = { t: number; owner: number; text: string };
function game(seed: number, diffs: Difficulty[], teams: number[]) {
  const w = new World(diffs.map((_, i) => ({ name: `P${i}`, human: false, team: teams[i] })), seed, cloneBalance());
  w.emitFx = false;
  const says: Log[] = [], marks: { t: number; owner: number; kind: string }[] = [];
  const say = w.say.bind(w); w.say = (o, text) => { says.push({ t: w.time, owner: o, text }); say(o, text); };
  const am = w.addMarker.bind(w); w.addMarker = (o, k, x, z) => { marks.push({ t: w.time, owner: o, kind: k }); am(o, k, x, z); };
  installAI(w, diffs.map((diff, pid) => ({ pid, diff })));
  const t0 = performance.now();
  while (w.time < 1500 && w.winner === -2) w.step(1 / 30);
  return { w, says, marks, ms: (performance.now() - t0) / w.tickN };
}

const cfgs: { name: string; a: Difficulty[]; b: Difficulty[] }[] = [
  { name: 'hard+hard vs hard+hard', a: ['hard', 'hard'], b: ['hard', 'hard'] },
  { name: 'hard+easy vs medium+medium', a: ['hard', 'easy'], b: ['medium', 'medium'] },
  { name: 'medium+medium vs medium+medium', a: ['medium', 'medium'], b: ['medium', 'medium'] },
  { name: 'hard+hard vs medium+medium', a: ['hard', 'hard'], b: ['medium', 'medium'] },
];
const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
for (const c of cfgs) {
  const res = { sideA: 0, sideB: 0, draw: 0 }; const lens: number[] = []; let coordGap: number[] = []; let joins = 0, waits = 0, attacks = 0, msTick = 0, n = 0, staged = 0;
  for (const s of seeds) for (const o of [0, 1]) {
    const [p, q] = o === 0 ? [c.a, c.b] : [c.b, c.a];
    const diffs: Difficulty[] = [p[0], q[0], p[1], q[1]];
    const teams = [0, 1, 0, 1];
    const { w, says, marks, ms } = game(s, diffs, teams);
    msTick += ms; n++;
    if (w.winner < 0) { res.draw++; } else {
      const sideIsA = (w.winner === 0) === (o === 0);
      sideIsA ? res.sideA++ : res.sideB++;
    }
    lens.push(w.time);
    joins += says.filter((x) => x.text.startsWith('Roger')).length;
    waits += says.filter((x) => x.text.startsWith('Staged')).length;
    staged += says.filter((x) => x.text.startsWith('Sorry')).length;
    attacks += says.filter((x) => x.text.startsWith('Attacking')).length;
    for (const team of [0, 1]) {
      const firsts = [0, 2].map((pid) => pid).map((pid) => {
        const pl = team === 0 ? [0, 2] : [1, 3];
        return marks.find((m) => m.owner === (team === 0 ? pl[0] : pl[1]) && m.kind === 'attack');
      });
      const pa = team === 0 ? [0, 2] : [1, 3];
      const m0 = marks.find((m) => m.owner === pa[0] && m.kind === 'attack'), m1 = marks.find((m) => m.owner === pa[1] && m.kind === 'attack');
      if (m0 && m1) coordGap.push(Math.abs(m0.t - m1.t));
      void firsts;
    }
  }
  const avg = lens.reduce((x, y) => x + y, 0) / lens.length;
  coordGap = coordGap.sort((x, y) => x - y);
  const med = coordGap.length ? coordGap[coordGap.length >> 1] : NaN;
  console.log(`${c.name}: side1 ${res.sideA} - side2 ${res.sideB}, draw ${res.draw}, avgLen ${avg.toFixed(0)}s, allyAttackGapMedian ${med.toFixed(0)}s (n=${coordGap.length}), attackSays ${attacks}, rogerJoins ${joins}, stagedWaits ${waits}, sorry ${staged}, ${(msTick / n).toFixed(3)}ms/tick`);
}
