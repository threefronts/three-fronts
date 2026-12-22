import { B, GRAV, isInf, type Gun, type UnitDef, type Weapon } from './config';
import { Building, Unit, type Projectile } from './entities';
import { clamp } from './rng';
import { blockAt, damageBlocks } from './buildings';
import { hullGap, hullOf, pointGap } from './hull';
import { lockedOn, rangeMult, rofMult, stealthed } from './abilities';
import { boltDmg, habit, hiddenCache, paint, paintMult, painted, stormMult } from './habits';
import type { World } from './world';

export type Target = Unit | Building;
export const isBuilding = (t: Target): t is Building => t instanceof Building;

export function surfaceH(w: World, x: number, z: number) {
  const k = w.nav.cellOf(z) * w.nav.nc + w.nav.cellOf(x);
  return Math.max(w.terrain.heightAt(x, z), w.nav.top[k]);
}

export function los(w: World, ax: number, ay: number, az: number, bx: number, by: number, bz: number, i1: Building | null, i2: Building | null) {
  const dx = bx - ax, dz = bz - az, dist = Math.hypot(dx, dz); if (dist < 6) return true;
  const steps = Math.ceil(dist / 1.6), pad = 3 / dist;
  for (let s = 1; s < steps; s++) {
    const t = s / steps; if (t < pad || t > 1 - pad) continue;
    const x = ax + dx * t, z = az + dz * t, y = ay + (by - ay) * t;
    if (y < w.terrain.heightAt(x, z) + 0.2) return false;
    const ck = w.nav.cellOf(z) * w.nav.nc + w.nav.cellOf(x), id = w.nav.bld[ck];
    if (id >= 0 && w.nav.top[ck] > y) {
      const b = w.bById.get(id);
      if (b && b !== i1 && b !== i2) return false;
    }
  }
  return true;
}

export function fireY(w: World, u: Unit) { return u.garrison ? u.garrison.topY - 0.6 : u.y + w.def(u.owner, u.kind).eye; }
export function targetY(t: Target) { return isBuilding(t) ? t.baseY + t.floors * t.fh * 0.5 : t.y + (t.armor === 'air' ? 0 : 1); }
// air altitude is not high ground: shooting up at a heli must not cost ground units range
export const rangeY = (w: World, t: Target) => (!isBuilding(t) && t.armor === 'air' ? w.terrain.heightAt(t.x, t.z) + 1 : targetY(t));

export function effRange(w: World, u: Unit, tgtY: number) {
  const d = w.def(u.owner, u.kind);
  let r = d.range * rangeMult(w, u) * (u.garrison ? w.cfg.garrison.rangeBonus + w.players[u.owner].eff.garrison : 1) * (w.zones.length ? stormMult(w, u, 'range') : 1);
  if (u.kind !== 'heli') r *= 1 + w.cfg.terrain.heightRangeBonus * clamp((fireY(w, u) - tgtY) / 8, -1, 1);
  return r;
}

export function validTarget(w: World, u: Unit, t: Target, force = false) {
  if (isBuilding(t)) return !t.dead && (force || (t.team >= 0 ? t.team !== u.team : t.gTeam >= 0 && t.gTeam !== u.team));
  return t.alive && !t.garrison && !t.ride && (force ? t !== u : t.team !== u.team) && !stealthed(w, t) && canHurt(w, u, t);
}

// a car bomb's blast stays on the ground
const canHurt = (w: World, u: Unit, t: Unit) => { const d = w.def(u.owner, u.kind); return w.cfg.dmgMult[d.weapon][t.armor] > 0 && !(d.suicide && t.armor === 'air'); };

export const spotted = (w: World, team: number, t: Target) => w.visible(team, t.x, t.z) || painted(w, t, team);

