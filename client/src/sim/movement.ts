import { Building, Unit } from './entities';
import { hasTurret, isAir, isInf, type UnitKind } from './config';

const STILL_FIRE: UnitKind[] = ['howitzer', 'sniper'];
import { damaged, needsWork, repairBlocks } from './buildings';
import { angDiff, clamp } from './rng';
import { effRange, fire, fireGround, fireY, findTarget, isBuilding, los, rangeY, spotted, surfaceH, targetDist, targetY, validTarget } from './combat';
import { HULL_REACH, hullGap, hullOf, pointGap, spineGap } from './hull';
import { STALE, type NavClass } from './nav';
import { deployed, deploying, locks, stepLock } from './abilities';
import { boltSpeed, stepRecover } from './habits';
import type { World } from './world';
import { firePort, land, landed } from './world/transport';

const tmp = { x: 0, z: 0 };
const clsOf = (u: Unit): NavClass => (isInf(u.kind) ? 1 : 0);

export function canEnter(u: Unit, b: Building, w?: World) {
  if (b.type === 'tunnel') return !!w && !b.dead && b.done && b.owner === u.owner && !isAir(u.kind) && (u.garrison?.type === 'tunnel' || w.tunnelUnits(u.owner).length < b.capacity);
  if (b.dead || b.capacity <= 0 || b.garrison.length >= b.capacity || !isInf(u.kind)) return false;
  return b.team === u.team || (b.team < 0 && (b.garrison.length === 0 || b.gTeam === u.team));
}

function stepHarvest(w: World, u: Unit, dt: number): [number, number] | null {
  const S = w.cfg.supply, hq = nearestDrop(w, u);
  if (u.cargo > 0 && (u.phase === 2 || !u.depot || u.depot.stock <= 0)) {
    if (!hq) return null;
    if (rectDist(hq, u.x, u.z) < S.dropRange) { const p = w.players[u.owner]; p.money += u.cargo; p.gathered += u.cargo; p.earned += u.cargo; w.emit({ t: 'cash', x: hq.cx, z: hq.cz, v: Math.round(u.cargo), owner: u.owner }); u.cargo = 0; u.phase = 0; return null; }
    return [hq.cx, hq.cz];
  }
  if (!u.depot || u.depot.stock <= 0) {
    let best = 1e9; u.depot = null;
    for (const p of w.points) if (p.kind === 'supply' && p.stock > 0) { const d = Math.hypot(p.x - u.x, p.z - u.z); if (d < best) { best = d; u.depot = p; } }
    if (!u.depot) return null;
  }
  const dp = u.depot, d = Math.hypot(dp.x - u.x, dp.z - u.z);
  if (d < 7) {
    if (u.phase !== 1) { u.phase = 1; u.cd = S.loadTime; }
    if (u.cd <= 0) { const take = Math.min(S.capacity * w.players[u.owner].eff.truckLoad * (u.kind === 'worker' ? S.workerLoad : 1) - u.cargo, dp.stock); dp.stock -= take; u.cargo += take; u.phase = 2; }
    return null;
  }
  u.phase = 0; return [dp.x, dp.z];
}

function nearestDrop(w: World, u: Unit): Building | null {
  let best: Building | null = null, bd = 1e9;
  for (const b of w.buildings) if (b.owner === u.owner && b.type === 'supplycenter' && b.done && !b.dead) { const d = Math.hypot(b.cx - u.x, b.cz - u.z); if (d < bd) { bd = d; best = b; } }
  return best;
}

function rectDist(b: Building, x: number, z: number) {
  if (Math.abs(b.yaw) < 1e-4) {
    const dx = Math.max(b.gx - x, 0, x - (b.gx + b.w * 2)), dz = Math.max(b.gz - z, 0, z - (b.gz + b.d * 2));
    return Math.hypot(dx, dz);
  }
  const cs = Math.cos(b.yaw), sn = Math.sin(b.yaw), ox = x - b.cx, oz = z - b.cz;
  const lx = ox * cs + oz * sn, lz = -ox * sn + oz * cs;
  return Math.hypot(Math.max(0, Math.abs(lx) - b.w), Math.max(0, Math.abs(lz) - b.d));
}

