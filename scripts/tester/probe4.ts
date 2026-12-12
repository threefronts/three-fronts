import { cloneBalance } from '../../src/sim/config';
import { World } from '../../src/sim/world';
const w = new World([{ name: 'A', human: false, team: 0 }, { name: 'B', human: false, team: 1 }], 1, cloneBalance());
w.emitFx = false;
const s = { x: 104, z: 56 };
const A = [w.spawnUnit('tank', 0, s.x - 25, s.z - 2)];
const B = [w.spawnUnit('tank', 1, s.x + 25, s.z - 2)];
w.orderMove(A, s.x + 25, s.z, true); w.orderMove(B, s.x - 25, s.z, true);
const last = new Map<any, { x: number; y: number; z: number; vx: number; vz: number }>();
const out: string[] = [];
for (let i = 0; i < 30 * 40; i++) {
  w.step(1 / 30);
  const cur = new Set(w.projectiles);
  for (const [p, l] of last) if (!cur.has(p)) {
    const tgt = p.owner === 0 ? B[0] : A[0];
    const dx = l.x - tgt.x, dz = l.z - tgt.z;
    const along = (dx * l.vx + dz * l.vz) / Math.hypot(l.vx, l.vz), lat = (-dx * l.vz + dz * l.vx) / Math.hypot(l.vx, l.vz);
    out.push(`own${p.owner} along=${along.toFixed(2)} lat=${lat.toFixed(2)} dy=${(l.y - tgt.y).toFixed(2)} life=${p.life.toFixed(2)}`);
    last.delete(p);
  }
  for (const p of w.projectiles) last.set(p, { x: p.x, y: p.y, z: p.z, vx: p.vx, vz: p.vz });
}
console.log(out.slice(0, 20).join('\n'));