const CONTACT = 3;
export function targetDist(w: World, u: Unit, t: Target) {
  // a car bomb goes off hull to hull: long hulls keep it further from the target's centre than its range
  if (!isBuilding(t) && w.def(u.owner, u.kind).suicide) return Math.max(0, hullGap(w, u, t)) + CONTACT;
  const d = Math.hypot(t.x - u.x, t.z - u.z);
  return isBuilding(t) ? Math.max(0.5, d - t.radius * 0.6) : d;
}

type BuildingGrid = { list: Building[]; n: number; last: Building | undefined; gn: number; ext: number; cells: number[][] };
const BUCKET = 24, buildingGrids = new WeakMap<World, BuildingGrid>();
let bucketIdx = new Int32Array(0);
function buildingsNear(w: World, x: number, z: number, r: number, out: Building[]) {
  const bs = w.buildings; let g = buildingGrids.get(w); out.length = 0;
  if (!g || g.list !== bs || g.n !== bs.length || g.last !== bs[bs.length - 1]) {
    const gn = Math.ceil(w.size / BUCKET) + 1, cells: number[][] = Array.from({ length: gn * gn }, () => []); let ext = 0;
    bs.forEach((b, i) => { cells[clamp((b.cz / BUCKET) | 0, 0, gn - 1) * gn + clamp((b.cx / BUCKET) | 0, 0, gn - 1)].push(i); ext = Math.max(ext, (b.w + b.d) * B / 2); });
    buildingGrids.set(w, (g = { list: bs, n: bs.length, last: bs[bs.length - 1], gn, ext, cells }));
  }
  const R = r + g.ext, n = g.gn, i0 = clamp(Math.floor((x - R) / BUCKET), 0, n - 1), i1 = clamp(Math.floor((x + R) / BUCKET), 0, n - 1), j0 = clamp(Math.floor((z - R) / BUCKET), 0, n - 1), j1 = clamp(Math.floor((z + R) / BUCKET), 0, n - 1);
  if (bucketIdx.length < bs.length) bucketIdx = new Int32Array(bs.length);
  let m = 0;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const k of g.cells[j * n + i]) bucketIdx[m++] = k;
  const ids = bucketIdx.subarray(0, m).sort(); for (const k of ids) out.push(bs[k]);
  return out;
}
const nearT: Building[] = [], nearE: Building[] = [];

const cands: { t: Target; s: number }[] = [];
export function findTarget(w: World, u: Unit): Target | null {
  const d = w.def(u.owner, u.kind), mult = w.cfg.dmgMult[d.weapon];
  if (d.dmg <= 0) return null;
  const r0 = d.range * rangeMult(w, u) * (u.garrison ? w.cfg.garrison.rangeBonus + w.players[u.owner].eff.garrison : 1) * (w.zones.length ? stormMult(w, u, 'range') : 1), maxR = r0 * (1 + w.cfg.terrain.heightRangeBonus);
  const air = u.kind === 'heli', fy = fireY(w, u), hb = w.cfg.terrain.heightRangeBonus, eff = (tY: number) => (air ? r0 : r0 * (1 + hb * clamp((fy - tY) / 8, -1, 1)));
  cands.length = 0;
  w.hash.each<Unit>(u.x, u.z, maxR, (e) => {
    if (!e.alive || e.team === u.team || e.garrison || !canHurt(w, u, e) || stealthed(w, e)) return;
    const dist = Math.hypot(e.x - u.x, e.z - u.z);
    if (dist > maxR || dist < d.minRange) return;
    if (dist > eff(rangeY(w, e))) return;
    if (!spotted(w, u.team, e)) return;
    const threat = w.cfg.dmgMult[w.def(e.owner, e.kind).weapon][d.armor] > 0.3 ? 14 : 0;
    cands.push({ t: e, s: 100 - dist + mult[e.armor] * 20 + threat + (1 - e.hp / e.maxHp) * 10 + (e.lastHit > w.time - 3 ? 4 : 0) });
  });
  for (const b of buildingsNear(w, u.x, u.z, maxR + 1, nearT)) {
    const bx = b.cx - u.x, bz = b.cz - u.z, lim = maxR + (b.w + b.d) * B / 2 + 1;
    if (bx * bx + bz * bz > lim * lim || b.dead || !validTarget(w, u, b) || hiddenCache(w, b, u.team)) continue;
    const dist = targetDist(w, u, b);
    if (dist > maxR || dist < d.minRange || dist > eff(targetY(b))) continue;
    if (!spotted(w, u.team, b)) continue;
    cands.push({ t: b, s: 55 - dist + (b.garrison.length ? 40 : 0) + (b.type === 'hq' ? 8 : 0) });
  }
  if (!cands.length) return null;
  const direct = d.weapon !== 'shell' && u.kind !== 'heli', overCover = lockedOn(w, u);
  for (let n = 0; n < 3 && cands.length; n++) {
    let bi = 0; for (let i = 1; i < cands.length; i++) if (cands[i].s > cands[bi].s) bi = i;
    const t = cands[bi].t; cands.splice(bi, 1);
    if (!direct || (overCover && !isBuilding(t) && t.armor !== 'inf')) return t;
    const tb = isBuilding(t) ? t : null;
    if (los(w, u.x, fy, u.z, t.x, targetY(t), t.z, u.garrison, tb)) return t;
  }
  return null;
}

