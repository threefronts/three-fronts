import { needsWork } from '../buildings';
import { isAir, isInf } from '../config';
import { Building, newOrder, type CapturePoint, type Step, type Unit } from '../entities';
import type { Target } from '../combat';
import type { NavClass } from '../nav';
import { clamp } from '../rng';
import type { World } from '../world';
import { locks } from '../abilities';
import { repairs } from './economy';
import { release } from './garrison';
import { clearPlan, enqueue } from './plan';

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
    const [fx, fz] = slots[i], step = { k: attackMove ? 'attackMove' : 'move', x: fx, z: fz, cap } as const;
    if (enqueue(u, queue, step)) return;
    release(w, u, x, z); startMove(u, step);
    const o = u.order; o.x = x; o.z = z;
    o.field = isAir(u.kind) ? null : w.nav.field(navCls(u), x, z);
  });
}

// without a field yet: the unit asks for its own when it sets off
function startMove(u: Unit, s: Extract<Step, { k: 'move' | 'attackMove' }>) {
  const o = u.order; u.deployT = -1;
  o.type = s.k; o.x = o.fx = s.x; o.z = o.fz = s.z; o.cap = s.cap; o.target = null; o.building = null; o.field = null;
  if (s.k === 'move') u.target = null;
}

export function advancePlan(w: World, u: Unit) {
  if (!u.plan.length || u.order.type !== 'idle') return;
  if (u.garrison || u.ride) { u.plan = []; return; }
  const [s, ...rest] = u.plan;
  switch (s.k) {
    case 'move': case 'attackMove': startMove(u, s); break;
    case 'attack': if (s.t && (s.t instanceof Building || s.t.alive)) w.orderAttack([u], s.t, false, s.lock); break;
    case 'build': if (needsWork(s.b)) w.orderBuild([u], s.b); break;
    case 'recover': if (s.t) w.recover([u], s.t.id); break;
    case 'harvest': w.orderHarvest([u], s.p); break;
    case 'garrison': w.orderGarrison([u], s.b, true); break;
    case 'board': if (s.t) w.orderBoard([u], s.t, true); break;
    case 'deploy': if (u.deployT < 0) w.toggleDeploy([u]); break;
  }
  u.plan = rest;
}

// open ground within repair range of a building, nearest to the group first
function berths(w: World, b: Building, us: Unit[]) {
  const cx = us.reduce((s, u) => s + u.x, 0) / us.length, cz = us.reduce((s, u) => s + u.z, 0) / us.length, out: [number, number][] = [], gap = 3.4;
  for (let r = b.radius + 1.5; r < w.cfg.economy.repairRadius - 1; r += gap) for (let k = 0, n = Math.floor(Math.PI * 2 * r / gap); k < n; k++) {
    const x = b.cx + Math.cos(k / n * Math.PI * 2) * r, z = b.cz + Math.sin(k / n * Math.PI * 2) * r;
    if (x > 3 && z > 3 && x < w.size - 3 && z < w.size - 3 && !w.nav.isBlocked(0, x, z)) out.push([x, z]);
  }
  return out.sort((p, q) => Math.hypot(p[0] - cx, p[1] - cz) - Math.hypot(q[0] - cx, q[1] - cz));
}

export function orderRetreat(w: World, us: Unit[]) {
  const groups = new Map<Building, Unit[]>();
  for (const u of us) {
    const gap = (b: Building) => Math.hypot(b.cx - u.x, b.cz - u.z);
    const b = w.buildings.filter((e) => e.owner === u.owner && e.done && !e.dead && repairs(e)).sort((p, q) => gap(p) - gap(q))[0];
    if (b) groups.set(b, [...(groups.get(b) ?? []), u]); else orderMove(w, [u], w.players[u.owner].baseX, w.players[u.owner].baseZ);
  }
  for (const [b, g] of groups) {
    const spots = berths(w, b, g);
    g.forEach((u, i) => { const [x, z] = spots.length ? spots[i % spots.length] : [b.cx, b.cz]; clearPlan(u); release(w, u, x, z); startMove(u, { k: 'move', x, z, cap: Infinity }); });
  }
}

