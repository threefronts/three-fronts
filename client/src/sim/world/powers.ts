import { isHero, SORTIES, type PowerKind, type UnitKind } from '../config';
import { bump, type Player } from '../entities';
import { powerRequires } from '../factions';
import { addMorale } from '../habits';
import type { World } from '../world';
import { hasBuilding } from './construction';
import { promote } from './damage';
import { picked } from './general';
import { orderMove } from './orders';
import { board, orderUnload } from './transport';
import { spawnUnit } from './units';

const NEEDS_SIGHT: PowerKind[] = ['paradrop', 'ambush', 'airlift'];
const SORTIE_NEAR = 6;
const LIFT_CARGO: UnitKind[] = ['squad', 'squad', 'rpg', 'rpg'], LIFT_ARRIVE = 8, LIFT_GONE = 14;
const SECONDS_PER_DROP_TIER = 300, MAX_DROP_TIER = 3;
const dropTier = (w: World) => Math.min(MAX_DROP_TIER, Math.floor(w.time / SECONDS_PER_DROP_TIER));
const withTierExtras = (w: World, kinds: UnitKind[]) => [...kinds, ...kinds.slice(0, dropTier(w))];
export const granted = (w: World, pid: number, kind: PowerKind) => !!w.allowed && w.allowed.pid === pid && !!w.allowed.powers?.includes(kind);

export function canPower(w: World, pid: number, kind: PowerKind) {
  const p = w.players[pid];
  return !!p && !p.defeated && (p.cd[kind] ?? 0) <= 0 && (granted(w, pid, kind) || (w.allows(pid, 'powers', kind) && picked(p, kind) && hasBuilding(w, pid, powerRequires(p.faction, kind, !w.skirmish)))) && (!SORTIES.includes(kind) || !!hqOf(w, pid));
}

export function usePower(w: World, pid: number, kind: PowerKind, x: number, z: number, x2 = x, z2 = z): boolean {
  if (!canPower(w, pid, kind)) return false;
  const p = w.players[pid];
  if (NEEDS_SIGHT.includes(kind) && !w.visible(p.team, x, z)) return false;
  p.cd[kind] = w.cfg.powers[kind].cooldown * p.eff.powerCooldown; bump(p.tally.powers, kind);
  unleashPower(w, pid, kind, x, z, x2, z2);
  return true;
}

export function unleashPower(w: World, pid: number, kind: PowerKind, x: number, z: number, x2 = x, z2 = z) {
  const p = w.players[pid], P = w.cfg.powers;
  switch (kind) {
    case 'repair': case 'frenzy': healOrBuff(w, pid, kind, x, z); break;
    case 'storm': zone(w, p, 'storm', x, z, P.storm.radius, P.storm.duration); break;
    case 'smoke': zone(w, p, 'smoke', x, z, P.smoke.radius, P.smoke.duration); break;
    case 'flare': zone(w, p, 'flare', x, z, P.flare.radius, P.flare.duration); reveal(w, p, x, z, P.flare.radius, P.flare.duration); break;
    case 'reveal': reveal(w, p, x, z, P.reveal.radius, P.reveal.duration); break;
    case 'scan': reveal(w, p, x, z, P.scan.radius, P.scan.duration, true); break;
    case 'drone': reveal(w, p, x, z, P.drone.radius, P.drone.duration); w.emit({ t: 'drone', x, z, d: P.drone.duration, owner: pid }); break;
    case 'barrage': volley(w, pid, x, z, P.barrage.shells, P.barrage.radius, P.barrage.dmg, P.barrage.splash, P.barrage.delay, P.barrage.duration, 'shell'); break;
    case 'precision': volley(w, pid, x, z, P.precision.missiles, P.precision.radius, P.precision.dmg, P.precision.splash, P.precision.delay, 0.6, 'bomb'); break;
    case 'scud': volley(w, pid, x, z, P.scud.rockets, P.scud.radius, P.scud.dmg, P.scud.splash, P.scud.delay, 1.2, 'shell'); break;
    case 'fuelair': flyover(w, pid, x, z, P.fuelair.delay); volley(w, pid, x, z, 1, 0, P.fuelair.dmg, P.fuelair.radius, P.fuelair.delay, 0, 'bomb'); break;
    case 'carpet': case 'strafe': run(w, pid, kind, x, z, x2, z2); break;
    case 'paradrop': flyover(w, pid, x, z, P.paradrop.delay, 'cargo'); drop(w, pid, x, z, ['squad', 'squad', 'rpg'], P.paradrop.delay); break;
    case 'ambush': drop(w, pid, x, z, ['squad', 'squad', 'squad', 'squad'], 0); w.emit({ t: 'ambush', x, z, owner: pid, power: true }); break;
    case 'conscript': conscript(w, p, pid); break;
    case 'promote': fieldPromotion(w, pid, x, z); break;
    case 'airlift': airlift(w, pid, x, z); break;
  }
}