function aimBlock(b: Building, fx: number, fz: number): [number, number, number] {
  let best = Infinity, r: [number, number, number] = [b.cx, b.baseY + 1, b.cz];
  for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) for (let k = 0; k < b.floors; k++) {
    if (!b.alive[b.idx(i, j, k)]) continue;
    const p = b.blockPos(i, j, k), d = Math.hypot(p[0] - fx, p[2] - fz) + k * 0.4;
    if (d < best) { best = d; r = p; }
  }
  return r;
}

// magazines fire fast then reload (refilled after a pause); spin-up guns fire faster the longer they keep firing
function cycle(w: World, u: Unit, d: UnitDef) {
  const gap = w.time - u.firedT; let cd = d.cooldown;
  if (d.spin) { u.heat = gap < d.cooldown * 2 ? Math.min(1, u.heat + gap / d.spin) : 0; cd *= 1.4 - 0.7 * u.heat; }
  if (d.clip && d.reload) { if (gap > d.reload) u.shots = 0; if (++u.shots >= d.clip) { u.shots = 0; cd = d.reload; } }
  return cd;
}

export function fire(w: World, u: Unit, t: Target, moving = false) {
  const d1 = w.def(u.owner, u.kind), d0 = moving && isInf(u.kind) ? { ...d1, accuracy: d1.accuracy * w.cfg.combat.moveAccuracy } : d1, k = u.bolts ? boltDmg(w, u) : 1, d = k !== 1 ? { ...d0, dmg: d0.dmg * k } : d0;
  u.cd = cycle(w, u, d1) * (0.9 + w.rng.next() * 0.2); u.flash = 0.12; u.firedT = w.time;
  u.cd *= (1 - w.cfg.vet.rof * u.rank) / rofMult(w, u);
  const C = w.cfg.combat, unsteady = moving && !isInf(u.kind) && d.weapon === 'cannon' && !habit(w, u.owner, C.stabilized);
  const heavy = u.tandem && t instanceof Unit && t.armor === 'veh'; if (heavy) u.tandem = false;
  if (t instanceof Unit && t.armor !== 'inf' && lockedOn(w, u)) topAttack(w, u, t, d);
  else { const p = shoot(w, u.x, fireY(w, u), u.z, u.turret, t, heavy ? { ...d, dmg: d.dmg * w.cfg.fx.tandem.dmg } : d, u.owner, u.team, u.garrison ? 1.1 : 1, u, unsteady ? C.moveScatter : 1); if (p) p.heavy = heavy; }
  paint(w, u, t);
  if (d0.suicide) w.killUnit(u, -1);
}

