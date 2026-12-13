import { POWER_FACTION, type PowerKind } from '../config';
import { bump, type Player } from '../entities';
import { powerRequires } from '../factions';
import type { World } from '../world';
import { hasBuilding } from './construction';

export function canPower(w: World, pid: number, kind: PowerKind) {
  const p = w.players[pid], f = POWER_FACTION[kind];
  return !!p && !p.defeated && w.allows(pid, 'powers', kind) && (kind !== 'storm' || w.skirmish) && (p.cd[kind] ?? 0) <= 0 && (!f || f === p.faction) && p.money >= w.cfg.powers[kind].cost * p.eff.powerCost && hasBuilding(w, pid, powerRequires(p.faction, kind, !w.skirmish));
}

export function usePower(w: World, pid: number, kind: PowerKind, x: number, z: number, x2 = x, z2 = z): boolean {
  if (!canPower(w, pid, kind)) return false;
  const p = w.players[pid], c = w.cfg.powers[kind], cost = c.cost * p.eff.powerCost;
  p.money -= cost; p.spent += cost; p.cd[kind] = c.cooldown * p.eff.powerCooldown; bump(p.tally.powers, kind);
  unleashPower(w, pid, kind, x, z, x2, z2);
  return true;
}

export function unleashPower(w: World, pid: number, kind: PowerKind, x: number, z: number, x2 = x, z2 = z) {
  const p = w.players[pid];
  if (kind === 'repair' || kind === 'frenzy') healOrBuff(w, pid, kind, x, z);
  else if (kind === 'storm') stormZone(w, p, pid, x, z);
  else if (kind === 'flare') flareZone(w, p, pid, x, z);
  else if (kind === 'reveal') revealArea(w, p, pid, x, z);
  else if (kind === 'barrage') barrage(w, pid, x, z);
  else carpet(w, pid, x, z, x2, z2);
}

function healOrBuff(w: World, pid: number, kind: 'repair' | 'frenzy', x: number, z: number) {
  const R = w.cfg.powers[kind].radius, cr = w.cfg.powers.repair, cf = w.cfg.powers.frenzy;
  for (const u of w.units) if (u.alive && u.owner === pid && Math.hypot(u.x - x, u.z - z) <= R) { if (kind === 'repair') u.hp = Math.min(u.maxHp, u.hp + u.maxHp * cr.heal); else u.buffT = cf.duration; }
  if (kind === 'repair') for (const b of w.buildings) if (b.owner === pid && !b.dead && Math.hypot(b.cx - x, b.cz - z) <= R + b.radius) { const L = b.level; for (let i = 0; i < b.total; i++) if (b.alive[i]) b.hp[i] = Math.min(L, b.hp[i] + b.maxBlockHp * cr.heal); b.dirty = true; }
  w.emit({ t: kind, x, z, r: R, owner: pid });
}

function stormZone(w: World, p: Player, pid: number, x: number, z: number) {
  const cs = w.cfg.powers.storm;
  w.zones.push({ kind: 'storm', team: p.team, owner: pid, x, z, r: cs.radius, until: w.time + cs.duration }); w.visT = 99;
  w.emit({ t: 'storm', x, z, r: cs.radius, d: cs.duration, owner: pid });
}

function flareZone(w: World, p: Player, pid: number, x: number, z: number) {
  const cf = w.cfg.powers.flare;
  w.zones.push({ kind: 'flare', team: p.team, owner: pid, x, z, r: cf.radius, until: w.time + cf.duration });
  w.reveals.push({ team: p.team, x, z, r: cf.radius, until: w.time + cf.duration }); w.visT = 99;
  w.emit({ t: 'reveal', x, z, r: cf.radius, owner: pid });
}

function revealArea(w: World, p: Player, pid: number, x: number, z: number) {
  const cv = w.cfg.powers.reveal;
  w.reveals.push({ team: p.team, x, z, r: cv.radius, until: w.time + cv.duration }); w.visT = 99;
  w.emit({ t: 'reveal', x, z, r: cv.radius, owner: pid });
}

function barrage(w: World, pid: number, x: number, z: number) {
  const cb = w.cfg.powers.barrage;
  w.emit({ t: 'incoming', x, z, r: cb.radius, d: cb.delay + cb.duration, owner: pid });
  for (let i = 0; i < cb.shells; i++) {
    const a = w.rng.range(0, 6.283), r = Math.sqrt(w.rng.next()) * cb.radius;
    w.schedule(cb.delay + (i / cb.shells) * cb.duration, { k: 'shell', x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, dmg: cb.dmg, splash: cb.splash, w: 'shell', pid });
  }
}

function carpet(w: World, pid: number, x: number, z: number, x2: number, z2: number) {
  const cc = w.cfg.powers.carpet;
  let dx = x2 - x, dz = z2 - z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  w.emit({ t: 'bomber', x0: x - dx * 70, z0: z - dz * 70, x1: x + dx * (cc.length + 70), z1: z + dz * (cc.length + 70), speed: cc.speed, delay: cc.delay - 70 / cc.speed, owner: pid });
  w.emit({ t: 'incoming', x: x + dx * cc.length / 2, z: z + dz * cc.length / 2, r: cc.length / 2, d: cc.delay + cc.length / cc.speed, owner: pid });
  for (let i = 0; i < cc.bombs; i++) {
    const s = (i / (cc.bombs - 1)) * cc.length, lat = w.rng.range(-2.5, 2.5);
    w.schedule(cc.delay + s / cc.speed, { k: 'shell', x: x + dx * s - dz * lat, z: z + dz * s + dx * lat, dmg: cc.dmg, splash: cc.splash, w: 'bomb', pid });
  }
}