function healOrBuff(w: World, pid: number, kind: 'repair' | 'frenzy', x: number, z: number) {
  const R = w.cfg.powers[kind].radius, cr = w.cfg.powers.repair, cf = w.cfg.powers.frenzy;
  for (const u of w.units) if (u.alive && u.owner === pid && Math.hypot(u.x - x, u.z - z) <= R) { if (kind === 'repair') u.hp = Math.min(u.maxHp, u.hp + u.maxHp * cr.heal); else u.buffT = cf.duration; }
  if (kind === 'repair') for (const b of w.buildings) if (b.owner === pid && !b.dead && Math.hypot(b.cx - x, b.cz - z) <= R + b.radius) { const L = b.level; for (let i = 0; i < b.total; i++) if (b.alive[i]) b.hp[i] = Math.min(L, b.hp[i] + b.maxBlockHp * cr.heal); b.dirty = true; }
  w.emit({ t: kind, x, z, r: R, owner: pid });
}

function zone(w: World, p: Player, kind: 'storm' | 'smoke' | 'flare', x: number, z: number, r: number, d: number) {
  w.zones.push({ kind, team: p.team, owner: p.id, x, z, r, until: w.time + d }); w.visT = 99;
  if (kind !== 'flare') w.emit({ t: kind, x, z, r, d, owner: p.id });
}

function reveal(w: World, p: Player, x: number, z: number, r: number, d: number, detect = false) {
  w.reveals.push({ team: p.team, x, z, r, until: w.time + d, detect }); w.visT = 99;
  w.emit({ t: 'reveal', x, z, r, owner: p.id });
}

function volley(w: World, pid: number, x: number, z: number, n: number, R: number, dmg: number, splash: number, delay: number, span: number, kind: 'shell' | 'bomb') {
  w.emit({ t: 'incoming', x, z, r: Math.max(R, splash), d: delay + span, owner: pid });
  for (let i = 0; i < n; i++) {
    const a = w.rng.range(0, 6.283), r = Math.sqrt(w.rng.next()) * R;
    w.schedule(delay + (i / n) * span, { k: 'shell', x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, dmg, splash, w: kind, pid });
  }
}

function flyover(w: World, pid: number, x: number, z: number, delay: number, plane: 'bomber' | 'cargo' = 'bomber') {
  const p = w.players[pid]; let dx = x - p.baseX, dz = z - p.baseZ; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  const speed = w.cfg.powers.carpet.speed;
  w.emit({ t: 'bomber', x0: x - dx * 70, z0: z - dz * 70, x1: x + dx * 70, z1: z + dz * 70, speed, delay: delay - 70 / speed, owner: pid, plane });
}

const hqOf = (w: World, pid: number) => w.buildings.find((b) => b.owner === pid && b.type === 'hq' && !b.dead);

function edgeNear(w: World, x: number, z: number): [number, number] {
  const S = w.size, m = 3, d = [x, S - x, z, S - z], i = d.indexOf(Math.min(...d));
  return i === 0 ? [m, z] : i === 1 ? [S - m, z] : i === 2 ? [x, m] : [x, S - m];
}

function run(w: World, pid: number, kind: 'carpet' | 'strafe', x: number, z: number, x2: number, z2: number) {
  const cc = w.cfg.powers[kind], p = w.players[pid], hq = hqOf(w, pid), [hx, hz] = edgeNear(w, hq?.cx ?? p.baseX, hq?.cz ?? p.baseZ);
  let dx = x2 - x, dz = z2 - z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  const ex = x + dx * cc.length, ez = z + dz * cc.length, far = w.size * 2;
  const v = spawnUnit(w, kind === 'carpet' ? 'bomber' : 'heli', pid, hx, hz); v.locked = true; v.heading = Math.atan2(z - hz, x - hx);
  orderMove(w, [v], x, z);
  w.sorties.push({ v, kind, x, z, dx, dz, n: 0, ox: ex + dx * far, oz: ez + dz * far, phase: 0 });
  const eta = Math.hypot(x - hx, z - hz) / w.def(pid, v.kind).speed + cc.length / 2 / w.def(pid, v.kind).speed;
  w.emit({ t: 'incoming', x: x + dx * cc.length / 2, z: z + dz * cc.length / 2, r: cc.length / 2, d: eta, owner: pid });
}

