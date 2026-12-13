// Faction habits: the rules (not just numbers) that give each faction its own playstyle. Skirmish only;
// campaign missions keep the classic shared rules their objectives were written for.
import { B, PACKABLE, isHero, isInf, type BuildingType } from './config';
import { Building, Unit, newOrder } from './entities';
import { buildRequires, paletteOf } from './factions';
import { CELL } from './nav';
import { checkPlacement } from './placement';
import type { World } from './world';

export const BOLT = { armor: 1, rockets: 2, turbo: 4 } as const;
export type BoltKind = keyof typeof BOLT;
export interface Zone { kind: 'storm' | 'flare'; team: number; owner: number; x: number; z: number; r: number; until: number }

export const habit = (w: World, pid: number, faction: string) => w.skirmish && w.players[pid]?.faction === faction;

// ---- United States: nobody left behind ----

export const painted = (w: World, t: Unit | Building, team: number) => t.paintT > w.time && t.paintTeam === team;

export function paint(w: World, src: Unit, t: Unit | Building) {
  if (!(isInf(src.kind) || src.kind === 'jeep') || !habit(w, src.owner, 'aegis')) return;
  const P = w.cfg.fx.paint;
  t.paintT = w.time + (w.players[src.owner].uplink ? P.uplinkTime : P.time); t.paintTeam = src.team;
}

export const paintMult = (w: World, t: Unit | Building, owner: number) => (habit(w, owner, 'aegis') && painted(w, t, w.players[owner].team) ? 1 + w.cfg.fx.paint.dmg : 1);

const unrecoverable = new Set(['heli', 'vbied', 'convoy']);
export const recoverable = (w: World, wreck: Unit) =>
  !wreck.alive && !isHero(wreck.kind) && !unrecoverable.has(wreck.kind) && habit(w, wreck.owner, 'aegis') && (wreck.recover > 0 || wreck.wreckT < w.cfg.fx.recovery.window);

export const recoverCost = (w: World, wreck: Unit) =>
  Math.round(w.def(wreck.owner, wreck.kind).cost * w.cfg.fx.recovery.cost * (w.players[wreck.owner].eff.salvage > 1 ? 0.9 : 1));

export function orderRecover(w: World, us: Unit[], wreckId: number) {
  const wreck = w.wrecks.find((x) => x.id === wreckId);
  if (!wreck || !recoverable(w, wreck)) return;
  for (const u of us) {
    if (u.kind !== 'builder' || u.owner !== wreck.owner) continue;
    const o = u.order; o.type = 'recover'; o.target = wreck; o.building = null; o.queue = []; o.x = wreck.x; o.z = wreck.z; o.field = w.nav.field(0, wreck.x, wreck.z); u.target = null;
  }
}

// Builder step for a 'recover' order: drive to the wreck, pay once, then work it back to life.
export function stepRecover(w: World, u: Unit, dt: number): [number, number] | null {
  const wreck = u.order.target as Unit | null;
  if (!wreck || wreck.alive || !w.wrecks.includes(wreck) || !recoverable(w, wreck)) { u.order.type = 'idle'; u.order.target = null; return null; }
  if (Math.hypot(wreck.x - u.x, wreck.z - u.z) > 6) return [wreck.x, wreck.z];
  if (wreck.recover === 0) {
    const p = w.players[u.owner], cost = recoverCost(w, wreck);
    if (p.money < cost) return null;
    p.money -= cost; p.spent += cost; wreck.recover = 1e-6;
  }
  wreck.recover += dt;
  if (wreck.recover >= w.cfg.fx.recovery.time) revive(w, wreck);
  return null;
}

function revive(w: World, wreck: Unit) {
  w.wrecks.splice(w.wrecks.indexOf(wreck), 1);
  const p = w.players[wreck.owner];
  Object.assign(wreck, { alive: true, hp: wreck.maxHp * w.cfg.fx.recovery.hp, wreckT: 0, recover: 0, cd: 0, deployT: -1, target: null, garrison: null, ride: null, riders: [], paintT: -99, stillT: 0, scrap: 0, lastHit: -99, order: newOrder() });
  wreck.y = wreck.py = w.terrain.heightAt(wreck.x, wreck.z); wreck.px = wreck.x; wreck.pz = wreck.z;
  w.units.push(wreck);
  p.reqLost = Math.max(0, p.reqLost - w.def(wreck.owner, wreck.kind).cost);
  w.emit({ t: 'recovered', x: wreck.x, z: wreck.z, owner: wreck.owner, k: wreck.kind });
}

