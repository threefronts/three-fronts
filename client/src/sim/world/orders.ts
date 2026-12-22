import { isAir, isInf } from '../config';
import { Building, newOrder, type CapturePoint, type Unit } from '../entities';
import type { Target } from '../combat';
import type { NavClass } from '../nav';
import { clamp } from '../rng';
import type { World } from '../world';
import { release } from './garrison';

const navCls = (u: Unit) => (isInf(u.kind) ? 1 : 0) as NavClass;

const spacing = (us: Unit[]) => (us.some((u) => !isInf(u.kind) && !isAir(u.kind)) ? 3.4 : 2.6);

// a bunched group keeps its shape and moves at its slowest ground member's speed; a scattered one converges on a spiral
function formation(w: World, us: Unit[], x: number, z: number) {
  const n = us.length, cx = us.reduce((s, u) => s + u.x, 0) / n, cz = us.reduce((s, u) => s + u.z, 0) / n;
  const keep = n > 1 && us.every((u) => Math.hypot(u.x - cx, u.z - cz) <= w.cfg.move.formation);
  const cap = keep ? Math.min(...us.filter((u) => !isAir(u.kind)).map((u) => w.def(u.owner, u.kind).speed)) : Infinity;
  const step = spacing(us), slots = us.map((u, i): [number, number] => {
    if (keep) { const fx = clamp(x + u.x - cx, 3, w.size - 3), fz = clamp(z + u.z - cz, 3, w.size - 3); if (isAir(u.kind) || !w.nav.isBlocked(navCls(u), fx, fz)) return [fx, fz]; }
    const r = step * Math.sqrt(i), a = i * 2.4;
    return [clamp(x + Math.cos(a) * r, 3, w.size - 3), clamp(z + Math.sin(a) * r, 3, w.size - 3)];
  });
  return { cap, slots };
}

export function orderMove(w: World, us: Unit[], x: number, z: number, attackMove = false, queue = false) {
  if (!us.length) return;
  const { cap, slots } = formation(w, us, x, z);
  us.forEach((u, i) => {
    const [fx, fz] = slots[i], o = u.order; o.cap = cap;
    if (queue && (o.type === 'move' || o.type === 'attackMove')) {
      if (!o.waypoints) o.waypoints = [];
      o.waypoints.push([fx, fz]);
      return;
    }
    release(w, u, x, z); u.deployT = -1;
    o.type = attackMove ? 'attackMove' : 'move'; o.x = x; o.z = z; o.target = null; o.building = null; o.waypoints = [];
    o.fx = fx; o.fz = fz;
    o.field = isAir(u.kind) ? null : w.nav.field(navCls(u), x, z);
    if (!attackMove) u.target = null;
  });
}

export function orderHarvest(w: World, us: Unit[], depot: CapturePoint | null) {
  for (const u of us) {
    if (u.kind !== 'truck' && u.kind !== 'worker') continue;
    release(w, u); u.order = newOrder(); u.order.type = 'harvest'; u.target = null;
    if (depot?.kind === 'supply' && depot.stock > 0 && depot !== u.depot) { u.depot = depot; u.phase = 0; }
  }
}

export function orderHold(us: Unit[]) {
  for (const u of us) {
    const o = u.order; o.type = 'hold'; o.target = null; o.building = null; o.waypoints = []; o.field = null;
  }
}

export function orderGuard(w: World, us: Unit[], x: number, z: number, target: Unit | Building | null = null) {
  const step = spacing(us);
  us.forEach((u, i) => {
    release(w, u, x, z); u.deployT = -1;
    const r = step * Math.sqrt(i), a = i * 2.4;
    const o = u.order; o.type = 'guard'; o.x = x; o.z = z; o.target = target; o.building = null; o.waypoints = [];
    o.fx = clamp(x + Math.cos(a) * r, 3, w.size - 3); o.fz = clamp(z + Math.sin(a) * r, 3, w.size - 3);
    o.field = null;
  });
}

export function orderScatter(w: World, us: Unit[]) {
  if (!us.length) return;
  const cx = us.reduce((s, u) => s + u.x, 0) / us.length, cz = us.reduce((s, u) => s + u.z, 0) / us.length;
  us.forEach((u, i) => {
    release(w, u, u.x, u.z); u.deployT = -1;
    const dx = u.x - cx, dz = u.z - cz, len = Math.hypot(dx, dz);
    const ang = len > 0.4 ? Math.atan2(dz, dx) : (i / us.length) * Math.PI * 2;
    const tx = clamp(u.x + Math.cos(ang) * 10, 3, w.size - 3), tz = clamp(u.z + Math.sin(ang) * 10, 3, w.size - 3);
    const o = u.order; o.type = 'move'; o.x = o.fx = tx; o.z = o.fz = tz; o.target = null; o.building = null; o.waypoints = []; o.field = null; u.target = null;
  });
}

export function orderForceFire(w: World, us: Unit[], x: number, z: number, t: Target | null = null) {
  for (const u of us) {
    if (u === t) continue;
    release(w, u, x, z);
    const o = u.order; o.type = 'forceFire'; o.x = x; o.z = z; o.target = t; o.building = null; o.waypoints = []; o.field = null;
    if (!t) u.target = null;
  }
}

export function orderAttack(w: World, us: Unit[], t: Target) {
  for (const u of us) { release(w, u, t.x, t.z); const o = u.order; o.type = 'attack'; o.target = t; o.field = null; }
}

export function setRally(w: World, pid: number, bid: number, x: number, z: number) {
  const b = w.bById.get(bid); if (b && b.owner === pid) b.rally = { x: clamp(x, 4, w.size - 4), z: clamp(z, 4, w.size - 4) };
}

export function stop(w: World, us: Unit[]) {
  for (const u of us) { release(w, u); u.order = newOrder(); u.target = null; }
}

export function addMarker(w: World, owner: number, kind: 'attack' | 'defend', x: number, z: number) {
  const p = w.players[owner]; if (!p) return;
  w.markers = w.markers.filter((m) => !(m.owner === owner && m.kind === kind));
  w.markers.push({ id: w.markerId++, kind, team: p.team, owner, x, z, t: w.time, ttl: 75 });
  w.emit({ t: 'marker', kind, x, z, owner });
}
