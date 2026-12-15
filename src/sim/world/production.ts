import { B, HERO, UNIT_REQUIRES, isHero, type UnitKind } from '../config';
import { unitAllowed } from '../factions';
import { bump, type Building } from '../entities';
import { surging } from '../habits';
import { clamp } from '../rng';
import type { World } from '../world';
import { hasBuilding } from './construction';
import { gridSpeed } from './economy';
import { READY, type BlockReason } from './locks';
import { orderMove } from './orders';
import { heroOf, spawnUnit, unitCost, unitDef } from './units';

const PRODUCTION_REFUND = 0.5;

export function heroQueued(w: World, pid: number) {
  return w.buildings.some((b) => b.owner === pid && !b.dead && b.queue.some((q) => isHero(q.kind)));
}

export function heroLock(w: World, pid: number): BlockReason {
  const p = w.players[pid]; if (!p || p.defeated) return 'Unavailable';
  if (heroOf(w, pid) || heroQueued(w, pid)) return 'Hero already deployed';
  if (p.heroCd > 0) return `Available in ${Math.ceil(p.heroCd)}s`;
  return hasBuilding(w, pid, UNIT_REQUIRES[HERO[p.faction]]!) ? READY : 'Requires techlab';
}

export function canBuildHero(w: World, pid: number) {
  const p = w.players[pid];
  return !heroLock(w, pid) && w.allows(pid, 'units', HERO[p.faction]) && p.money >= unitCost(w, pid, HERO[p.faction]);
}

export function queueUnit(w: World, pid: number, kind: UnitKind, bid = -1, cap = w.cfg.economy.queueMax): boolean {
  const p = w.players[pid], d = unitDef(w, pid, kind), req = UNIT_REQUIRES[kind], cost = unitCost(w, pid, kind);
  if (!p || p.defeated || p.money < cost || (req && !hasBuilding(w, pid, req)) || !w.allows(pid, 'units', kind) || !unitAllowed(p.faction, kind) || (isHero(kind) && heroLock(w, pid))) return false;
  let best: Building | null = null;
  for (const b of w.buildings) if (b.owner === pid && (bid < 0 || b.id === bid) && d.producedBy.includes(b.type) && !b.dead && b.done && b.queue.length < cap && (!best || b.queue.length < best.queue.length)) best = b;
  if (!best) return false;
  p.money -= cost; p.spent += cost; best.queue.push({ kind, t: d.buildTime, paid: cost }); return true;
}

export function dequeue(w: World, pid: number, bid: number, index: number) {
  const b = w.bById.get(bid), p = w.players[pid]; if (!b || !p || b.owner !== pid) return;
  const i = index < 0 ? b.queue.length - 1 : index, q = b.queue[i]; if (!q) return;
  const cost = q.paid ?? unitCost(w, pid, q.kind), inProduction = i === 0, back = inProduction ? Math.round(cost * PRODUCTION_REFUND) : cost;
  b.queue.splice(i, 1); p.money += back; p.spent -= back;
}

export function setRepeat(w: World, pid: number, bid: number, on: boolean) {
  const b = w.bById.get(bid); if (b && b.owner === pid) b.repeat = on;
}

export function produce(w: World, b: Building, dt: number) {
  const q = b.queue[0]; if (!q || b.owner < 0) return;
  if (w.players[b.owner].defeated) return;
  q.t -= dt * (0.5 + 0.5 * b.frac) * (surging(w, b.owner) ? w.cfg.fx.morale.surgeSpeed : 1) * gridSpeed(w, b.owner);
  if (q.t > 0) return;
  const p = w.players[b.owner]; b.queue.shift(); deploy(w, b, q.kind); p.made++; bump(p.tally.made, q.kind);
  if (b.repeat && !b.queue.length && !isHero(q.kind)) queueUnit(w, b.owner, q.kind, b.id);
}

export function deploy(w: World, b: Building, kind: UnitKind) {
  const mid = w.size / 2, S = w.size;
  let dx: number, dz: number, x: number, z: number;
  if (b.dir !== null) {
    dx = Math.cos(b.dir); dz = Math.sin(b.dir);
    const reach = Math.abs(dx) * (b.w * B / 2) + Math.abs(dz) * (b.d * B / 2) + 3.5;
    x = clamp(b.cx + dx * reach + w.rng.range(-1.5, 1.5), 4, S - 4);
    z = clamp(b.cz + dz * reach + w.rng.range(-1.5, 1.5), 4, S - 4);
  } else {
    dx = Math.sign((b.rally?.x ?? mid) - b.cx) || 1; dz = Math.sign((b.rally?.z ?? mid) - b.cz) || 1;
    x = clamp(b.cx + dx * (b.w * B / 2 + 4) + w.rng.range(-2, 2), 4, S - 4);
    z = clamp(b.cz + dz * (b.d * B / 2 + 4) + w.rng.range(-2, 2), 4, S - 4);
  }
  const u = spawnUnit(w, kind, b.owner, x, z);
  if (b.dir !== null) u.heading = b.dir;
  if (kind === 'worker' && b.type === 'supplycenter') u.order.type = 'harvest';
  else if (kind !== 'truck' && ((kind !== 'builder' && kind !== 'worker') || b.rally)) orderMove(w, [u], b.rally?.x ?? clamp(x + dx * 10, 4, S - 4), b.rally?.z ?? clamp(z + dz * 10, 4, S - 4), !!b.rally);
  w.emit({ t: 'spawn', x, z, owner: b.owner, k: kind }); if (isHero(kind)) w.emit({ t: 'heroReady', x, z, k: kind, owner: b.owner });
  return u;
}