function stepRequisition(w: World, dt: number) {
  const R = w.cfg.fx.requisition;
  for (const p of w.players) {
    if (p.defeated || !habit(w, p.id, 'aegis') || (p.reqT -= dt) > 0) continue;
    p.reqT += R.period;
    const v = Math.max(0, Math.round(R.base - R.penalty * p.reqLost)); p.reqLost = 0;
    if (v) { p.money += v; p.earned += v; w.emit({ t: 'cash', x: p.baseX, z: p.baseZ, v, owner: p.id }); }
    w.emit({ t: 'requisition', v, owner: p.id });
    if (p.human) w.say(p.id, v ? `[COMMAND NET] Requisition cleared: +$${v}` : '[COMMAND NET] Requisition withheld — casualty ceiling exceeded');
  }
}

function salvage(w: World, b: Building, dt: number) {
  const S = w.cfg.fx.bay;
  if ((b.salvT -= dt) > 0) return; b.salvT = S.interval;
  let best: Unit | null = null, bd = S.radius;
  for (const wr of w.wrecks) {
    if (recoverable(w, wr) && w.players[wr.owner].team === b.team) continue;
    const d = Math.hypot(wr.x - b.cx, wr.z - b.cz); if (d < bd) { bd = d; best = wr; }
  }
  if (!best) return;
  const p = w.players[b.owner], v = Math.round(w.def(best.owner, best.kind).cost * S.salvage * p.eff.salvage);
  w.wrecks.splice(w.wrecks.indexOf(best), 1);
  p.money += v; p.earned += v;
  w.emit({ t: 'cash', x: best.x, z: best.z, v, owner: b.owner }); w.emit({ t: 'salvaged', x: best.x, z: best.z, owner: b.owner, k: best.kind });
}

// ---- China: the collective holds the ground ----

export const dugIn = (w: World, u: Unit) => u.stillT >= w.cfg.fx.dig.time;
export const surging = (w: World, pid: number) => (w.players[pid]?.surgeT ?? 0) > 0;

export const moraleCostMult = (cfg: World['cfg'], morale: number, inf: boolean) => (inf && morale >= cfg.fx.morale.cheap ? cfg.fx.morale.cheapCost : 1);
export const moraleRof = (w: World, pid: number) => ((w.players[pid]?.morale ?? 0) >= w.cfg.fx.morale.fervor ? w.cfg.fx.morale.rof : 0);

const addMorale = (w: World, pid: number, v: number) => { const p = w.players[pid]; p.morale = Math.max(0, Math.min(100, p.morale + v)); };

export function farmIncome(w: World, b: Building) {
  const F = w.cfg.fx.farm;
  return b.doneT < 0 ? F.base : Math.min(F.max, F.base + Math.floor((w.time - b.doneT) / F.step));
}

export function fortRubble(w: World, pid: number, bid: number, ids: number[]): Building | null {
  const b = w.bById.get(bid), p = w.players[pid];
  if (!b || !p || p.defeated || !b.collapsed || b.forted || b.packed || !habit(w, pid, 'dominion') || !paletteOf(p.faction).includes('bunker')) return null;
  if (buildRequires(p.faction, 'bunker').some((r) => !w.has(pid, r))) return null;
  const d = w.cfg.buildings.bunker, cost = Math.round(d.cost * p.eff.buildCost * w.cfg.fx.fort.cost);
  if (p.money < cost) return null;
  const hw = d.w * B / 2, hd = d.d * B / 2;
  if (w.buildings.some((o) => o !== b && !o.collapsed && o.gx < b.cx + hw && o.gx + o.w * B > b.cx - hw && o.gz < b.cz + hd && o.gz + o.d * B > b.cz - hd)) return null;
  const crew = w.pickBuilders(pid, ids, b.cx, b.cz); if (!crew.length) return null;
  p.money -= cost; p.spent += cost; b.forted = true; b.scrap = 0;
  const f = w.addBuilding('bunker', pid, p.team, b.cx, b.cz); f.construct = 0; f.buildTime = d.buildTime * p.eff.buildTime * w.cfg.fx.fort.time; f.hp.fill(f.level);
  w.navDirty = true; w.emit({ t: 'construct', x: f.cx, z: f.cz, owner: pid });
  w.orderBuild(crew, f);
  return f;
}