export function stepSorties(w: World) {
  for (const s of w.sorties) {
    const v = s.v, cc = w.cfg.powers[s.kind]; if (!v.alive) continue;
    if (s.phase === 0 && Math.hypot(v.x - s.x, v.z - s.z) < SORTIE_NEAR) { orderMove(w, [v], s.x + s.dx * cc.length, s.z + s.dz * cc.length); s.phase = 1; }
    if (s.phase === 1) {
      const along = (v.x - s.x) * s.dx + (v.z - s.z) * s.dz;
      for (; s.n < cc.bombs && along >= (s.n / (cc.bombs - 1)) * cc.length - SORTIE_NEAR; s.n++) {
        const d = (s.n / (cc.bombs - 1)) * cc.length, lat = w.rng.range(-2.5, 2.5);
        w.schedule(0.5, { k: 'shell', x: s.x + s.dx * d - s.dz * lat, z: s.z + s.dz * d + s.dx * lat, dmg: cc.dmg, splash: cc.splash, w: 'bomb', pid: v.owner });
      }
      if (s.n >= cc.bombs) { orderMove(w, [v], s.ox, s.oz); s.phase = 2; }
    } else if (s.phase === 2 && v.order.type === 'idle') v.alive = false;
  }
  w.sorties = w.sorties.filter((s) => s.v.alive);
}

function drop(w: World, pid: number, x: number, z: number, kinds: UnitKind[], delay: number) {
  const all = withTierExtras(w, kinds), rank = dropTier(w);
  all.forEach((kind, i) => { const a = (i / all.length) * 6.283; w.schedule(delay, { k: 'drop', kind, pid, x: x + Math.cos(a) * 3, z: z + Math.sin(a) * 3, rank }); });
}

function conscript(w: World, p: Player, pid: number) {
  const bs = w.buildings.filter((b) => b.owner === pid && b.type === 'barracks' && b.done && !b.dead);
  const b = bs.sort((a, c) => Math.hypot(a.cx - p.baseX, a.cz - p.baseZ) - Math.hypot(c.cx - p.baseX, c.cz - p.baseZ))[0]; if (!b) return;
  drop(w, pid, b.cx + b.radius + 3, b.cz, ['squad', 'squad', 'squad'], 0);
  if (p.faction === 'dominion') addMorale(w, pid, w.cfg.powers.conscript.morale);
}

function fieldPromotion(w: World, pid: number, x: number, z: number) {
  const P = w.cfg.powers.promote;
  for (const u of w.units) if (u.alive && u.owner === pid && !isHero(u.kind) && u.rank < P.cap && Math.hypot(u.x - x, u.z - z) <= P.radius) promote(w, u);
  w.emit({ t: 'frenzy', x, z, r: P.radius, owner: pid });
}

function airlift(w: World, pid: number, x: number, z: number) {
  const p = w.players[pid], v = spawnUnit(w, 'chinook', pid, p.baseX, p.baseZ); v.locked = true;
  for (const k of withTierExtras(w, LIFT_CARGO)) { const u = spawnUnit(w, k, pid, p.baseX, p.baseZ); for (let r = dropTier(w); r > 0; r--) promote(w, u); board(w, u, v); }
  orderMove(w, [v], x, z); w.lifts.push({ v, x, z, hx: p.baseX, hz: p.baseZ, phase: 0 });
  w.emit({ t: 'airlift', x, z, owner: pid });
}

export function stepLifts(w: World) {
  for (const l of w.lifts) {
    const v = l.v; if (!v.alive) continue;
    if (l.phase === 0 && Math.hypot(v.x - l.x, v.z - l.z) < LIFT_ARRIVE) { orderUnload(w, [v]); l.phase = 1; }
    else if (l.phase === 1 && !v.riders.length) { v.deployT = -1; orderMove(w, [v], l.hx, l.hz); l.phase = 2; }
    else if (l.phase === 2 && Math.hypot(v.x - l.hx, v.z - l.hz) < LIFT_GONE) v.alive = false;
  }
  w.lifts = w.lifts.filter((l) => l.v.alive);
}