export function orderHarvest(w: World, us: Unit[], depot: CapturePoint | null, queue = false) {
  for (const u of us) {
    if ((u.kind !== 'truck' && u.kind !== 'worker') || enqueue(u, queue, { k: 'harvest', p: depot })) continue;
    release(w, u); u.order = newOrder(); u.order.type = 'harvest'; u.target = null;
    if (depot?.kind === 'supply' && depot.stock > 0 && depot !== u.depot) { u.depot = depot; u.phase = 0; }
  }
}

export function orderHold(us: Unit[]) {
  for (const u of us) {
    clearPlan(u);
    const o = u.order; o.type = 'hold'; o.target = null; o.building = null; o.field = null;
  }
}

export function orderGuard(w: World, us: Unit[], x: number, z: number, target: Unit | Building | null = null) {
  const step = spacing(us);
  us.forEach((u, i) => {
    clearPlan(u); release(w, u, x, z); u.deployT = -1;
    const r = step * Math.sqrt(i), a = i * 2.4;
    const o = u.order; o.type = 'guard'; o.x = x; o.z = z; o.target = target; o.building = null;
    o.fx = clamp(x + Math.cos(a) * r, 3, w.size - 3); o.fz = clamp(z + Math.sin(a) * r, 3, w.size - 3);
    o.field = null;
  });
}

export function orderScatter(w: World, us: Unit[]) {
  if (!us.length) return;
  const cx = us.reduce((s, u) => s + u.x, 0) / us.length, cz = us.reduce((s, u) => s + u.z, 0) / us.length;
  us.forEach((u, i) => {
    clearPlan(u); release(w, u, u.x, u.z); u.deployT = -1;
    const dx = u.x - cx, dz = u.z - cz, len = Math.hypot(dx, dz);
    const ang = len > 0.4 ? Math.atan2(dz, dx) : (i / us.length) * Math.PI * 2;
    const tx = clamp(u.x + Math.cos(ang) * 10, 3, w.size - 3), tz = clamp(u.z + Math.sin(ang) * 10, 3, w.size - 3);
    const o = u.order; o.type = 'move'; o.x = o.fx = tx; o.z = o.fz = tz; o.target = null; o.building = null; o.field = null; u.target = null;
  });
}

export function orderForceFire(w: World, us: Unit[], x: number, z: number, t: Target | null = null) {
  for (const u of us) {
    if (u === t) continue;
    clearPlan(u); release(w, u, x, z);
    const o = u.order; o.type = 'forceFire'; o.x = x; o.z = z; o.target = t; o.building = null; o.field = null;
    if (!t) u.target = null;
  }
}

export function orderAttack(w: World, us: Unit[], t: Target, queue = false, lock = false) {
  for (const u of us) {
    if (lock && !(locks(w, u) && !(t instanceof Building) && t.armor !== 'inf')) continue;
    if (enqueue(u, queue, { k: 'attack', t, lock })) continue;
    release(w, u, t.x, t.z); const o = u.order; o.type = 'attack'; o.target = t; o.field = null; o.lock = lock;
  }
}

export function setRally(w: World, pid: number, bid: number, x: number, z: number) {
  const b = w.bById.get(bid); if (b && b.owner === pid) b.rally = { x: clamp(x, 4, w.size - 4), z: clamp(z, 4, w.size - 4) };
}

export function stop(w: World, us: Unit[]) {
  for (const u of us) { clearPlan(u); release(w, u); u.order = newOrder(); u.target = null; }
}

export function addMarker(w: World, owner: number, kind: 'attack' | 'defend', x: number, z: number) {
  const p = w.players[owner]; if (!p) return;
  w.markers = w.markers.filter((m) => !(m.owner === owner && m.kind === kind));
  w.markers.push({ id: w.markerId++, kind, team: p.team, owner, x, z, t: w.time, ttl: 75 });
  w.emit({ t: 'marker', kind, x, z, owner });
}
