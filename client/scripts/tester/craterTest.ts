import { cloneBalance, type UnitKind } from '../../src/sim/config';
import { World } from '../../src/sim/world';
function run(seed: number, craterScale: number, ka: UnitKind, kb: UnitKind) {
  const cfg = cloneBalance(); cfg.terrain.craterScale = craterScale;
  const w = new World([{ name: 'A', human: false, team: 0 }, { name: 'B', human: false, team: 1 }], seed, cfg);
  w.emitFx = false;
  const dmg = [0, 0], shots = [0, 0];
  const sp = w.spawnProj.bind(w); w.spawnProj = (p) => { shots[p.owner]++; sp(p); };
  const du = w.damageUnit.bind(w); w.damageUnit = (u, d, by) => { if (u.alive && by >= 0) dmg[by] += Math.min(d, u.hp); du(u, d, by); };
  const s = { x: 104, z: 56 };
  const A = [w.spawnUnit(ka, 0, s.x - 25, s.z - 2), w.spawnUnit(ka, 0, s.x - 25, s.z + 2)];
  const B = [w.spawnUnit(kb, 1, s.x + 25, s.z - 2), w.spawnUnit(kb, 1, s.x + 25, s.z + 2)];
  w.orderMove(A, s.x + 25, s.z, true); w.orderMove(B, s.x - 25, s.z, true);
  for (let i = 0; i < 30 * 60; i++) w.step(1 / 30);
  return { dpsA: (dmg[0] / Math.max(1, shots[0])).toFixed(1), dpsB: (dmg[1] / Math.max(1, shots[1])).toFixed(1), shots: shots.join('/'), dmg: dmg.map((x) => x.toFixed(0)).join('/') };
}
for (const cs of [0.1, 0.25, 0.5]) for (const seed of [1, 2]) console.log(`craterScale=${cs} seed=${seed} tank vs tank (60s):`, run(seed, cs, 'tank', 'tank'));