export function stepUnit(w: World, u: Unit, dt: number) {
  const d = w.def(u.owner, u.kind), o = u.order;
  u.px = u.x; u.pz = u.z; u.py = u.y; u.ph = u.heading; u.pt = u.turret;
  if (u.cd > 0) u.cd -= dt; if (u.flash > 0) u.flash -= dt;
  const locking = o.type === 'attack' && !!o.lock;
  if (u.deployT >= 0 && !locking && locks(w, u)) u.deployT = -1;
  if (u.garrison?.type === 'tunnel') { u.target = null; return; }
  if (u.ride) { u.x = u.ride.x; u.z = u.ride.z; if (!firePort(w, u.ride)) { u.target = null; return; } }
  if (u.kind === 'chinook') u.armor = deployed(w, u) ? 'veh' : 'air';
  if (u.target && !validTarget(w, u, u.target, o.type === 'forceFire')) u.target = null;

  let dest: [number, number] | null = null, useField = false, chasing = false;
  if (!u.garrison && !u.ride) {
    switch (o.type) {
      case 'move': dest = [o.fx, o.fz]; useField = true; break;
      case 'attackMove': if (!u.target) { dest = [o.fx, o.fz]; useField = true; } break;
      case 'hold': break;
      case 'guard': {
        const anchor = o.target && (isBuilding(o.target) ? !o.target.dead : o.target.alive) ? [o.target.x, o.target.z] as [number, number] : [o.fx, o.fz] as [number, number];
        const leash = Math.max(24, d.range * 1.15);
        if (u.target && Math.hypot(u.target.x - anchor[0], u.target.z - anchor[1]) <= leash) {
          const tY = rangeY(w, u.target);
          if (targetDist(w, u, u.target) > effRange(w, u, tY) * 0.92) { dest = [u.target.x, u.target.z]; chasing = true; useField = true; }
        } else if (Math.hypot(anchor[0] - u.x, anchor[1] - u.z) > (o.target ? 6 : 2.5)) {
          dest = anchor; useField = true;
        }
        break;
      }
      case 'forceFire': {
        if (o.target) {
          const t = o.target;
          if (!validTarget(w, u, t, true)) { o.type = 'idle'; o.target = null; break; }
          u.target = t;
          const tY = rangeY(w, t), inRange = targetDist(w, u, t) <= effRange(w, u, tY) * 0.92 && targetDist(w, u, t) >= d.minRange;
          const seen = spotted(w, u.team, t) && (d.weapon === 'shell' || u.kind === 'heli' || los(w, u.x, fireY(w, u), u.z, t.x, tY, t.z, null, isBuilding(t) ? t : null));
          if (!inRange || !seen) { dest = [t.x, t.z]; chasing = true; useField = true; }
        } else if (d.dmg > 0) {
          const gy = surfaceH(w, o.x, o.z), gd = Math.hypot(o.x - u.x, o.z - u.z), inRange = gd <= effRange(w, u, gy) * 0.95 && gd >= d.minRange;
          if (!inRange) { dest = [o.x, o.z]; useField = true; }
          else {
            const aim = Math.atan2(o.z - u.z, o.x - u.x);
            let aligned = true;
            if (hasTurret(u.kind)) {
              const diff = angDiff(u.turret, aim), m = d.turn * 1.6 * dt;
              u.turret += clamp(diff, -m, m); aligned = Math.abs(angDiff(u.turret, aim)) < 0.14;
            } else { u.heading += clamp(angDiff(u.heading, aim), -d.turn * dt, d.turn * dt); u.turret = u.heading; aligned = Math.abs(angDiff(u.heading, aim)) < 0.18; }
            if (aligned && u.cd <= 0 && !deploying(w, u)) fireGround(w, u, o.x, o.z);
          }
        }
        break;
      }
      case 'attack': {
        const t = o.target;
        if (!t || !validTarget(w, u, t)) { o.type = 'idle'; o.target = null; break; }
        u.target = t;
        const tY = rangeY(w, t), inRange = targetDist(w, u, t) <= effRange(w, u, tY) * (locking && u.deployT >= 0 ? 1 : 0.92) && targetDist(w, u, t) >= d.minRange;
        const seen = spotted(w, u.team, t) && (locking || d.weapon === 'shell' || u.kind === 'heli' || los(w, u.x, fireY(w, u), u.z, t.x, tY, t.z, null, isBuilding(t) ? t : null));
        if (!inRange || !seen) { if (locking) u.deployT = -1; dest = [t.x, t.z]; chasing = true; useField = true; }
        else if (locking && u.deployT < 0) u.deployT = w.cfg.abilities.deploy.setup;
        break;
      }
      case 'build': {
        const b = o.building;
        if (!b || !needsWork(b)) { o.type = 'idle'; o.building = null; break; }
        if (rectDist(b, u.x, u.z) < w.cfg.build.workRange) { if (!b.done) b.crew++; if (damaged(b)) {
          const p = w.players[u.owner], hp = w.cfg.build.repairRate * dt, cost = hp * (w.cfg.buildings[b.type].cost || w.cfg.economy.hqValue) * w.cfg.build.repairCost / (b.total * b.maxBlockHp);
          if (p.money >= cost) { p.money -= cost; repairBlocks(w, b, hp); }
        } u.heading += clamp(angDiff(u.heading, Math.atan2(b.cz - u.z, b.cx - u.x)), -d.turn * dt, d.turn * dt); break; }
        dest = [b.cx, b.cz]; useField = true; break;
      }
      case 'harvest': dest = stepHarvest(w, u, dt); useField = dest !== null; break;
      case 'recover': dest = stepRecover(w, u, dt); useField = dest !== null; break;
      case 'garrison': {
        const b = o.building!;
        if (!b || !canEnter(u, b, w)) { o.type = 'idle'; break; }
        if (rectDist(b, u.x, u.z) < 3.2) { w.enterGarrison(u, b); break; }
        dest = [b.cx, b.cz]; useField = true; break;
      }
      case 'board': {
        const v = o.target;
        if (!v || isBuilding(v) || !w.canBoard(u, v)) { o.type = 'idle'; o.target = null; break; }
        const gap = Math.hypot(v.x - u.x, v.z - u.z);
        if (v.kind === 'chinook' && gap < 40 && v.order.type === 'idle') land(w, v);
        if (hullGap(w, u, v) < 1.1) { if (landed(w, v)) { w.board(u, v); return; } break; }
        dest = [v.x, v.z]; useField = true; break;
      }
      case 'unload':
        if (!u.riders.length) { o.type = 'idle'; break; }
        if (Math.hypot(o.fx - u.x, o.fz - u.z) < 5 || u.deployT >= 0) { if (landed(w, u)) { w.unloadApc([u]); o.type = 'idle'; } else if (u.deployT < 0 && !land(w, u)) { o.fx += 6; } break; }
        dest = [o.fx, o.fz]; useField = true; break;
    }
  }

  const moving = dest !== null && u.deployT < 0;
  u.scan -= dt;
  if (o.type !== 'attack' && o.type !== 'forceFire' && (u.scan <= 0 || !u.target) && !(u.kind === 'howitzer' && moving) && !(u.lockT > 0 && u.target)) {
    u.scan = 0.35 + w.rng.next() * 0.3; u.target = findTarget(w, u);
  }
  const t = u.target;
  if (t) {
    const tx = t.x, tz = t.z, ty = rangeY(w, t);
    const dist = targetDist(w, u, t), inRange = dist <= effRange(w, u, ty) && dist >= d.minRange;
    const aim = Math.atan2(tz - u.z, tx - u.x);
    let aligned = true;
    if (hasTurret(u.kind)) {
      const diff = angDiff(u.turret, aim), m = d.turn * 1.6 * dt;
      u.turret += clamp(diff, -m, m); aligned = Math.abs(angDiff(u.turret, aim)) < 0.12;
    } else if (!u.garrison && (!moving || chasing === false)) {
      if (isInf(u.kind) && !moving) u.heading += clamp(angDiff(u.heading, aim), -d.turn * dt, d.turn * dt);
      u.turret = u.heading;
    }
    const seen = spotted(w, u.team, t), locked = stepLock(w, u, t, inRange && seen, dt);
    if (inRange && aligned && u.cd <= 0 && seen && locked && (!moving || !STILL_FIRE.includes(u.kind)) && !deploying(w, u) && (!locking || deployed(w, u))) fire(w, u, t, moving);
  } else {
    stepLock(w, u, null, false, dt);
    if (hasTurret(u.kind)) u.turret += angDiff(u.turret, u.heading) * Math.min(1, dt * 3);
    else u.turret = u.heading;
  }

  if (!dest || u.garrison || u.deployT >= 0) {
    u.stuck = 0; u.v = 0;
    if (!u.garrison && !isAir(u.kind) && !isInf(u.kind)) {
      const [sx, sz] = separation(w, u), nx = u.x + Math.min(0.5, sx * dt * 6), nz = u.z + Math.min(0.5, sz * dt * 6);
      if ((sx || sz) && !w.nav.isBlocked(clsOf(u), nx, nz)) { u.x = nx; u.z = nz; }
    }
    return;
  }
  const pinned = u.pinT > w.time ? w.cfg.combat.proneSpeed : 1, capped = (o.type === 'move' || o.type === 'attackMove') && !isAir(u.kind) ? o.cap : Infinity;
  move(w, u, dest, useField, dt, Math.min(d.speed * (u.bolts ? boltSpeed(w, u) : 1), capped) * pinned, d.turn);
}