function stepMorale(w: World, dt: number) {
  const M = w.cfg.fx.morale;
  for (const p of w.players) {
    if (!habit(w, p.id, 'dominion')) continue;
    p.surgeT = Math.max(0, p.surgeT - dt);
    if (p.morale >= 100 && p.surgeT <= 0 && !p.defeated) {
      p.surgeT = M.surge; p.morale = M.after;
      w.emit({ t: 'surge', x: p.baseX, z: p.baseZ, owner: p.id });
      if (p.human) w.say(p.id, `[PROPAGANDA DEPT] Morale peaks — production surge active (${M.surge}s)!`);
    }
  }
}

// ---- Middle East Coalition: improvise and move ----

export const boltable = (w: World, u: Unit) => u.alive && !isInf(u.kind) && u.kind !== 'builder' && u.kind !== 'truck' && u.kind !== 'convoy' && !u.garrison && habit(w, u.owner, 'militia');
export const boltCost = (w: World, k: BoltKind) => w.cfg.fx.bolts[k];

export function applyBolt(w: World, pid: number, us: Unit[], k: BoltKind) {
  const p = w.players[pid], bit = BOLT[k], cost = boltCost(w, k), X = w.cfg.fx.bolts;
  for (const u of us) {
    if (u.owner !== pid || !boltable(w, u) || u.bolts & bit || p.scrap < cost) continue;
    p.scrap -= cost; u.bolts |= bit;
    if (k === 'armor') { u.maxHp *= 1 + X.armorHp; u.hp *= 1 + X.armorHp; }
    w.emit({ t: 'bolt', x: u.x, z: u.z, owner: pid, k });
  }
}
export const boltDmg = (w: World, u: Unit) => (u.bolts & BOLT.rockets ? 1 + w.cfg.fx.bolts.rocketsDmg : 1);
export const boltSpeed = (w: World, u: Unit) => (u.bolts & BOLT.turbo ? 1 + w.cfg.fx.bolts.turboSpeed : 1);

export const canPack = (w: World, b: Building) =>
  b.owner >= 0 && b.done && !b.dead && PACKABLE.includes(b.type) && !b.garrison.length && w.time - b.lastHit > 5 && habit(w, b.owner, 'militia');

export function packBuilding(w: World, pid: number, bid: number): Unit | null {
  const b = w.bById.get(bid), p = w.players[pid];
  if (!b || b.owner !== pid || !canPack(w, b)) return null;
  for (const q of b.queue) p.money += q.paid ?? w.unitCost(pid, q.kind);
  b.queue = []; w.cancelResearch(pid, bid);
  removeBuilding(w, b);
  const u = w.spawnUnit('convoy', pid, b.cx, b.cz); u.packed = b.type;
  w.emit({ t: 'pack', x: b.cx, z: b.cz, owner: pid, k: b.type });
  return u;
}

// Silent removal (no rubble, scrap, loss tally): the building drove away.
function removeBuilding(w: World, b: Building) {
  b.alive.fill(0); b.hp.fill(0); b.aliveCount = 0; b.collapsed = true; b.packed = true; b.forted = true; b.dirty = true;
  const NC = w.nav.nc;
  for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) { const c = (b.gz / CELL + j) * NC + b.gx / CELL + i; w.nav.top[c] = -1e9; w.nav.bld[c] = -1; w.nav.touch(c); }
  w.navDirty = true;
}

