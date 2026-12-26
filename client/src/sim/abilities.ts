import { ABILITIES, isInf, type AbilityId } from './config';
import { Unit, type Building } from './entities';
import type { World } from './world';
import { habit, moraleRof } from './habits';
import { enqueue } from './world/plan';

export const hasAbility = (u: Unit, id: AbilityId) => !!ABILITIES[u.kind]?.includes(id);
export const stealthed = (w: World, u: Unit) => (u.cloak || hasAbility(u, 'stealth')) && w.time - u.firedT > w.cfg.abilities.stealth.calm && w.time - u.lastHit > w.cfg.abilities.stealth.calm && !w.reveals.some((r) => r.detect && r.team !== u.team && r.until > w.time && Math.hypot(u.x - r.x, u.z - r.z) <= r.r);
export const deployed = (w: World, u: Unit) => u.deployT >= w.cfg.abilities.deploy.setup;
export const deploying = (w: World, u: Unit) => u.deployT >= 0 && !deployed(w, u);
export const rangeMult = (w: World, u: Unit) => (deployed(w, u) ? 1 + (hasAbility(u, 'lock') ? w.cfg.abilities.lock.range : w.cfg.abilities.deploy.range) : 1);
export const locks = (w: World, u: Unit) => hasAbility(u, 'lock') && habit(w, u.owner, w.cfg.abilities.lock.faction);
export const lockedOn = (w: World, u: Unit) => locks(w, u) && deployed(w, u);

export function stepLock(w: World, u: Unit, t: Unit | Building | null, ok: boolean, dt: number) {
  if (!(t instanceof Unit) || t.armor === 'inf' || !lockedOn(w, u)) { u.lockId = -1; u.lockT = 0; return true; }
  if (u.lockId !== t.id) { u.lockId = t.id; u.lockT = 0; }
  const T = w.cfg.abilities.lock.time, was = u.lockT;
  u.lockT = ok ? u.lockT + dt : 0;
  if (was < T && u.lockT >= T) w.emit({ t: 'lockOn', owner: t.owner, x: t.x, z: t.z, k: t.kind });
  return u.lockT >= T;
}
export const rofMult = (w: World, u: Unit) => 1 + (u.horde ? w.cfg.abilities.horde.rof * w.players[u.owner].eff.horde : 0) + (u.buffT > 0 ? w.cfg.powers.frenzy.rof : 0) + moraleRof(w, u.owner);

export function toggleDeploy(w: World, us: Unit[], queue = false) {
  const hs = us.filter((u) => u.alive && (hasAbility(u, 'deploy') || locks(w, u)) && !u.garrison && !u.ride && !enqueue(u, queue, { k: 'deploy' })), on = hs.some((u) => u.deployT < 0);
  for (const u of hs) if (on) { if (u.deployT < 0 && (u.kind !== 'chinook' || canLand(w, u.x, u.z))) { u.deployT = 0; u.order.type = 'idle'; u.order.field = null; } } else u.deployT = -1;
}

export function canLand(w: World, x: number, z: number) {
  return w.terrain.heightAt(x, z) > w.terrain.waterLevel + 0.3 && !w.nav.isBlocked(0, x, z) && !w.nav.isBlocked(0, x + 3, z) && !w.nav.isBlocked(0, x - 3, z) && !w.nav.isBlocked(0, x, z + 3) && !w.nav.isBlocked(0, x, z - 3) && w.terrain.slopeAt(x, z, 3) < 0.45;
}

function medic(w: World, h: Unit) {
  const M = w.cfg.abilities.medic, hurt: Unit[] = [];
  w.hash.each<Unit>(h.x, h.z, M.seek, (e) => { if (e !== h && e.alive && e.team === h.team && isInf(e.kind) && e.hp < e.maxHp && Math.hypot(e.x - h.x, e.z - h.z) <= M.seek) hurt.push(e); });
  if (!hurt.length) return;
  hurt.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.id - b.id);
  const amt = M.heal * 0.5 * (w.players[h.owner].eff.heal ?? 1) * (1 + w.cfg.vet.dmg * h.rank); let sum = 0, n = 0;
  for (const e of hurt) {
    if (n >= M.n || Math.hypot(e.x - h.x, e.z - h.z) > M.radius) continue;
    const add = Math.min(e.maxHp - e.hp, e.maxHp * amt); e.hp += add; sum += add; n++;
    w.emit({ t: 'heal', x: h.x, z: h.z, x1: e.x, z1: e.z, owner: h.owner, id: h.id });
  }
  if (n) { h.firedT = w.time; w.addXp(h, sum * M.xp); }
  else if (h.order.type === 'idle') w.orderMove([h], hurt[0].x, hurt[0].z);
}

export function stepAbilities(w: World, dt: number) {
  for (const u of w.units) { if (u.deployT >= 0) u.deployT += dt; if (u.buffT > 0) u.buffT -= dt; }
  if ((w.abilT -= dt) > 0) return; w.abilT = 0.5;
  const H = w.cfg.abilities.horde, A = w.cfg.abilities;
  for (const h of w.units) {
    if (!h.alive || h.garrison || h.ride) continue;
    if (hasAbility(h, 'medic')) medic(w, h);
    if (hasAbility(h, 'aura')) w.hash.each<Unit>(h.x, h.z, A.aura.radius, (e) => { if (e.alive && e.owner === h.owner && !isInf(e.kind) && Math.hypot(e.x - h.x, e.z - h.z) <= A.aura.radius) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * A.aura.heal * 0.5); });
    if (hasAbility(h, 'warcry')) w.hash.each<Unit>(h.x, h.z, A.warcry.radius, (e) => { if (e.alive && e.team === h.team && Math.hypot(e.x - h.x, e.z - h.z) <= A.warcry.radius) e.buffT = Math.max(e.buffT, 0.6); });
  }
  for (const u of w.units) {
    if (!u.alive || !hasAbility(u, 'horde') || w.players[u.owner].faction !== H.faction) continue;
    let n = 0;
    if (!u.garrison) w.hash.each<Unit>(u.x, u.z, H.radius, (e) => { if (e !== u && e.alive && e.team === u.team && isInf(e.kind) && Math.hypot(e.x - u.x, e.z - u.z) <= H.radius) n++; });
    u.horde = n >= H.min;
  }
}