const chase = (o: Unit['order']) => o.type === 'attack' || o.type === 'guard' || o.type === 'forceFire' || o.type === 'board';

const movesOn = (u: Unit) => u.plan[0]?.k === 'move' || u.plan[0]?.k === 'attackMove';

function separation(w: World, u: Unit): [number, number] {
  let sx = 0, sz = 0; const { h, r } = hullOf(w, u), inf = isInf(u.kind);
  w.hash.each<Unit>(u.x, u.z, h + r + HULL_REACH, (e) => {
    if (e === u || e.armor === 'air' || !e.alive || (!inf && isInf(e.kind))) return;
    const cx = u.x - e.x, cz = u.z - e.z, E = hullOf(w, e), R = r + E.r, reach = R + h + E.h;
    if (cx * cx + cz * cz >= reach * reach) return;
    const [ex, ez] = spineGap(u, h, e, E.h), ed = Math.hypot(ex, ez);
    if (ed >= R) return;
    // crossing spines have no direction of their own: part along the centres
    const [dx, dz, dl] = ed > 0.01 ? [ex, ez, ed] : [cx, cz, Math.hypot(cx, cz)];
    if (dl > 0.01) { const k = (R - ed) / dl; sx += dx * k; sz += dz * k; }
  });
  return [sx, sz];
}