function topAttack(w: World, u: Unit, t: Unit, d: Gun) {
  const y = fireY(w, u), dist = Math.hypot(t.x - u.x, t.z - u.z), T = Math.max(0.4, dist / w.cfg.abilities.lock.speed);
  const dmg = d.dmg * w.cfg.abilities.lock.dmg * (1 + w.cfg.vet.dmg * u.rank) * paintMult(w, t, u.owner);
  w.spawnProj({ x: u.x, y, z: u.z, vx: 0, vy: 0, vz: 0, tx: t.x, tz: t.z, ty: targetY(t), weapon: d.weapon, owner: u.owner, team: u.team, dmg, splash: d.splash, life: T, src: u, guided: { t, x0: u.x, y0: y, z0: u.z, T, apex: clamp(dist * 0.35, 8, 20) } });
  if (w.emitFx) w.emit({ t: 'muzzle', x: u.x, y, z: u.z, h: u.turret, w: d.weapon, k: u.kind, owner: u.owner });
}

// climbs fast, cruises, then dives onto the target's roof
function stepGuided(p: Projectile, dt: number) {
  const g = p.guided!, h = g.t;
  if (h.alive) { p.tx = h.x; p.tz = h.z; p.ty = targetY(h); }
  const s = 1 - Math.max(0, p.life) / g.T, e = 2 * s - 1;
  const x = g.x0 + (p.tx - g.x0) * s, z = g.z0 + (p.tz - g.z0) * s, y = g.y0 + (p.ty - g.y0) * s + g.apex * (1 - e * e * e * e);
  p.vx = (x - p.x) / dt; p.vy = (y - p.y) / dt; p.vz = (z - p.z) / dt; p.x = x; p.y = y; p.z = z;
}

function shoot(w: World, x: number, ay: number, z: number, heading: number, t: Target, d0: Gun, owner: number, team: number, accBonus: number, src: Unit | null = null, spread = 1) {
  const k = (src?.rank ? 1 + w.cfg.vet.dmg * src.rank : 1) * paintMult(w, t, owner), d = k !== 1 ? { ...d0, dmg: d0.dmg * k } : d0;
  const lead = !isBuilding(t) && d.weapon === 'flak' ? Math.hypot(t.x - x, t.z - z) / d.projSpeed / w.dt : 0;
  const [tx, ty, tz] = isBuilding(t) ? aimBlock(t, x, z) : [t.x + (t.x - t.px) * lead, targetY(t), t.z + (t.z - t.pz) * lead];
  const dist = Math.hypot(tx - x, tz - z);
  const mult = w.cfg.dmgMult[d.weapon];
  if (d.weapon === 'rifle') {
    const hb = 1 + 0.25 * clamp((ay - ty) / 8, -1, 1);
    const big = isBuilding(t) ? 1 : clamp(w.def(t.owner, t.kind).size / 1.2, 1, 1.6);
    const p = clamp(d.accuracy * (1 - dist / (d.range * 2)) * hb * accBonus * big, 0.1, 0.95);
    const hit = w.rng.next() < p;
    if (w.emitFx) w.emit({ t: 'tracer', k: src?.kind, x0: x, y0: ay, z0: z, x1: tx + (hit ? 0 : w.rng.range(-2, 2)), y1: ty, z1: tz + (hit ? 0 : w.rng.range(-2, 2)) });
    if (hit) {
      if (isBuilding(t)) damageBlocks(w, t, tx, ty, tz, 1, d.dmg * mult.bld, owner);
      else w.damageUnit(t, d.dmg * mult[t.armor], owner, src);
    }
    return;
  }
  const scatter = (d.weapon === 'shell' ? 0.045 : d.weapon === 'rocket' ? 0.03 : 0.015) * dist * (2 - d.accuracy) * (isBuilding(t) ? 0.5 : 1) * spread;
  const sx = tx + w.rng.range(-scatter, scatter), sz = tz + w.rng.range(-scatter, scatter);
  const ground = w.terrain.heightAt(sx, sz);
  const flight = Math.max(0.15, Math.hypot(sx - x, sz - z) / d.projSpeed);
  const sy = isBuilding(t) ? ty : Math.max(ground, ty - 0.5);
  const p = w.spawnProj({
    x, y: ay, z, tx: sx, tz: sz, weapon: d.weapon, owner, team, dmg: d.dmg, splash: d.splash, src,
    vx: (sx - x) / flight, vz: (sz - z) / flight, vy: (sy - ay + 0.5 * GRAV * flight * flight) / flight, ty: sy, life: flight + 1.5,
  });
  if (w.emitFx) w.emit({ t: 'muzzle', x, y: ay, z, h: heading, w: d.weapon, k: src?.kind, owner });
  return p;
}