export function orderUnpack(w: World, pid: number, uid: number, x: number, z: number, rot: boolean, dir: number | null, yaw?: number) {
  const u = w.units.find((v) => v.id === uid && v.owner === pid && v.alive && v.kind === 'convoy');
  if (!u?.packed) return;
  w.orderMove([u], x, z); u.unpackAt = { x, z, rot, dir, yaw };
}

function tryUnpack(w: World, u: Unit) {
  const at = u.unpackAt!, type = u.packed as BuildingType, d0 = w.cfg.buildings[type];
  const hasYaw = at.yaw !== undefined && Number.isFinite(at.yaw), useRot = !hasYaw && at.rot, angle = hasYaw ? at.yaw! : 0;
  const d = useRot ? { w: d0.d, d: d0.w } : d0;
  if (Math.hypot(at.x - u.x, at.z - u.z) > 9) return;
  u.unpackAt = null;
  const r = checkPlacement(w.buildEnv(), d.w, d.d, at.x, at.z, angle);
  if (!r.ok) { w.emit({ t: 'unpackFail', x: u.x, z: u.z, owner: u.owner }); if (w.players[u.owner].human) w.say(u.owner, `[CELL OPS] Cannot unpack here: ${r.reason}`); return; }
  const p = w.players[u.owner], b = w.addBuilding(type, u.owner, p.team, r.cx, r.cz, useRot, angle);
  b.construct = 0; b.buildTime = w.cfg.fx.pack.unpack; b.selfBuild = true; b.hp.fill(b.level); if (at.dir !== null) b.dir = at.dir; else if (hasYaw) b.dir = angle + Math.PI / 2;
  u.alive = false; u.hp = 0;
  w.navDirty = true; w.emit({ t: 'unpack', x: b.cx, z: b.cz, owner: u.owner, k: type });
}

export const hiddenCache = (w: World, b: Building, team: number) => b.type === 'cache' && b.team !== team && !enemyNear(w, b, team, w.cfg.fx.cache.radius);
function enemyNear(w: World, b: Building, team: number, r: number) {
  let found = false;
  w.hash.each<Unit>(b.cx, b.cz, r, (e) => { if (!found && e.alive && e.team === team && e.kind !== 'heli' && Math.hypot(e.x - b.cx, e.z - b.cz) <= r) found = true; });
  return found;
}

function stepCache(w: World, b: Building, step: number) {
  const C = w.cfg.fx.cache;
  w.hash.each<Unit>(b.cx, b.cz, C.radius, (e) => { if (e.alive && e.owner === b.owner && e.hp < e.maxHp && Math.hypot(e.x - b.cx, e.z - b.cz) <= C.radius) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * C.heal * step); });
  if (b.charges <= 0) return;
  let foe = false;
  w.hash.each<Unit>(b.cx, b.cz, C.trigger, (e) => { if (!foe && e.alive && e.team !== b.team && e.kind !== 'heli' && Math.hypot(e.x - b.cx, e.z - b.cz) <= C.trigger) foe = true; });
  if (!foe) return;
  b.charges = 0;
  for (let i = 0; i < C.ambush; i++) { const a = (i / C.ambush) * Math.PI * 2; w.spawnUnit('squad', b.owner, b.cx + Math.cos(a) * 5, b.cz + Math.sin(a) * 5); }
  w.emit({ t: 'ambush', x: b.cx, z: b.cz, owner: b.owner });
  if (w.players[b.owner]?.human) w.say(b.owner, '[CELL OPS] Hidden cache sprung — ambush squads deployed!');
}

function stepScrap(w: World, step: number, mec: boolean[]) {
  const S = w.cfg.fx.scrap, rubble = w.buildings.filter((b) => b.collapsed && b.scrap > 0);
  if (!rubble.length && !w.wrecks.some((x) => x.scrap > 0)) return;
  for (const u of w.units) {
    if (!u.alive || !mec[u.owner] || !isInf(u.kind) || u.garrison || u.ride) continue;
    let src: Unit | Building | null = null, bd = S.radius;
    for (const x of w.wrecks) if (x.scrap > 0) { const d = Math.hypot(x.x - u.x, x.z - u.z); if (d < bd) { bd = d; src = x; } }
    for (const b of rubble) if (b.scrap > 0) { const d = Math.max(0, Math.hypot(b.cx - u.x, b.cz - u.z) - b.radius); if (d < bd) { bd = d; src = b; } }
    if (!src) continue;
    const take = Math.min(S.rate * step, src.scrap); src.scrap -= take; w.players[u.owner].scrap += take;
    if (src instanceof Unit && src.scrap <= 0) w.wrecks.splice(w.wrecks.indexOf(src), 1);
  }
}

