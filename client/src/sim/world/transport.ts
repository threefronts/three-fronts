import { carrySeats, isInf } from '../config';
import { newOrder, type Building, type Unit } from '../entities';
import { canLand, deployed } from '../abilities';
import { canEnter } from '../movement';
import type { NavClass } from '../nav';
import type { World } from '../world';
import { dismount, ejectUnit, evictWeakest, release, tunnelUnits } from './garrison';
import { orderMove } from './orders';
import { enqueue } from './plan';

export const carryCap = (w: World, v: Unit) => carrySeats(w.cfg, v.kind, w.players[v.owner]?.faction ?? '');
export const firePort = (w: World, v: Unit) => v.kind === 'apc' || v.kind === 'jeep' && w.players[v.owner]?.faction === 'aegis';
export const landed = (w: World, v: Unit) => v.kind !== 'chinook' || deployed(w, v);

export function land(w: World, v: Unit) {
  if (v.kind !== 'chinook' || v.deployT >= 0) return false;
  if (canLand(w, v.x, v.z)) { v.deployT = 0; v.order.field = null; return true; }
  if (v.order.type !== 'idle') return false;
  for (let r = 6; r <= 30; r += 6) for (let k = 0; k < 8; k++) {
    const x = v.x + Math.cos(k * Math.PI / 4) * r, z = v.z + Math.sin(k * Math.PI / 4) * r;
    if (canLand(w, x, z)) { orderMove(w, [v], x, z); return false; }
  }
  return false;
}

export function canBoard(w: World, u: Unit, v: Unit) {
  return v.alive && v.owner === u.owner && isInf(u.kind) && !u.ride && !v.garrison && !u.riders.length && v.riders.length < carryCap(w, v);
}

export function orderBoard(w: World, us: Unit[], v: Unit, swap = false, queue = false) {
  us = us.filter((u) => !enqueue(u, queue, { k: 'board', t: v }));
  if (swap && v.alive && !v.garrison) evictWeakest(v.riders, carryCap(w, v), us.filter((u) => isInf(u.kind) && u.owner === v.owner && !u.ride).length, (r) => dismount(w, r, v.riders.length));
  for (const u of us) {
    if (!canBoard(w, u, v)) continue;
    release(w, u, v.x, v.z); u.deployT = -1;
    const o = u.order; o.type = 'board'; o.target = v; o.building = null; o.x = v.x; o.z = v.z; o.field = w.nav.field(1, v.x, v.z);
  }
}

export function board(w: World, u: Unit, v: Unit) {
  if (!canBoard(w, u, v)) return;
  u.ride = v; v.riders.push(u); u.order = newOrder(); u.target = null; u.x = v.x; u.z = v.z;
  w.emit({ t: 'board', x: v.x, z: v.z, owner: u.owner, id: v.id });
}

export function unloadApc(w: World, vs: Unit[]) {
  for (const v of vs) {
    if (!v.riders.length) continue;
    if (!landed(w, v)) { if (v.deployT >= 0 || land(w, v)) { const o = v.order; o.type = 'unload'; o.fx = v.x; o.fz = v.z; } continue; }
    v.riders.slice().forEach((u, k) => dismount(w, u, k)); w.emit({ t: 'unload', x: v.x, z: v.z, owner: v.owner, id: v.id });
  }
}

export function orderUnload(w: World, vs: Unit[]) {
  for (const v of vs) {
    if (!carryCap(w, v) || !v.riders.length) continue;
    const o = v.order, moving = o.type === 'move' || o.type === 'attackMove', enRoute = moving && Math.hypot(o.fx - v.x, o.fz - v.z) > 6;
    if (enRoute) o.type = 'unload'; else unloadApc(w, [v]);
  }
}

export function unload(w: World, pid: number, bid: number) {
  const b = w.bById.get(bid);
  if (!b) { const v = w.units.find((u) => u.id === bid && u.owner === pid && u.alive); if (v) orderUnload(w, [v]); return; }
  if (b.dead) return;
  if (b.type === 'tunnel') { if (b.owner === pid) tunnelUnits(w, pid).forEach((u, i) => { ejectUnit(w, u, b, i); toRally(w, u, b); }); return; }
  b.garrison.filter((u) => u.owner === pid).forEach((u) => ejectUnit(w, u, b));
}

export function unloadOne(w: World, pid: number, bid: number, uid: number) {
  const u = w.units.find((x) => x.id === uid && x.owner === pid && x.alive); if (!u) return;
  if (u.ride) { if (u.ride.id === bid) dismount(w, u, u.ride.riders.length); return; }
  const b = w.bById.get(bid); if (!b || b.dead || !u.garrison) return;
  if (b.type === 'tunnel' ? u.garrison.type === 'tunnel' && b.owner === pid : u.garrison === b) { ejectUnit(w, u, b, b.type === 'tunnel' ? u.id % 10 : -1); toRally(w, u, b); }
}

function toRally(w: World, u: Unit, b: Building) {
  if (b.type === 'tunnel' && b.rally) orderMove(w, [u], b.rally.x, b.rally.z);
}

export function enterGarrison(w: World, u: Unit, b: Building) {
  if (!canEnter(u, b, w)) return;
  if (b.type === 'tunnel') { u.garrison = b; u.x = b.cx; u.z = b.cz; u.order = newOrder(); u.target = null; w.emit({ t: 'tunnel', x: b.cx, z: b.cz, owner: u.owner }); return; }
  u.garrison = b; b.garrison.push(u); u.x = b.cx; u.z = b.cz; u.order = newOrder(); u.target = null;
}

export function orderGarrison(w: World, us: Unit[], b: Building, swap = false, queue = false) {
  us = us.filter((u) => !enqueue(u, queue, { k: 'garrison', b }));
  const pid = us[0]?.owner ?? -1, tun = b.type === 'tunnel', occ = tun ? tunnelUnits(w, pid) : b.garrison;
  if (swap && !b.dead && b.done && occ.every((g) => g.owner === pid)) evictWeakest(occ, b.capacity, us.filter((u) => tun ? b.owner === pid && u.armor !== 'air' && u.garrison?.type !== 'tunnel' : isInf(u.kind) && u.garrison !== b).length, (g) => unloadOne(w, pid, b.id, g.id));
  for (const u of us) {
    if (!canEnter(u, b, w) || u.garrison === b) continue;
    release(w, u, b.cx, b.cz); const o = u.order; o.type = 'garrison'; o.building = b; o.x = b.cx; o.z = b.cz;
    o.field = w.nav.field((isInf(u.kind) ? 1 : 0) as NavClass, b.cx, b.cz);
  }
}
