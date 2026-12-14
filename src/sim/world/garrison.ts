import { B } from '../config';
import type { Building, Unit } from '../entities';
import { clamp } from '../rng';
import type { World } from '../world';

export function tunnels(w: World, pid: number) {
  return w.buildings.filter((b) => b.type === 'tunnel' && b.owner === pid && b.done && !b.dead);
}

export function tunnelUnits(w: World, pid: number) {
  return w.units.filter((u) => u.alive && u.owner === pid && u.garrison?.type === 'tunnel');
}

export function evictWeakest(occ: Unit[], cap: number, incoming: number, out: (u: Unit) => void) {
  occ.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.id - b.id).slice(0, Math.max(0, incoming - (cap - occ.length))).forEach(out);
}

export function dismount(w: World, u: Unit, k = 0) {
  const v = u.ride; if (!v || (v.alive && v.armor === 'air')) return;
  v.riders.splice(v.riders.indexOf(u), 1); u.ride = null;
  const a = v.heading + Math.PI + (k - 2) * 0.6, r = (v.kind === 'chinook' ? 6 : 3.2) + (k & 1) * 1.4 + (k >> 2) * 1.2;
  let x = clamp(v.x + Math.cos(a) * r, 3, w.size - 3), z = clamp(v.z + Math.sin(a) * r, 3, w.size - 3);
  if (w.nav.isBlocked(1, x, z)) { x = v.x; z = v.z; }
  u.x = u.px = x; u.z = u.pz = z; u.y = u.py = w.terrain.heightAt(x, z); u.heading = v.heading;
}

export function ejectUnit(w: World, u: Unit, b: Building, k = -1) {
  const i = b.garrison.indexOf(u); if (i >= 0) b.garrison.splice(i, 1);
  u.garrison = null;
  if (k >= 0) { const a = (b.dir ?? 0) + k * 2.4, r = Math.max(b.w, b.d) + 2 + Math.sqrt(k) * 1.6; u.x = clamp(b.cx + Math.cos(a) * r, 3, w.size - 3); u.z = clamp(b.cz + Math.sin(a) * r, 3, w.size - 3); if (k === 0) w.emit({ t: 'tunnel', x: b.cx, z: b.cz, owner: u.owner }); }
  else if (b.dir !== null) {
    const dx = Math.cos(b.dir), dz = Math.sin(b.dir), r = Math.abs(dx) * (b.w * B / 2) + Math.abs(dz) * (b.d * B / 2) + 2.5 + w.rng.range(0, 1.5);
    u.x = clamp(b.cx + dx * r, 3, w.size - 3); u.z = clamp(b.cz + dz * r, 3, w.size - 3);
  } else { u.x = clamp(b.cx + w.rng.range(-1, 1), 3, w.size - 3); u.z = clamp(b.gz + b.d * B + 2 + w.rng.range(0, 2), 3, w.size - 3); }
  u.y = w.terrain.heightAt(u.x, u.z); u.px = u.x; u.pz = u.z; u.py = u.y;
}

export function release(w: World, u: Unit, x = u.x, z = u.z) {
  if (u.ride) { dismount(w, u); return; }
  const g = u.garrison; if (!g) return;
  if (g.type !== 'tunnel') { ejectUnit(w, u, g); return; }
  const exit = tunnels(w, u.owner).sort((a, b) => Math.hypot(a.cx - x, a.cz - z) - Math.hypot(b.cx - x, b.cz - z))[0] ?? g;
  ejectUnit(w, u, exit, (u.id % 10));
}