export function fireGround(w: World, u: Unit, gx: number, gz: number) {
  const d = w.def(u.owner, u.kind), fy = fireY(w, u), ty = surfaceH(w, gx, gz) + 0.3;
  u.cd = cycle(w, u, d) * (0.9 + w.rng.next() * 0.2) * (1 - w.cfg.vet.rof * u.rank) / rofMult(w, u);
  u.flash = 0.12; u.firedT = w.time;
  const dmg = d.dmg * (1 + w.cfg.vet.dmg * u.rank) * (u.bolts ? boltDmg(w, u) : 1);
  if (d.weapon === 'rifle') {
    if (w.emitFx) w.emit({ t: 'tracer', k: u.kind, x0: u.x, y0: fy, z0: u.z, x1: gx, y1: ty, z1: gz });
    explode(w, gx, ty, gz, Math.max(1.2, d.splash), dmg, d.weapon, u.owner, u.team, u);
    return;
  }
  const dx = gx - u.x, dz = gz - u.z, dist = Math.hypot(dx, dz) || 1;
  const spd = d.weapon === 'shell' ? 42 : d.weapon === 'rocket' ? 38 : 65;
  const flight = dist / spd, vy = (ty - fy) / flight + 0.5 * (d.weapon === 'shell' ? 22 : 6) * flight;
  w.spawnProj({ x: u.x, y: fy, z: u.z, tx: gx, ty, tz: gz, vx: dx / flight, vz: dz / flight, vy, weapon: d.weapon, owner: u.owner, team: u.team, dmg, splash: Math.max(1.5, d.splash), life: flight + 1.5, src: u });
  if (w.emitFx) w.emit({ t: 'muzzle', x: u.x, y: fy, z: u.z, h: u.turret, w: d.weapon, k: u.kind, owner: u.owner });
}

export function stepGun(w: World, b: Building, g: Gun, dt: number) {
  if ((b.cd -= dt) > 0) return;
  const y = b.topY + 0.6, mult = w.cfg.dmgMult[g.weapon]; let best: Unit | null = null, bs = -1e9;
  w.hash.each<Unit>(b.cx, b.cz, g.range + 4, (e) => {
    if (!e.alive || e.team === b.team || e.garrison || mult[e.armor] <= 0 || stealthed(w, e) || !spotted(w, b.team, e)) return;
    const d = Math.hypot(e.x - b.cx, e.z - b.cz), s = mult[e.armor] * 30 - d;
    if (d <= g.range && d >= (g.minRange ?? 0) && s > bs) { bs = s; best = e; }
  });
  const t = best as Unit | null;
  if (!t || !los(w, b.cx, y, b.cz, t.x, targetY(t), t.z, b, null)) { b.cd = 0.3; return; }
  b.aim = Math.atan2(t.z - b.cz, t.x - b.cx); b.cd = g.cooldown * (0.9 + w.rng.next() * 0.2);
  shoot(w, b.cx + Math.cos(b.aim) * 1.5, y, b.cz + Math.sin(b.aim) * 1.5, b.aim, t, g, b.owner, b.team, 1);
}

