import { cloneBalance } from '../../src/sim/config';
import { World } from '../../src/sim/world';
const w = new World([{ name: 'A', human: false, team: 0 }, { name: 'B', human: false, team: 1 }], 1, cloneBalance());
w.emitFx = false;
const s = { x: 104, z: 56 };
const A = [w.spawnUnit('tank', 0, s.x - 25, s.z - 2)];
const B = [w.spawnUnit('tank', 1, s.x + 25, s.z - 2)];
w.orderMove(A, s.x + 25, s.z, true); w.orderMove(B, s.x - 25, s.z, true);
let prev = new Set<any>();
for (let i = 0; i < 30 * 12; i++) {
  w.step(1 / 30);
  const cur = new Set(w.projectiles);
  for (const p of prev) if (!cur.has(p)) {
    const d = Math.hypot(p.px - B[0].x, p.pz - B[0].z), dA = Math.hypot(p.px - A[0].x, p.pz - A[0].z);
    console.log(`t=${w.time.toFixed(2)} boom at (${p.px.toFixed(1)},${p.py.toFixed(1)},${p.pz.toFixed(1)}) life=${p.life.toFixed(2)} dB=${d.toFixed(2)} dA=${dA.toFixed(2)} tankB y=${B[0].y.toFixed(2)} hpA=${A[0].hp.toFixed(0)} hpB=${B[0].hp.toFixed(0)} owner=${p.owner}`);
  }
  prev = cur;
}
