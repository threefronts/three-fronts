import { stepAbilities } from '../abilities';
import { stepCollapse } from '../buildings';
import { explode, stepGun, stepProjectiles } from '../combat';
import { bump, type Building, type Unit } from '../entities';
import { clamp } from '../rng';
import { advancePlan } from './orders';
import { localUnit } from '../factions';
import { onBuilt, stepHabits } from '../habits';
import { placeY, stepUnit } from '../movement';
import type { World } from '../world';
import { advanceConstruction } from './construction';
import { measureGatherRate, stepEconomy, stepPoints } from './economy';
import { ejectUnit, tunnels } from './garrison';
import { resolveScheduled } from './damage';
import { stepLifts, stepSorties } from './powers';
import { deploy, produce } from './production';
import { stepResearch } from './research';
import { checkVictory } from './victory';
import { stepVision } from './vision';

const fairUnitOrderReversed = (tick: number) => (Math.imul(tick, 0x9e3779b1) >>> 31) === 1;

export function tick(w: World, dt: number) {
  w.time += dt; w.dt = dt; w.tickN++; w.nav.budget = 2;
  indexUnits(w);
  firePending(w);
  stepLifts(w); stepSorties(w);
  for (const a of w.ais) a.update(dt);
  adoptTunnelGarrisons(w);
  idleTrucksHarvest(w);
  stepAbilities(w, dt);
  moveUnits(w, dt);
  stepHabits(w, dt);
  stepVision(w, dt);
  stepProjectiles(w, dt);
  stepBuildings(w, dt);
  stepPoints(w, dt); stepEconomy(w, dt); measureGatherRate(w, dt);
  expireMarkers(w);
  reapDeadUnits(w);
  for (const u of w.wrecks) { u.wreckT += dt; if (u.armor === 'air' && u.kind !== 'bomber') fall(w, u, dt); }
  rebuildNavIfDirty(w);
  w.nav.budget = Infinity;
  tickVictory(w, dt);
}

function indexUnits(w: World) {
  w.hash.clear();
  for (const u of w.units) if (u.alive && !u.garrison && !u.ride) w.hash.add(u);
}

// a downed helicopter spirals in and bursts on impact
function fall(w: World, u: Unit, dt: number) {
  const g = w.terrain.heightAt(u.x, u.z); if (u.y <= g) return;
  const C = w.cfg.combat; u.heading += 3.5 * dt;
  u.x = clamp(u.x + Math.cos(u.heading) * 4 * dt, 3, w.size - 3); u.z = clamp(u.z + Math.sin(u.heading) * 4 * dt, 3, w.size - 3);
  u.y -= (2 + u.wreckT * 9) * dt;
  if (u.y > g) return;
  u.y = g; explode(w, u.x, g, u.z, C.crashSplash, C.crash, 'bomb', u.owner, u.team);
  w.emit({ t: 'death', x: u.x, y: g, z: u.z, k: u.kind, owner: u.owner });
}

function firePending(w: World) {
  for (let i = w.pending.length - 1; i >= 0; i--) if (w.pending[i].at <= w.time) { const e = w.pending[i].ev; w.pending.splice(i, 1); resolveScheduled(w, e); }
}

function adoptTunnelGarrisons(w: World) {
  for (const u of w.units) if (u.alive && u.garrison?.type === 'tunnel' && u.garrison.dead) { const t = tunnels(w, u.owner)[0]; if (t) u.garrison = t; else ejectUnit(w, u, u.garrison, u.id % 10); }
}

function idleTrucksHarvest(w: World) {
  for (const u of w.units) if (u.alive && u.kind === 'truck' && u.order.type === 'idle' && !u.garrison) u.order.type = 'harvest';
}

function moveUnits(w: World, dt: number) {
  const U = w.units, n = U.length, reversed = fairUnitOrderReversed(w.tickN);
  for (let k = 0; k < U.length; k++) { const u = U[reversed && k < n ? n - 1 - k : k]; if (u.alive) { stepUnit(w, u, dt); placeY(w, u, dt); advancePlan(w, u); } }
}

function stepBuildings(w: World, dt: number) {
  for (const b of w.buildings) {
    if (b.collapsed) continue;
    if (b.collapseT >= 0) stepCollapse(w, b, dt);
    else if (!b.done) { advanceConstruction(w, b, dt); if (b.done) completeBuilding(w, b); }
    else { produce(w, b, dt); stepResearch(w, b, dt); const g = w.cfg.buildings[b.type].gun; if (g && b.owner >= 0) stepGun(w, b, g, dt); }
  }
}

function completeBuilding(w: World, b: Building) {
  onBuilt(w, b); w.emit({ t: 'built', x: b.cx, z: b.cz, owner: b.owner, k: b.type });
  if (b.owner >= 0) bump(w.players[b.owner].tally.built, b.type);
  if (b.type === 'supplycenter' && !b.selfBuild) deploy(w, b, localUnit(w.players[b.owner].faction, 'truck'));
}

function expireMarkers(w: World) {
  w.markers = w.markers.filter((m) => w.time - m.t < m.ttl);
}

function reapDeadUnits(w: World) {
  for (let i = w.units.length - 1; i >= 0; i--) if (!w.units[i].alive) { w.units[i] = w.units[w.units.length - 1]; w.units.pop(); }
}

function rebuildNavIfDirty(w: World) {
  if (w.navDirty && w.time - w.navAt > 1.5) { w.navDirty = false; w.navAt = w.time; w.nav.rebuild(); }
}

function tickVictory(w: World, dt: number) {
  if ((w.victT -= dt) <= 0) { w.victT = 1; checkVictory(w); }
}