export function stepProjectiles(w: World, dt: number) {
  const ps = w.projectiles;
  for (let n = ps.length - 1; n >= 0; n--) {
    const p = ps[n];
    p.px = p.x; p.py = p.y; p.pz = p.z;
    if (p.guided) {
      p.life -= dt; stepGuided(p, dt);
      if (p.life <= 0) { ps[n] = ps[ps.length - 1]; ps.pop(); explode(w, p.tx, p.ty, p.tz, p.splash, p.dmg, p.weapon, p.owner, p.team, p.src); }
      continue;
    }
    p.vy -= GRAV * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.life -= dt;
    let boom = p.life <= 0;
    if (!boom && p.x >= 0 && p.z >= 0 && p.x <= w.terrain.size && p.z <= w.terrain.size) {
      const g = w.terrain.heightAt(p.x, p.z), arc = p.weapon === 'shell' || p.weapon === 'bomb';
      if (p.y <= g && (arc || p.vy < 0)) { boom = true; p.y = g; }
      else if (!arc && Math.hypot(p.x - p.tx, p.z - p.tz) < p.splash && Math.abs(p.y - p.ty) < p.splash) boom = true;
      else if (blockAt(w, p.x, p.y, p.z)) boom = true;
    } else if (!boom) boom = p.y < 0;
    if (boom) { ps[n] = ps[ps.length - 1]; ps.pop(); explode(w, p.x, p.y, p.z, p.splash, p.dmg, p.weapon, p.owner, p.team, p.src, p.power); }
  }
}

const craterOf: Partial<Record<Weapon, number>> = { shell: 0.9, bomb: 0.85, cannon: 0.8, rocket: 0.7 };
export function explode(w: World, x: number, y: number, z: number, splash: number, dmg: number, weapon: Weapon, owner: number, team: number, src: Unit | null = null, power = false) {
  const ff = w.cfg.combat.friendlyFire, mult = w.cfg.dmgMult[weapon], forced = src?.order.type === 'forceFire' ? src.order.target : null;
  const g = w.terrain.heightAt(x, z), bomb = !!src && !!w.def(src.owner, src.kind).suicide;
  if (y - g < splash && craterOf[weapon]) {
    const r = splash * craterOf[weapon]! * w.cfg.terrain.craterScale;
    w.terrain.crater(x, z, r, Math.min(2.6, splash * 0.3), splash * 1.5);
    w.navDirty = true;
  }
  w.hash.each<Unit>(x, z, splash + 4, (u) => {
    if (!u.alive || u.garrison || (!ff && u.team === team && u !== forced)) return;
    if (u.armor === 'air' && Math.abs(u.y - y) > 4) return;
    const d = Math.hypot(...(bomb ? pointGap(u, hullOf(w, u).h, x, z) : [u.x - x, u.z - z])), hull = w.def(u.owner, u.kind).size * 0.5, reach = splash + hull;
    if (d > reach) return;
    // measured from the hull: direct-fire rounds fuse at splash range
    const m = src?.kind === 'rpg' && u.armor === 'inf' ? w.cfg.combat.atVsInf : mult[u.armor];
    w.damageUnit(u, dmg * m * (1 - 0.7 * Math.max(0, d - hull) / splash), owner, src);
  });
  for (const b of buildingsNear(w, x, z, splash + 3, nearE)) {
    const bx = b.cx - x, bz = b.cz - z, lim = splash + (b.w + b.d) * B / 2 + 3;
    if (bx * bx + bz * bz > lim * lim || b.dead || (!ff && b.team === team && b !== forced)) continue;
    if (Math.hypot(bx, bz) > splash + b.radius + 2) continue;
    damageBlocks(w, b, x, y, z, splash, dmg * mult.bld * (power && b.type === 'hq' ? w.cfg.combat.powerVsHq : 1), owner);
  }
  if (w.emitFx) w.emit({ t: 'expl', x, y: Math.max(y, g), z, r: splash, w: weapon });
}