function move(w: World, u: Unit, dest: [number, number], useField: boolean, dt: number, speed: number, turn: number) {
  const o = u.order, ground = !isAir(u.kind), cls = clsOf(u);
  let gx = dest[0], gz = dest[1];
  const dd = Math.hypot(gx - u.x, gz - u.z);
  if (o.type !== 'attack' && o.type !== 'guard' && dd < 1.3) {
    if (o.type !== 'attackMove' || !u.target) o.type = 'idle';
    return;
  }
  if (ground && useField && dd > 5) {
    let f = o.field;
    if (!f || w.nav.version - f.version > STALE || ((o.type === 'attack' || o.type === 'harvest' || o.type === 'board') && Math.hypot(f.tx * 2 - gx, f.tz * 2 - gz) > 14)) f = o.field = w.nav.field(cls, gx, gz, dd > 40);
    if (f && w.nav.step(f, u.x, u.z, tmp)) { gx = tmp.x; gz = tmp.z; }
  }
  const dx = gx - u.x, dz = gz - u.z, want = Math.atan2(dz, dx), diff = angDiff(u.heading, want);
  u.heading += clamp(diff, -turn * dt, turn * dt);
  let spd = speed * Math.max(0, Math.cos(diff) * 0.9 + 0.1);
  const c = Math.cos(u.heading), s = Math.sin(u.heading);
  if (ground) {
    const slope = (w.terrain.heightAt(u.x + c * 2, u.z + s * 2) - u.y) / 2;
    spd *= clamp(1 - slope * 0.9, 0.45, 1.3);
  }
  if (u.kind !== 'bomber') {
    const M = w.cfg.move, k = isInf(u.kind) ? 'inf' : ground ? 'veh' : 'air', brake = M.brake[k];
    if (!movesOn(u) && !chase(o)) spd = Math.min(spd, Math.sqrt(2 * brake * Math.max(0, dd - 1)));
    spd = u.v = spd > u.v ? Math.min(spd, u.v + M.accel[k] * dt) : Math.max(spd, u.v - brake * dt);
  }
  const [sx, sz] = ground ? separation(w, u) : [0, 0];
  let nx = u.x + c * spd * dt + sx * dt * 6, nz = u.z + s * spd * dt + sz * dt * 6;
  const S = w.terrain.size; nx = clamp(nx, 3, S - 3); nz = clamp(nz, 3, S - 3);
  if (ground) {
    const inside = w.nav.isBlocked(cls, u.x, u.z);
    if (!inside && w.nav.isBlocked(cls, nx, nz)) {
      if (!w.nav.isBlocked(cls, nx, u.z)) nz = u.z; else if (!w.nav.isBlocked(cls, u.x, nz)) nx = u.x; else { nx = u.x; nz = u.z; u.v = 0; }
    }
    if (Math.hypot(nx - u.x, nz - u.z) < spd * dt * 0.25) { u.stuck += dt; if (u.stuck > 4) { if (o.type === 'unload') w.unloadApc([u]); o.type = 'idle'; u.stuck = 0; } } else u.stuck = 0;
  }
  u.x = nx; u.z = nz;
  if (ground && !isInf(u.kind)) crush(w, u, dt);
}

