import { cloneBalance, type UnitKind } from '../../src/sim/config';
import { World } from '../../src/sim/world';
import type { Unit } from '../../src/sim/entities';
const [ka, kb] = (process.argv[2] ?? 'tank,tank').split(',') as UnitKind[];
const w = new World([{ name: 'A', human: false, team: 0 }, { name: 'B', human: false, team: 1 }], 1, cloneBalance());
w.emitFx = false;
let best = { x: 128, z: 128 }, bo = -1;
for (let z = 40; z <= 216; z += 8) for (let x = 40; x <= 216; x += 8) {
  if (w.buildings.some((b) => Math.hypot(b.cx - x, b.cz - z) < 30) || w.points.some((p) => Math.hypot(p.x - x, p.z - z) < 20)) continue;
  let ok = 0; for (let dx = -30; dx <= 30; dx += 6) for (let dz = -6; dz <= 6; dz += 6) { const x2 = x + dx, z2 = z + dz; if (w.terrain.heightAt(x2, z2) > w.terrain.waterLevel + 1.5 && w.terrain.slopeAt(x2, z2, 3) < 0.3 && !w.nav.isBlocked(0, x2, z2)) ok++; }
  if (ok > bo) { bo = ok; best = { x, z }; }
}
const s = best;
const A = [w.spawnUnit(ka, 0, s.x - 25, s.z - 2), w.spawnUnit(ka, 0, s.x - 25, s.z + 2)];
const B = [w.spawnUnit(kb, 1, s.x + 25, s.z - 2), w.spawnUnit(kb, 1, s.x + 25, s.z + 2)];
w.orderMove(A, s.x + 25, s.z, true); w.orderMove(B, s.x - 25, s.z, true);
const fmt = (u: Unit) => `${u.owner}:${u.kind}#${u.id} hp${u.hp.toFixed(0)} pos(${u.x.toFixed(1)},${u.z.toFixed(1)}) ord=${u.order.type} tgt=${u.target ? (u.target as Unit).id ?? 'bld' : '-'} cd=${u.cd.toFixed(1)} stuck=${u.stuck.toFixed(1)} h=${u.heading.toFixed(2)} tur=${u.turret.toFixed(2)}`;
for (let i = 0; i < 30 * 120; i++) {
  w.step(1 / 30);
  if (i % (30 * 15) === 0) { console.log(`t=${w.time.toFixed(0)} spot=${s.x.toFixed(0)},${s.z.toFixed(0)} proj=${w.projectiles.length}`); [...A, ...B].forEach((u) => console.log('  ' + fmt(u))); }
}
