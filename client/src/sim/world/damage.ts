import { isHero, isInf } from '../config';
import { bump, type Unit } from '../entities';
import { dugIn, onUnitKilled } from '../habits';
import type { Scheduled, World } from '../world';
import { dismount } from './garrison';
import { unitDef } from './units';
import { onUnitDestroyed, xpMult } from './general';

export function inCraterCover(w: World, u: Unit) {
  return isInf(u.kind) && !u.garrison && !u.ride && w.terrain.craterAt(u.x, u.z) > 0.25;
}

export function damageUnit(w: World, u: Unit, dmg: number, by: number, src: Unit | null = null) {
  if (!u.alive || dmg <= 0 || u.inv) return;
  if (dugIn(w, u)) dmg *= w.cfg.fx.dig.dmg;
  if (inCraterCover(w, u)) dmg *= 0.75;
  if (u.pinT > w.time) dmg *= w.cfg.combat.proneDmg;
  u.hp -= dmg; u.lastHit = w.time;
  if (u.hp <= 0) { killUnit(w, u, by); if (src?.alive) addXp(w, src, unitDef(w, u.owner, u.kind).cost); return; }
  if (isInf(u.kind) && !u.garrison && !u.ride) u.pinT = w.time + w.cfg.combat.prone;
  if (src?.alive && src.team !== u.team) assist(w, u, src);
}

// idle armed units near a victim attack-move onto whoever shot it
function assist(w: World, u: Unit, src: Unit) {
  if (w.time - u.callT < 1) return; u.callT = w.time;
  const helpers: Unit[] = [], at = u.garrison ?? u.ride ?? u;
  w.hash.each<Unit>(at.x, at.z, w.cfg.combat.assist, (e) => {
    if (e.owner !== u.owner || !e.alive || Math.hypot(e.x - at.x, e.z - at.z) > w.cfg.combat.assist || e.target || e.order.type !== 'idle' || e.locked || e.deployT >= 0) return;
    const d = unitDef(w, e.owner, e.kind);
    if (d.dmg > 0 && !d.suicide && d.weapon !== 'shell' && w.cfg.dmgMult[d.weapon][src.armor] > 0) helpers.push(e);
  });
  if (helpers.length) w.orderMove(helpers, src.x, src.z, true);
}

export function addXp(w: World, u: Unit, v: number) {
  const V = w.cfg.vet, cost = unitDef(w, u.owner, u.kind).cost; u.xp += v * (isHero(u.kind) ? w.cfg.hero.xp : 1) * xpMult(w, w.players[u.owner]);
  while (u.rank < V.ranks.length && u.xp >= V.ranks[u.rank] * cost) promote(w, u);
}

export function promote(w: World, u: Unit) {
  const V = w.cfg.vet; if (u.rank >= V.ranks.length) return;
  u.xp = Math.max(u.xp, V.ranks[u.rank] * unitDef(w, u.owner, u.kind).cost);
  u.rank++; const add = u.maxHp * V.hp; u.maxHp += add; u.hp = Math.min(u.maxHp, u.hp + add + u.maxHp * V.heal);
  w.emit({ t: 'promote', x: u.x, z: u.z, owner: u.owner, rank: u.rank });
}

export function killUnit(w: World, u: Unit, by: number) {
  u.alive = false; u.hp = 0;
  if (u.garrison) { u.garrison.garrison.splice(u.garrison.garrison.indexOf(u), 1); u.garrison = null; }
  if (u.ride) { u.ride.riders.splice(u.ride.riders.indexOf(u), 1); u.ride = null; }
  const crash = u.armor === 'air' ? 1 : w.cfg.transport.ejectDmg;
  u.riders.slice().forEach((r, k) => { dismount(w, r, k); damageUnit(w, r, r.maxHp * crash, by); });
  onUnitKilled(w, u, by);
  const v = w.players[u.owner]; v.lost++; bump(v.tally.lost, u.kind);
  if (by >= 0 && w.players[by]) { const p = w.players[by], kv = p.kv ??= {}; p.kills++; kv[u.owner] = (kv[u.owner] ?? 0) + 1; bump(p.tally.killed, u.kind); }
  onUnitDestroyed(w, u, by, unitDef(w, u.owner, u.kind).cost);
  if (!isInf(u.kind)) { u.wreckT = 0; w.wrecks.push(u); if (w.wrecks.length > 40) w.wrecks.shift(); }
  w.emit({ t: 'death', id: u.id, x: u.x, y: u.y, z: u.z, k: u.kind, owner: u.owner });
  if (isHero(u.kind)) { const p = w.players[u.owner]; p.heroCd = w.cfg.hero.respawn; p.heroLost++; w.emit({ t: 'heroLost', x: u.x, z: u.z, k: u.kind, owner: u.owner }); }
}

export function resolveScheduled(w: World, e: Scheduled) {
  if (e.k === 'kill') { if (e.u?.alive) killUnit(w, e.u, -1); return; }
  if (e.k === 'drop') { const p = w.players[e.pid]; if (p && !p.defeated) { const u = w.spawnUnit(e.kind, e.pid, e.x, e.z); for (let r = e.rank ?? 0; r > 0; r--) promote(w, u); w.emit({ t: 'spawn', x: u.x, z: u.z, owner: e.pid }); } return; }
  w.spawnProj({ x: e.x, y: 90, z: e.z, tx: e.x, tz: e.z, ty: 0, vx: 0, vz: 0, vy: -45, weapon: e.w, owner: e.pid, team: w.players[e.pid].team, dmg: e.dmg, splash: e.splash, life: 6, power: true });
}