// ---- storms ----

export function stormMult(w: World, u: Unit, k: 'vision' | 'range') {
  for (const z of w.zones) if (z.kind === 'storm' && z.until > w.time && z.team !== u.team && Math.hypot(u.x - z.x, u.z - z.z) <= z.r) return w.cfg.powers.storm[k];
  return 1;
}

// ---- hooks & step ----

export function onUnitKilled(w: World, u: Unit, by: number) {
  const cost = w.def(u.owner, u.kind).cost, v = w.players[u.owner], M = w.cfg.fx.morale;
  u.recover = 0; u.scrap = isInf(u.kind) ? 0 : Math.round(cost * w.cfg.fx.scrap.wreck);
  if (habit(w, u.owner, 'aegis') && u.kind !== 'convoy') v.reqLost += cost;
  if (habit(w, u.owner, 'dominion')) addMorale(w, u.owner, -cost * M.loss);
  if (by >= 0 && by !== u.owner && habit(w, by, 'dominion')) addMorale(w, by, cost * M.kill);
}

export function onBuildingLost(w: World, b: Building) {
  if (b.packed) return;
  b.scrap = w.cfg.fx.scrap.rubble;
  if (b.owner >= 0 && habit(w, b.owner, 'dominion')) addMorale(w, b.owner, -w.cfg.fx.morale.building);
}

export function onBuilt(w: World, b: Building) {
  b.doneT = w.time;
  if (b.type === 'cache') b.charges = 1;
}

export function stepHabits(w: World, dt: number) {
  if (!w.skirmish) return;
  const ps = w.players, dom = ps.map((p) => p.faction === 'dominion'), mec = ps.map((p) => p.faction === 'militia');
  stepRequisition(w, dt); stepMorale(w, dt);
  for (const u of w.units) {
    if (!u.alive || !dom[u.owner] || !isInf(u.kind)) continue;
    if (u.garrison || u.ride || Math.abs(u.x - u.px) + Math.abs(u.z - u.pz) > 1e-3) u.stillT = 0; else u.stillT += dt;
  }
  for (const u of w.units) if (u.alive && u.unpackAt && u.kind === 'convoy') tryUnpack(w, u);
  for (const b of w.buildings) if (b.type === 'recoverybay' && b.done && !b.dead && b.owner >= 0) salvage(w, b, dt);
  w.zones = w.zones.filter((z) => z.until > w.time);

  const acc = (w.habitT += dt); if (acc < 0.5) return; w.habitT = 0;
  const M = w.cfg.fx.morale, SP = w.cfg.fx.speaker, gain = ps.map(() => 0), speakers = ps.map(() => 0);
  for (const u of w.units) if (u.alive && u.horde && dom[u.owner]) gain[u.owner] += M.crowd;
  for (const b of w.buildings) {
    if (!b.done || b.dead || b.owner < 0) continue;
    if (b.type === 'cache' && mec[b.owner]) stepCache(w, b, acc);
    if (b.type === 'speaker' && dom[b.owner]) {
      speakers[b.owner]++;
      w.hash.each<Unit>(b.cx, b.cz, SP.radius, (e) => { if (e.alive && e.team === b.team && isInf(e.kind) && Math.hypot(e.x - b.cx, e.z - b.cz) <= SP.radius) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * SP.heal * acc); });
    }
  }
  for (const p of ps) if (dom[p.id] && !p.defeated) addMorale(w, p.id, (Math.min(M.crowdCap, gain[p.id]) + Math.min(SP.cap, speakers[p.id]) * SP.morale - M.decay) * acc);
  stepScrap(w, acc, mec);
}