// a moving vehicle runs over enemy infantry under its hull; own and allied infantry step out of its way unharmed
function crush(w: World, u: Unit, dt: number) {
  const { h, r } = hullOf(w, u);
  w.hash.each<Unit>(u.x, u.z, h + r, (e) => {
    if (!e.alive || !isInf(e.kind)) return;
    const [ex, ez] = pointGap(u, h, e.x, e.z), ed = Math.hypot(ex, ez);
    if (ed >= r) return;
    if (e.team !== u.team) { w.damageUnit(e, e.maxHp * w.cfg.combat.crush * dt, u.owner, u); return; }
    const [dx, dz] = ed > 0.01 ? [ex / ed, ez / ed] : [-Math.sin(u.heading), Math.cos(u.heading)], nx = e.x - ex + dx * r, nz = e.z - ez + dz * r;
    if (!w.nav.isBlocked(clsOf(e), nx, nz)) { e.x = nx; e.z = nz; }
  });
}

export function placeY(w: World, u: Unit, dt: number) {
  if (u.garrison) { u.y = u.garrison.topY - 0.8; return; }
  if (u.ride) { u.y = u.ride.y; return; }
  if (u.kind === 'chinook' && u.deployT >= 0) { const g = w.terrain.heightAt(u.x, u.z); u.y = Math.min(u.y, g + 9 * Math.max(0, 1 - u.deployT / w.cfg.abilities.deploy.setup)); return; }
  if (isAir(u.kind)) {
    let m = 0; for (let a = 0; a < 4; a++) m = Math.max(m, surfaceH(w, u.x + Math.cos(a * 1.57) * 5, u.z + Math.sin(a * 1.57) * 5));
    u.y += (Math.max(m, w.terrain.heightAt(u.x, u.z)) + 9 - u.y) * Math.min(1, dt * 2);
  } else u.y = w.terrain.heightAt(u.x, u.z);
}
