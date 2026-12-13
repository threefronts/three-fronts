import { B, HERO, UNIT_FACTION, isHero, POWERS, POWER_FACTION, isInf, UNIT_REQUIRES, cloneBalance, sellValue, upgradeHost, upgradeLock, type Balance, type BuildingType, type PointKind, type PowerKind, type UnitDef, type UnitKind } from './config';
import { buildRequires, effectiveFor, effectiveUnits, mergeMods, paletteOf, powerRequires } from './factions';
import { applyBolt, dugIn, farmIncome, fortRubble, moraleCostMult, onBuildingLost, onBuilt, onUnitKilled, orderRecover, orderUnpack, packBuilding, painted, stepHabits, stormMult, surging, type BoltKind, type Zone } from './habits';
import { stepAbilities, toggleDeploy } from './abilities';
import { ensureConnected } from './connect';
import { visionMult } from './daycycle';
import { Building, CapturePoint, Unit, armorOf, bump, emptyTally, habitDefaults, newOrder, type Marker, type Player, type Projectile } from './entities';
import { Hash, NavGrid, type NavClass } from './nav';
import { Rng, clamp } from './rng';
import type { Terrain } from './terrain';
import { baseSupply, buildTerrain, getMap, populate, type MapDef } from './maps';
import { checkPlacement, type PlaceEnv } from './placement';
import { growBlocks, needsWork, registerBuilding, stepCollapse } from './buildings';
import { explode, stepGun, stepProjectiles, type Target } from './combat';
import { canEnter, placeY, stepUnit } from './movement';

export interface GameEvent { t: string; [k: string]: any }
export interface PlayerSpec { name: string; human: boolean; team: number; faction?: string; sub?: string; slot?: number }
export interface Ticker { update(dt: number): void }
// Scheduled work is plain data (no closures) so pending strikes survive a save game.
export type Scheduled = { k: 'shell'; x: number; z: number; dmg: number; splash: number; w: 'shell' | 'bomb'; pid: number } | { k: 'kill'; u: Unit | null };

export const PLAYER_COLORS = [0x3b82f6, 0xef4444, 0x22c55e, 0xeab308, 0xa855f7, 0x22d3ee];

export class World {
  cfg: Balance; rng: Rng; time = 0; tickN = 0; seed: number; map: MapDef; size: number;
  terrain: Terrain; nav: NavGrid; hash: Hash;
  players: Player[] = []; units: Unit[] = []; buildings: Building[] = []; points: CapturePoint[] = [];
  projectiles: Projectile[] = []; markers: Marker[] = []; wrecks: Unit[] = [];
  bById = new Map<number, Building>(); pending: { at: number; ev: Scheduled }[] = [];
  events: GameEvent[] = []; chat: { t: number; owner: number; team: number; text: string }[] = [];
  // Match identity: the career merges a finished match once, even when its save is loaded again.
  id = Math.random().toString(36).slice(2);
  emitFx = true; winner = -2; navDirty = false; navAt = 0; ais: Ticker[] = []; abilT = 0; reveals: { team: number; x: number; z: number; r: number; until: number }[] = [];
  // Campaign hooks: per-player tech whitelist (null = everything) and whether checkVictory may end the game on its own.
  allowed: { pid: number; units?: string[]; buildings?: string[]; upgrades?: string[]; powers?: string[] } | null = null; autoWin = true;
  allows(pid: number, k: 'units' | 'buildings' | 'upgrades' | 'powers', id: string) { const a = this.allowed, l = a?.pid === pid ? a[k] : undefined; return !l || l.includes(id); }
  // Faction palettes and habits are skirmish rules; campaign missions (which always set an allow-list) keep the classic shared rules.
  get skirmish() { return !this.allowed; }
  zones: Zone[] = []; habitT = 0; kothTeam = -1; kothLeft = 180;
  private gatherT = 0; private pointT = 0; private victT = 0; private markerId = 1;

  constructor(specs: PlayerSpec[], seed = 1, cfg: Balance = cloneBalance(), mapId = 'valley') {
    this.cfg = cfg; this.seed = seed; this.rng = new Rng(seed * 7919 + 13);
    const def = this.map = getMap(mapId); this.size = def.size;
    const n = Math.min(specs.length, def.maxPlayers);
    this.terrain = buildTerrain(def, seed, n, cfg.terrain.waterLevel);
    this.nav = new NavGrid(this.terrain, [0.55, 0.9]); this.hash = new Hash(def.size);
    specs.slice(0, n).forEach((s, i) => {
      const [bx, bz] = def.slots[s.slot ?? i], eff = effectiveFor(s.faction ?? 'aegis', s.sub ?? '');
      const p: Player = { id: i, team: s.team, name: s.name, human: s.human, color: PLAYER_COLORS[(s.slot ?? i) % PLAYER_COLORS.length], money: cfg.economy.startMoney * eff.startMoney, income: 0,
        baseX: bx, baseZ: bz, defeated: false, cd: Object.fromEntries(POWERS.map((k) => [k, 0])) as Record<PowerKind, number>, upgrades: new Set(), heroCd: 0, heroLost: 0, spent: 0, made: 0, earned: 0, kills: 0, lost: 0, tally: emptyTally(), gathered: 0, gatherRate: 0, slot: s.slot ?? i, faction: s.faction ?? 'aegis', sub: s.sub ?? '', eff, defs: effectiveUnits(cfg, eff), ...habitDefaults(cfg.fx.requisition.period) };
      this.players.push(p); this.buildBase(p);
    });
    for (const [k, x, z] of def.points) this.addPoint(k, x, z, cfg.supply.stock);
    this.players.forEach((p) => { const [x, z] = baseSupply(def, p.slot); this.addPoint('supply', x, z, cfg.supply.baseStock); });
    populate(this, def, n);
    if (this.cfg.mutators?.nightRaid) {
      this.cfg.cycle = { enabled: true, dayLength: 1e9, start: 0.75, nightVision: 0.5 };
      this.cfg.powers.flare.cooldown = 16;
      this.cfg.powers.flare.cost = 50;
    }
    if (this.cfg.mutators?.scrapyard) this.spawnScrapyard();
    this.nav.rebuild();
    ensureConnected(this); this.nav.rebuild();
  }

  private spawnScrapyard() {
    const kinds: UnitKind[] = ['tank', 'apc', 'howitzer', 'jeep', 'tank', 'apc', 'jeep', 'howitzer'];
    const cx = this.size / 2, cz = this.size / 2;
    for (let i = 0; i < kinds.length; i++) {
      const a = (i / kinds.length) * Math.PI * 2 + 0.35, r = 14 + (i % 3) * 11;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (this.terrain.heightAt(x, z) <= this.terrain.waterLevel + 0.3) continue;
      const k = kinds[i], d = this.cfg.units[k];
      const u = new Unit(k, 0, -1, x, z, d.hp, d.armor);
      u.alive = false; u.hp = 0; u.heading = a + 1.1; u.y = this.terrain.heightAt(x, z);
      u.wreckT = 999; u.scrap = Math.round(d.cost * this.cfg.fx.scrap.wreck);
      this.wrecks.push(u);
    }
  }

  private addPoint(k: PointKind, x: number, z: number, stock: number) {
    const p = new CapturePoint(k, x, z); p.baseY = this.terrain.heightAt(x, z); if (k === 'supply') p.stock = p.maxStock = stock; this.points.push(p);
  }

  private buildBase(p: Player) {
    this.addBuilding('hq', p.id, p.team, p.baseX, p.baseZ);
    const sx = Math.sign(this.size / 2 - p.baseX) || 1, sz = Math.sign(this.size / 2 - p.baseZ) || 1;
    for (let i = 0; i < this.cfg.build.startSquads; i++) { const u = this.spawnUnit('squad', p.id, p.baseX + sx * (10 + i * 2.2), p.baseZ + sz * 9); u.heading = Math.atan2(sz, sx); }
    for (let i = 0; i < this.cfg.build.startBuilders; i++) this.spawnUnit('builder', p.id, p.baseX + sx * (10 + i * 3), p.baseZ - sz * 9);
    for (let i = 0; i < this.cfg.supply.startTrucks; i++) this.spawnUnit('truck', p.id, p.baseX - sx * (8 + i * 3), p.baseZ + sz * 11);
  }

  buildEnv(): PlaceEnv {
    return {
      terrain: this.terrain, gap: this.cfg.build.gap,
      rects: this.buildings.filter((b) => !b.collapsed).map((b) => ({
        x0: b.gx, z0: b.gz, x1: b.gx + b.w * B, z1: b.gz + b.d * B,
        cx: b.cx, cz: b.cz, hw: b.w * B / 2, hd: b.d * B / 2, yaw: b.yaw,
      })),
      points: this.points.map((p) => ({ x: p.x, z: p.z, r: this.cfg.points[p.kind].radius })),
    };
  }

  has(pid: number, type: BuildingType) { return this.buildings.some((b) => b.owner === pid && b.type === type && b.done && !b.dead); }

  sellBuilding(pid: number, bid: number): boolean {
    const b = this.bById.get(bid), p = this.players[pid];
    if (!b || !p || b.owner !== pid || b.dead || b.collapseT >= 0) return false;
    for (const u of b.garrison.slice()) this.ejectUnit(u, b);
    for (const q of b.queue) p.money += q.paid ?? this.unitCost(pid, q.kind);
    this.cancelResearch(pid, bid);
    b.queue = []; p.money += sellValue(this.cfg, b.type) * (b.done ? 1 : b.construct);
    b.collapseT = 0; this.navDirty = true; return true;
  }

  placeBuilding(pid: number, type: BuildingType, x: number, z: number, builderIds: number[] = [], rot = false, queue = false, dir?: number, yaw?: number): Building | null {
    const p = this.players[pid], d0 = this.cfg.buildings[type];
    const hasYaw = yaw !== undefined && Number.isFinite(yaw);
    const useRot = !hasYaw && rot;
    const d = useRot ? { ...d0, w: d0.d, d: d0.w } : d0, cost = Math.round(d.cost * (p?.eff.buildCost ?? 1));
    const angle = hasYaw ? yaw! : 0;
    if (!p || p.defeated || !this.canConstruct(pid, type) || p.money < cost) return null;
    if (buildRequires(p.faction, type, !this.skirmish).some((req) => !this.has(pid, req))) return null;
    const r = checkPlacement(this.buildEnv(), d.w, d.d, x, z, angle); if (!r.ok) return null;
    const crew = this.pickBuilders(pid, builderIds, r.cx, r.cz); if (!crew.length) return null;
    p.money -= cost; p.spent += cost;
    const b = this.addBuilding(type, pid, p.team, r.cx, r.cz, useRot, angle); b.construct = 0; b.buildTime = d.buildTime * p.eff.buildTime; b.hp.fill(b.level);
    if (dir !== undefined && Number.isFinite(dir)) b.dir = dir;
    else if (hasYaw) b.dir = angle + Math.PI / 2;
    this.navDirty = true; this.emit({ t: 'construct', x: b.cx, z: b.cz, owner: pid });
    this.orderBuild(crew, b, queue);
    return b;
  }

  canConstruct(pid: number, type: BuildingType) { const p = this.players[pid]; return !!p && paletteOf(p.faction, !this.skirmish).includes(type) && this.allows(pid, 'buildings', type); }

  pickBuilders(pid: number, ids: number[], x: number, z: number): Unit[] {
    const mine = this.units.filter((u) => u.alive && u.owner === pid && u.kind === 'builder');
    const chosen = mine.filter((u) => ids.includes(u.id));
    if (chosen.length) return chosen;
    const free = mine.filter((u) => u.order.type !== 'build' || !u.order.building || u.order.building.done);
    free.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    return free.slice(0, 1);
  }

  orderBuild(us: Unit[], b: Building, queue = false) {
    for (const u of us) {
      if (u.kind !== 'builder') continue;
      const o = u.order;
      if (queue && o.type === 'build' && o.building && needsWork(o.building)) { if (o.building !== b && !o.queue.includes(b)) o.queue.push(b); continue; }
      o.queue = []; this.setBuild(u, b);
    }
  }

  advanceBuild(u: Unit) {
    const o = u.order; let n: Building | undefined;
    while ((n = o.queue.shift()) && !needsWork(n));
    if (n) this.setBuild(u, n); else { o.type = 'idle'; o.building = null; }
  }

  private setBuild(u: Unit, b: Building) {
    const o = u.order; o.type = 'build'; o.building = b; o.target = null; o.x = b.cx; o.z = b.cz; o.field = this.nav.field(0, b.cx, b.cz); u.target = null;
  }

  addBuilding(type: BuildingType, owner: number, team: number, cx: number, cz: number, rot = false, yaw = 0) {
    const d = this.cfg.buildings[type];
    const b = new Building(type, owner, team, cx, cz, rot ? d.d : d.w, rot ? d.w : d.d, d.floors, d.blockHp * (this.players[owner]?.eff.buildingHp ?? 1), d.capacity, yaw);
    this.buildings.push(b); registerBuilding(this, b); return b;
  }

  emit(e: GameEvent) { if (this.emitFx) this.events.push(e); }
  say(owner: number, text: string) { const p = this.players[owner]; this.chat.push({ t: this.time, owner, team: p ? p.team : -1, text }); if (this.chat.length > 30) this.chat.shift(); }
  spawnProj(p: Omit<Projectile, 'px' | 'py' | 'pz'>) { this.projectiles.push({ ...p, px: p.x, py: p.y, pz: p.z }); }
  schedule(delay: number, ev: Scheduled) { this.pending.push({ at: this.time + delay, ev }); }
  private fire(e: Scheduled) {
    if (e.k === 'kill') { if (e.u?.alive) this.killUnit(e.u, -1); return; }
    this.spawnProj({ x: e.x, y: 90, z: e.z, tx: e.x, tz: e.z, ty: 0, vx: 0, vz: 0, vy: -45, weapon: e.w, owner: e.pid, team: this.players[e.pid].team, dmg: e.dmg, splash: e.splash, life: 6 });
  }

  def(owner: number, kind: UnitKind): UnitDef { return this.players[owner]?.defs[kind] ?? this.cfg.units[kind]; }
  refreshDefs() { for (const p of this.players) p.defs = effectiveUnits(this.cfg, p.eff); }

  spawnUnit(kind: UnitKind, owner: number, x: number, z: number) {
    const p = this.players[owner], d = this.def(owner, kind);
    const u = new Unit(kind, owner, p.team, x, z, d.hp, armorOf(kind), Math.atan2(this.size / 2 - z, this.size / 2 - x));
    u.y = this.terrain.heightAt(x, z) + (kind === 'heli' ? 9 : 0); u.py = u.y;
    if (isHero(kind)) { u.rank = 1; u.maxHp = u.hp = u.maxHp * (1 + this.cfg.vet.hp); }
    this.units.push(u); return u;
  }

  inCraterCover(u: Unit) { return isInf(u.kind) && !u.garrison && !u.ride && this.terrain.craterAt(u.x, u.z) > 0.25; }

  damageUnit(u: Unit, dmg: number, by: number, src: Unit | null = null) {
    if (!u.alive || dmg <= 0 || u.inv) return;
    if (dugIn(this, u)) dmg *= this.cfg.fx.dig.dmg;
    if (this.inCraterCover(u)) dmg *= 0.75;
    u.hp -= dmg; u.lastHit = this.time;
    if (u.hp <= 0) { this.killUnit(u, by); if (src?.alive) this.addXp(src, this.def(u.owner, u.kind).cost); }
  }

  addXp(u: Unit, v: number) {
    const V = this.cfg.vet, cost = this.def(u.owner, u.kind).cost; u.xp += v * (isHero(u.kind) ? this.cfg.hero.xp : 1);
    while (u.rank < V.ranks.length && u.xp >= V.ranks[u.rank] * cost) {
      u.rank++; const add = u.maxHp * V.hp; u.maxHp += add; u.hp = Math.min(u.maxHp, u.hp + add + u.maxHp * V.heal);
      this.emit({ t: 'promote', x: u.x, z: u.z, owner: u.owner, rank: u.rank });
    }
  }

  killUnit(u: Unit, by: number) {
    u.alive = false; u.hp = 0;
    if (u.garrison) { u.garrison.garrison.splice(u.garrison.garrison.indexOf(u), 1); u.garrison = null; }
    if (u.ride) { u.ride.riders.splice(u.ride.riders.indexOf(u), 1); u.ride = null; }
    u.riders.slice().forEach((r, k) => { this.dismount(r, k); this.damageUnit(r, r.maxHp * this.cfg.transport.ejectDmg, by); });
    onUnitKilled(this, u, by);
    const v = this.players[u.owner]; v.lost++; bump(v.tally.lost, u.kind);
    if (by >= 0 && this.players[by]) { const p = this.players[by], kv = p.kv ??= {}; p.kills++; kv[u.owner] = (kv[u.owner] ?? 0) + 1; bump(p.tally.killed, u.kind); }
    if (!isInf(u.kind)) { u.wreckT = 0; this.wrecks.push(u); if (this.wrecks.length > 40) this.wrecks.shift(); }
    this.emit({ t: 'death', x: u.x, y: u.y, z: u.z, k: u.kind, owner: u.owner });
    if (isHero(u.kind)) { const p = this.players[u.owner]; p.heroCd = this.cfg.hero.respawn; p.heroLost++; this.emit({ t: 'heroLost', x: u.x, z: u.z, k: u.kind, owner: u.owner }); }
  }

  heroOf(pid: number) { return this.units.find((u) => u.alive && u.owner === pid && isHero(u.kind)) ?? null; }
  heroQueued(pid: number) { return this.buildings.some((b) => b.owner === pid && !b.dead && b.queue.some((q) => isHero(q.kind))); }
  // '' = trainable now (money aside); otherwise why not.
  heroLock(pid: number): string {
    const p = this.players[pid]; if (!p || p.defeated) return 'Unavailable';
    if (this.heroOf(pid) || this.heroQueued(pid)) return 'Hero already deployed';
    if (p.heroCd > 0) return `Available in ${Math.ceil(p.heroCd)}s`;
    return this.has(pid, UNIT_REQUIRES[HERO[p.faction]]!) ? '' : 'Requires techlab';
  }
  canBuildHero(pid: number) { const p = this.players[pid]; return !this.heroLock(pid) && this.allows(pid, 'units', HERO[p.faction]) && p.money >= this.unitCost(pid, HERO[p.faction]); }
  unitCost(pid: number, kind: UnitKind) {
    const p = this.players[pid], c = this.def(pid, kind).cost, m = moraleCostMult(this.cfg, p?.morale ?? 0, isInf(kind));
    return isHero(kind) && p?.heroLost ? Math.round(c * this.cfg.hero.rebuildCost) : m !== 1 ? Math.round(c * m / 5) * 5 : c;
  }

  tunnelUnits(pid: number) { return this.units.filter((u) => u.alive && u.owner === pid && u.garrison?.type === 'tunnel'); }
  private tunnels(pid: number) { return this.buildings.filter((b) => b.type === 'tunnel' && b.owner === pid && b.done && !b.dead); }
  unload(pid: number, bid: number) {
    const b = this.bById.get(bid);
    if (!b) { const v = this.units.find((u) => u.id === bid && u.owner === pid && u.alive); if (v) this.orderUnload([v]); return; }
    if (b.dead) return;
    if (b.type === 'tunnel') { if (b.owner === pid) this.tunnelUnits(pid).forEach((u, i) => { this.ejectUnit(u, b, i); this.toRally(u, b); }); return; }
    b.garrison.filter((u) => u.owner === pid).forEach((u) => this.ejectUnit(u, b));
  }
  unloadOne(pid: number, bid: number, uid: number) {
    const u = this.units.find((x) => x.id === uid && x.owner === pid && x.alive); if (!u) return;
    if (u.ride) { if (u.ride.id === bid) this.dismount(u, u.ride.riders.length); return; }
    const b = this.bById.get(bid); if (!b || b.dead || !u.garrison) return;
    if (b.type === 'tunnel' ? u.garrison.type === 'tunnel' && b.owner === pid : u.garrison === b) { this.ejectUnit(u, b, b.type === 'tunnel' ? u.id % 10 : -1); this.toRally(u, b); }
  }
  private toRally(u: Unit, b: Building) { if (b.type === 'tunnel' && b.rally) this.orderMove([u], b.rally.x, b.rally.z); }
  // Right-clicking onto a full holder swaps out the weakest occupants to make room for the newcomers.
  private swapOut(occ: Unit[], cap: number, incoming: number, out: (u: Unit) => void) {
    occ.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.id - b.id).slice(0, Math.max(0, incoming - (cap - occ.length))).forEach(out);
  }

  canBoard(u: Unit, v: Unit) { return v.alive && v.kind === 'apc' && v.owner === u.owner && isInf(u.kind) && !u.ride && !v.garrison && v.riders.length < this.cfg.transport.capacity; }
  orderBoard(us: Unit[], v: Unit, swap = false) {
    if (swap && v.alive && !v.garrison) this.swapOut(v.riders, this.cfg.transport.capacity, us.filter((u) => isInf(u.kind) && u.owner === v.owner && !u.ride).length, (r) => this.dismount(r, v.riders.length));
    for (const u of us) {
      if (!this.canBoard(u, v)) continue;
      this.release(u, v.x, v.z); u.deployT = -1;
      const o = u.order; o.type = 'board'; o.target = v; o.building = null; o.x = v.x; o.z = v.z; o.field = this.nav.field(1, v.x, v.z);
    }
  }
  board(u: Unit, v: Unit) {
    if (!this.canBoard(u, v)) return;
    u.ride = v; v.riders.push(u); u.order = newOrder(); u.target = null; u.x = v.x; u.z = v.z;
    this.emit({ t: 'board', x: v.x, z: v.z, owner: u.owner, id: v.id });
  }
  dismount(u: Unit, k = 0) {
    const v = u.ride; if (!v) return;
    v.riders.splice(v.riders.indexOf(u), 1); u.ride = null;
    const a = v.heading + Math.PI + (k - 2) * 0.6, r = 3.2 + (k & 1) * 1.4;
    let x = clamp(v.x + Math.cos(a) * r, 3, this.size - 3), z = clamp(v.z + Math.sin(a) * r, 3, this.size - 3);
    if (this.nav.isBlocked(1, x, z)) { x = v.x; z = v.z; }
    u.x = u.px = x; u.z = u.pz = z; u.y = u.py = this.terrain.heightAt(x, z); u.heading = v.heading;
  }
  unloadApc(vs: Unit[]) {
    for (const v of vs) if (v.riders.length) { v.riders.slice().forEach((u, k) => this.dismount(u, k)); this.emit({ t: 'unload', x: v.x, z: v.z, owner: v.owner, id: v.id }); }
  }
  // Moving carriers drop their passengers on arrival; stationary ones unload on the spot.
  orderUnload(vs: Unit[]) {
    for (const v of vs) {
      if (v.kind !== 'apc' || !v.riders.length) continue;
      const o = v.order;
      if ((o.type === 'move' || o.type === 'attackMove') && Math.hypot(o.fx - v.x, o.fz - v.z) > 6) o.type = 'unload'; else this.unloadApc([v]);
    }
  }

  enterGarrison(u: Unit, b: Building) {
    if (!canEnter(u, b, this)) return;
    if (b.type === 'tunnel') { u.garrison = b; u.x = b.cx; u.z = b.cz; u.order = newOrder(); u.target = null; this.emit({ t: 'tunnel', x: b.cx, z: b.cz, owner: u.owner }); return; }
    u.garrison = b; b.garrison.push(u); u.x = b.cx; u.z = b.cz; u.order = newOrder(); u.target = null;
  }
  ejectUnit(u: Unit, b: Building, k = -1) {
    const i = b.garrison.indexOf(u); if (i >= 0) b.garrison.splice(i, 1);
    u.garrison = null;
    if (k >= 0) { const a = (b.dir ?? 0) + k * 2.4, r = Math.max(b.w, b.d) + 2 + Math.sqrt(k) * 1.6; u.x = clamp(b.cx + Math.cos(a) * r, 3, this.size - 3); u.z = clamp(b.cz + Math.sin(a) * r, 3, this.size - 3); if (k === 0) this.emit({ t: 'tunnel', x: b.cx, z: b.cz, owner: u.owner }); }
    else if (b.dir !== null) {
      const dx = Math.cos(b.dir), dz = Math.sin(b.dir), r = Math.abs(dx) * (b.w * B / 2) + Math.abs(dz) * (b.d * B / 2) + 2.5 + this.rng.range(0, 1.5);
      u.x = clamp(b.cx + dx * r, 3, this.size - 3); u.z = clamp(b.cz + dz * r, 3, this.size - 3);
    } else { u.x = clamp(b.cx + this.rng.range(-1, 1), 3, this.size - 3); u.z = clamp(b.gz + b.d * B + 2 + this.rng.range(0, 2), 3, this.size - 3); }
    u.y = this.terrain.heightAt(u.x, u.z); u.px = u.x; u.pz = u.z; u.py = u.y;
  }

  vcell = 4; vn = 0; visN = 0; visionK = 1; vis: Uint8Array[] = []; expl: Uint8Array[] = []; private visT = 99;
  visible(team: number, x: number, z: number) {
    const g = this.vis[team]; if (!g) return false;
    return g[Math.min(this.vn - 1, Math.max(0, (z / this.vcell) | 0)) * this.vn + Math.min(this.vn - 1, Math.max(0, (x / this.vcell) | 0))] === 1;
  }
  stepVision(dt: number) {
    this.visT += dt; if (this.visT < 0.25) return; this.visT = 0; this.visN++;
    const n = this.vn = Math.ceil(this.size / this.vcell), C = this.vcell;
    for (const p of this.players) if (!this.vis[p.team]) { this.vis[p.team] = new Uint8Array(n * n); this.expl[p.team] = new Uint8Array(n * n); }
    for (const g of this.vis) g?.fill(0);
    const stamp = (team: number, x: number, z: number, r: number) => {
      const g = this.vis[team], e = this.expl[team], i0 = Math.max(0, ((x - r) / C) | 0), i1 = Math.min(n - 1, ((x + r) / C) | 0), j0 = Math.max(0, ((z - r) / C) | 0), j1 = Math.min(n - 1, ((z + r) / C) | 0), r2 = r * r;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = (i + 0.5) * C - x, dz = (j + 0.5) * C - z; if (dx * dx + dz * dz <= r2) g[j * n + i] = e[j * n + i] = 1; }
    };
    const vm = visionMult(this.cfg.cycle, this.time) * this.visionK;
    const flares = this.zones.filter((z) => z.kind === 'flare' && z.until > this.time);
    const lit = (x: number, z: number) => flares.some((f) => Math.hypot(x - f.x, z - f.z) <= f.r);
    const storm = this.zones.length > 0, uplinkTeams = new Set(this.players.filter((p) => p.uplink).map((p) => p.team)), R = this.cfg.fx.paint.reveal;
    for (const u of this.units) if (u.alive) {
      const uvm = flares.length && lit(u.x, u.z) ? Math.max(vm, this.visionK) : vm;
      stamp(u.team, u.x, u.z, this.def(u.owner, u.kind).vision * uvm * (storm ? stormMult(this, u, 'vision') : 1));
      if (u.paintT > this.time && uplinkTeams.has(u.paintTeam)) stamp(u.paintTeam, u.x, u.z, R);
    }
    for (const b of this.buildings) if (b.owner >= 0 && !b.dead) {
      const bvm = flares.length && lit(b.cx, b.cz) ? Math.max(vm, this.visionK) : vm;
      stamp(b.team, b.cx, b.cz, (!b.done ? 26 : this.cfg.buildings[b.type].vision ?? 42) * bvm);
    }
    this.reveals = this.reveals.filter((r) => r.until > this.time); for (const r of this.reveals) stamp(r.team, r.x, r.z, r.r);
  }

  alliedTo(a: number, b: number) { return this.players[a].team === this.players[b].team; }

  // ---- orders ----
  private release(u: Unit, x = u.x, z = u.z) {
    if (u.ride) { this.dismount(u); return; }
    const g = u.garrison; if (!g) return;
    if (g.type !== 'tunnel') { this.ejectUnit(u, g); return; }
    const exit = this.tunnels(u.owner).sort((a, b) => Math.hypot(a.cx - x, a.cz - z) - Math.hypot(b.cx - x, b.cz - z))[0] ?? g;
    this.ejectUnit(u, exit, (u.id % 10));
  }
  orderMove(us: Unit[], x: number, z: number, attackMove = false, queue = false) {
    us.forEach((u, i) => {
      const r = 2.6 * Math.sqrt(i), a = i * 2.4;
      const fx = clamp(x + Math.cos(a) * r, 3, this.size - 3), fz = clamp(z + Math.sin(a) * r, 3, this.size - 3);
      const o = u.order;
      if (queue && (o.type === 'move' || o.type === 'attackMove')) {
        if (!o.waypoints) o.waypoints = [];
        o.waypoints.push([fx, fz]);
        return;
      }
      this.release(u, x, z); u.deployT = -1; u.unpackAt = null;
      o.type = attackMove ? 'attackMove' : 'move'; o.x = x; o.z = z; o.target = null; o.building = null; o.waypoints = [];
      o.fx = fx; o.fz = fz;
      o.field = u.kind === 'heli' ? null : this.nav.field((isInf(u.kind) ? 1 : 0) as NavClass, x, z);
      if (!attackMove) u.target = null;
    });
  }
  orderHold(us: Unit[]) {
    for (const u of us) {
      const o = u.order; o.type = 'hold'; o.target = null; o.building = null; o.waypoints = []; o.field = null;
    }
  }
  orderGuard(us: Unit[], x: number, z: number, target: Unit | Building | null = null) {
    us.forEach((u, i) => {
      this.release(u, x, z); u.deployT = -1; u.unpackAt = null;
      const r = 2.6 * Math.sqrt(i), a = i * 2.4;
      const o = u.order; o.type = 'guard'; o.x = x; o.z = z; o.target = target; o.building = null; o.waypoints = [];
      o.fx = clamp(x + Math.cos(a) * r, 3, this.size - 3); o.fz = clamp(z + Math.sin(a) * r, 3, this.size - 3);
      o.field = null;
    });
  }
  orderScatter(us: Unit[]) {
    if (!us.length) return;
    const cx = us.reduce((s, u) => s + u.x, 0) / us.length, cz = us.reduce((s, u) => s + u.z, 0) / us.length;
    us.forEach((u, i) => {
      this.release(u, u.x, u.z); u.deployT = -1; u.unpackAt = null;
      const dx = u.x - cx, dz = u.z - cz, len = Math.hypot(dx, dz);
      const ang = len > 0.4 ? Math.atan2(dz, dx) : (i / us.length) * Math.PI * 2;
      const tx = clamp(u.x + Math.cos(ang) * 10, 3, this.size - 3), tz = clamp(u.z + Math.sin(ang) * 10, 3, this.size - 3);
      const o = u.order; o.type = 'move'; o.x = o.fx = tx; o.z = o.fz = tz; o.target = null; o.building = null; o.waypoints = []; o.field = null; u.target = null;
    });
  }
  orderForceFire(us: Unit[], x: number, z: number, b: Building | null = null) {
    for (const u of us) {
      this.release(u, x, z);
      const o = u.order; o.type = 'forceFire'; o.x = x; o.z = z; o.target = b; o.building = null; o.waypoints = []; o.field = null;
      if (!b) u.target = null;
    }
  }
  orderAttack(us: Unit[], t: Target) {
    for (const u of us) { this.release(u, t.x, t.z); const o = u.order; o.type = 'attack'; o.target = t; o.field = null; }
  }
  orderGarrison(us: Unit[], b: Building, swap = false) {
    const pid = us[0]?.owner ?? -1, tun = b.type === 'tunnel', occ = tun ? this.tunnelUnits(pid) : b.garrison;
    if (swap && !b.dead && b.done && occ.every((g) => g.owner === pid)) this.swapOut(occ, b.capacity, us.filter((u) => tun ? b.owner === pid && u.kind !== 'heli' && u.garrison?.type !== 'tunnel' : isInf(u.kind) && u.garrison !== b).length, (g) => this.unloadOne(pid, b.id, g.id));
    for (const u of us) {
      if (!canEnter(u, b, this) || u.garrison === b) continue;
      this.release(u, b.cx, b.cz); const o = u.order; o.type = 'garrison'; o.building = b; o.x = b.cx; o.z = b.cz;
      o.field = this.nav.field((isInf(u.kind) ? 1 : 0) as NavClass, b.cx, b.cz);
    }
  }
  setRally(pid: number, bid: number, x: number, z: number) {
    const b = this.bById.get(bid); if (b && b.owner === pid) b.rally = { x: clamp(x, 4, this.size - 4), z: clamp(z, 4, this.size - 4) };
  }
  stop(us: Unit[]) { for (const u of us) { this.release(u); u.order = newOrder(); u.target = null; } }
  toggleDeploy(us: Unit[]) { toggleDeploy(this, us); }

  queueUnit(pid: number, kind: UnitKind, bid = -1, cap = this.cfg.economy.queueMax): boolean {
    const p = this.players[pid], d = this.def(pid, kind), req = UNIT_REQUIRES[kind], cost = this.unitCost(pid, kind);
    if (!p || p.defeated || p.money < cost || (req && !this.has(pid, req)) || !this.allows(pid, 'units', kind) || (UNIT_FACTION[kind] ?? p.faction) !== p.faction || (isHero(kind) && this.heroLock(pid))) return false;
    let best: Building | null = null;
    for (const b of this.buildings) if (b.owner === pid && (bid < 0 || b.id === bid) && d.producedBy.includes(b.type) && !b.dead && b.done && b.queue.length < cap && (!best || b.queue.length < best.queue.length)) best = b;
    if (!best) return false;
    p.money -= cost; p.spent += cost; best.queue.push({ kind, t: d.buildTime, paid: cost }); return true;
  }

  // Cancel a queued unit: waiting slots refund in full, the one in production refunds half.
  dequeue(pid: number, bid: number, index: number) {
    const b = this.bById.get(bid), p = this.players[pid]; if (!b || !p || b.owner !== pid) return;
    const i = index < 0 ? b.queue.length - 1 : index, q = b.queue[i]; if (!q) return;
    const cost = q.paid ?? this.unitCost(pid, q.kind), back = i === 0 ? Math.round(cost * 0.5) : cost;
    b.queue.splice(i, 1); p.money += back; p.spent -= back;
  }

  // '' = researchable now; otherwise the reason (also 'Researching' / 'Need $n').
  researchLock(pid: number, id: string): string {
    const p = this.players[pid]; if (!p || p.defeated) return 'Unavailable';
    if (!this.allows(pid, 'upgrades', id)) return 'Not available in this mission';
    const why = upgradeLock(this.cfg, id, p.faction, p.upgrades, (t) => this.has(pid, t), undefined, !this.skirmish); if (why) return why;
    if (this.researching(pid, id)) return 'Researching';
    if (!this.researchHost(pid, id)) return 'Building busy';
    return p.money < this.cfg.upgrades[id].cost ? `Need $${this.cfg.upgrades[id].cost}` : '';
  }
  canResearch(pid: number, id: string) { return !this.researchLock(pid, id); }
  researching(pid: number, id?: string) { return this.buildings.find((b) => b.owner === pid && b.research && (id === undefined || b.research.id === id) && !b.dead) ?? null; }
  private researchHost(pid: number, id: string, bid = -1) {
    const u = this.cfg.upgrades[id], t = u && upgradeHost(u, this.players[pid].faction, !this.skirmish);
    return this.buildings.find((b) => b.owner === pid && b.type === t && (bid < 0 || b.id === bid) && b.done && !b.dead && !b.research) ?? null;
  }
  research(pid: number, id: string, bid = -1): boolean {
    if (this.researchLock(pid, id)) return false;
    const b = this.researchHost(pid, id, bid); if (!b) return false;
    const p = this.players[pid], u = this.cfg.upgrades[id];
    p.money -= u.cost; p.spent += u.cost; b.research = { id, t: u.time }; return true;
  }
  cancelResearch(pid: number, bid: number) {
    const b = this.bById.get(bid), p = this.players[pid]; if (!b?.research || !p || b.owner !== pid) return;
    const c = this.cfg.upgrades[b.research.id].cost; p.money += c; p.spent -= c; b.research = null;
  }
  private stepResearch(b: Building, dt: number) {
    const r = b.research; if (!r || b.owner < 0 || this.players[b.owner].defeated) return;
    if ((r.t -= dt * (0.5 + 0.5 * b.frac)) > 0) return;
    b.research = null; this.grantUpgrade(b.owner, r.id); this.emit({ t: 'upgrade', x: b.cx, z: b.cz, owner: b.owner, id: r.id });
  }
  grantUpgrade(pid: number, id: string) {
    const p = this.players[pid], up = this.cfg.upgrades[id]; if (!p || !up || p.upgrades.has(id)) return;
    const old = p.defs, oldB = p.eff.buildingHp;
    p.upgrades.add(id); p.eff = mergeMods(p.eff, up.mods); p.defs = effectiveUnits(this.cfg, p.eff);
    for (const u of this.units) if (u.owner === pid && u.alive) { const k = p.defs[u.kind].hp / old[u.kind].hp; u.maxHp *= k; u.hp *= k; }
    const kb = p.eff.buildingHp / oldB;
    if (kb !== 1) for (const b of this.buildings) if (b.owner === pid) { b.maxBlockHp *= kb; for (let i = 0; i < b.total; i++) b.hp[i] *= kb; b.dirty = true; }
  }

  canPower(pid: number, kind: PowerKind) {
    const p = this.players[pid], f = POWER_FACTION[kind];
    return !!p && !p.defeated && this.allows(pid, 'powers', kind) && (kind !== 'storm' || this.skirmish) && (p.cd[kind] ?? 0) <= 0 && (!f || f === p.faction) && p.money >= this.cfg.powers[kind].cost * p.eff.powerCost && this.has(pid, powerRequires(p.faction, kind, !this.skirmish));
  }

  usePower(pid: number, kind: PowerKind, x: number, z: number, x2 = x, z2 = z): boolean {
    if (!this.canPower(pid, kind)) return false;
    const p = this.players[pid], c = this.cfg.powers[kind], cost = c.cost * p.eff.powerCost;
    p.money -= cost; p.spent += cost; p.cd[kind] = c.cooldown * p.eff.powerCooldown; bump(p.tally.powers, kind);
    if (kind === 'repair' || kind === 'frenzy') {
      const R = this.cfg.powers[kind].radius, cr = this.cfg.powers.repair, cf = this.cfg.powers.frenzy;
      for (const u of this.units) if (u.alive && u.owner === pid && Math.hypot(u.x - x, u.z - z) <= R) { if (kind === 'repair') u.hp = Math.min(u.maxHp, u.hp + u.maxHp * cr.heal); else u.buffT = cf.duration; }
      if (kind === 'repair') for (const b of this.buildings) if (b.owner === pid && !b.dead && Math.hypot(b.cx - x, b.cz - z) <= R + b.radius) { const L = b.level; for (let i = 0; i < b.total; i++) if (b.alive[i]) b.hp[i] = Math.min(L, b.hp[i] + b.maxBlockHp * cr.heal); b.dirty = true; }
      this.emit({ t: kind, x, z, r: R, owner: pid }); return true;
    }
    if (kind === 'storm') { const cs = this.cfg.powers.storm; this.zones.push({ kind: 'storm', team: p.team, owner: pid, x, z, r: cs.radius, until: this.time + cs.duration }); this.visT = 99; this.emit({ t: 'storm', x, z, r: cs.radius, d: cs.duration, owner: pid }); return true; }
    if (kind === 'flare') { const cf = this.cfg.powers.flare; this.zones.push({ kind: 'flare', team: p.team, owner: pid, x, z, r: cf.radius, until: this.time + cf.duration }); this.reveals.push({ team: p.team, x, z, r: cf.radius, until: this.time + cf.duration }); this.visT = 99; this.emit({ t: 'reveal', x, z, r: cf.radius, owner: pid }); return true; }
    if (kind === 'reveal') { const cv = this.cfg.powers.reveal; this.reveals.push({ team: p.team, x, z, r: cv.radius, until: this.time + cv.duration }); this.visT = 99; this.emit({ t: 'reveal', x, z, r: cv.radius, owner: pid }); return true; }
    if (kind === 'barrage') {
      const cb = this.cfg.powers.barrage;
      this.emit({ t: 'incoming', x, z, r: cb.radius, d: cb.delay + cb.duration, owner: pid });
      for (let i = 0; i < cb.shells; i++) {
        const a = this.rng.range(0, 6.283), r = Math.sqrt(this.rng.next()) * cb.radius;
        this.schedule(cb.delay + (i / cb.shells) * cb.duration, { k: 'shell', x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, dmg: cb.dmg, splash: cb.splash, w: 'shell', pid });
      }
    } else {
      const cc = this.cfg.powers.carpet;
      let dx = x2 - x, dz = z2 - z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      this.emit({ t: 'bomber', x0: x - dx * 70, z0: z - dz * 70, x1: x + dx * (cc.length + 70), z1: z + dz * (cc.length + 70), speed: cc.speed, delay: cc.delay - 70 / cc.speed, owner: pid });
      this.emit({ t: 'incoming', x: x + dx * cc.length / 2, z: z + dz * cc.length / 2, r: cc.length / 2, d: cc.delay + cc.length / cc.speed, owner: pid });
      for (let i = 0; i < cc.bombs; i++) {
        const s = (i / (cc.bombs - 1)) * cc.length, lat = this.rng.range(-2.5, 2.5);
        this.schedule(cc.delay + s / cc.speed, { k: 'shell', x: x + dx * s - dz * lat, z: z + dz * s + dx * lat, dmg: cc.dmg, splash: cc.splash, w: 'bomb', pid });
      }
    }
    return true;
  }

  addMarker(owner: number, kind: 'attack' | 'defend', x: number, z: number) {
    const p = this.players[owner]; if (!p) return;
    this.markers = this.markers.filter((m) => !(m.owner === owner && m.kind === kind));
    this.markers.push({ id: this.markerId++, kind, team: p.team, owner, x, z, t: this.time, ttl: 75 });
    this.emit({ t: 'marker', kind, x, z, owner });
  }

  // ---- step ----
  step(dt: number) {
    this.time += dt; this.tickN++; this.nav.budget = 2;
    this.hash.clear();
    for (const u of this.units) if (u.alive && !u.garrison && !u.ride) this.hash.add(u);
    for (let i = this.pending.length - 1; i >= 0; i--) if (this.pending[i].at <= this.time) { const e = this.pending[i].ev; this.pending.splice(i, 1); this.fire(e); }
    for (const a of this.ais) a.update(dt);
    for (const u of this.units) if (u.alive && u.garrison?.type === 'tunnel' && u.garrison.dead) { const t = this.tunnels(u.owner)[0]; if (t) u.garrison = t; else this.ejectUnit(u, u.garrison, u.id % 10); }
    for (const u of this.units) if (u.alive && u.kind === 'truck' && u.order.type === 'idle' && !u.garrison) u.order.type = 'harvest';
    stepAbilities(this, dt);
    // Pseudo-random direction per tick: a fixed order lets the lower player id (whose units sit earlier) fire first in every even fight;
    // plain alternation keeps that bias for units whose cooldown is an even number of ticks.
    const U = this.units, n = U.length, rev = Math.imul(this.tickN, 0x9e3779b1) >>> 31;
    for (let k = 0; k < U.length; k++) { const u = U[rev && k < n ? n - 1 - k : k]; if (u.alive) { stepUnit(this, u, dt); placeY(this, u, dt); } }
    stepHabits(this, dt);
    this.stepVision(dt);
    stepProjectiles(this, dt);
    for (const b of this.buildings) if (!b.collapsed) { if (b.collapseT >= 0) stepCollapse(this, b, dt); else if (!b.done) { const crew = b.crew + (b.selfBuild ? 1 : 0); b.crew = 0; if (crew) { const c0 = b.construct; b.construct = Math.min(1, b.construct + dt / b.buildTime * (1 + this.cfg.build.crewBonus * (crew - 1))); growBlocks(b, b.construct - c0); b.dirty = true; } if (b.done) { onBuilt(this, b); this.emit({ t: 'built', x: b.cx, z: b.cz, owner: b.owner, k: b.type }); if (b.owner >= 0) bump(this.players[b.owner].tally.built, b.type); if (b.type === 'supplycenter' && !b.selfBuild) this.deploy(b, 'truck'); } } else { this.produce(b, dt); this.stepResearch(b, dt); const g = this.cfg.buildings[b.type].gun; if (g && b.owner >= 0) stepGun(this, b, g, dt); } }
    this.stepPoints(dt); this.economy(dt); this.gatherT += dt; if (this.gatherT >= 5) { for (const p of this.players) { p.gatherRate = p.gatherRate * 0.5 + (p.gathered / this.gatherT) * 0.5; p.gathered = 0; } this.gatherT = 0; }
    this.markers = this.markers.filter((m) => this.time - m.t < m.ttl);
    for (let i = this.units.length - 1; i >= 0; i--) if (!this.units[i].alive) { this.units[i] = this.units[this.units.length - 1]; this.units.pop(); }
    for (const u of this.wrecks) u.wreckT += dt;
    if (this.navDirty && this.time - this.navAt > 1.5) { this.navDirty = false; this.navAt = this.time; this.nav.rebuild(); }
    this.nav.budget = Infinity;
    if ((this.victT -= dt) <= 0) { this.victT = 1; this.checkVictory(); }
  }

  private produce(b: Building, dt: number) {
    const q = b.queue[0]; if (!q || b.owner < 0) return;
    if (this.players[b.owner].defeated) return;
    q.t -= dt * (0.5 + 0.5 * b.frac) * (surging(this, b.owner) ? this.cfg.fx.morale.surgeSpeed : 1);
    if (q.t > 0) return;
    const p = this.players[b.owner]; b.queue.shift(); this.deploy(b, q.kind); p.made++; bump(p.tally.made, q.kind);
    if (b.repeat && !b.queue.length && !isHero(q.kind)) this.queueUnit(b.owner, q.kind, b.id);
  }

  private deploy(b: Building, kind: UnitKind) {
    const mid = this.size / 2, S = this.size;
    let dx: number, dz: number, x: number, z: number;
    if (b.dir !== null) {
      dx = Math.cos(b.dir); dz = Math.sin(b.dir);
      const reach = Math.abs(dx) * (b.w * B / 2) + Math.abs(dz) * (b.d * B / 2) + 3.5;
      x = clamp(b.cx + dx * reach + this.rng.range(-1.5, 1.5), 4, S - 4);
      z = clamp(b.cz + dz * reach + this.rng.range(-1.5, 1.5), 4, S - 4);
    } else {
      dx = Math.sign((b.rally?.x ?? mid) - b.cx) || 1; dz = Math.sign((b.rally?.z ?? mid) - b.cz) || 1;
      x = clamp(b.cx + dx * (b.w * B / 2 + 4) + this.rng.range(-2, 2), 4, S - 4);
      z = clamp(b.cz + dz * (b.d * B / 2 + 4) + this.rng.range(-2, 2), 4, S - 4);
    }
    const u = this.spawnUnit(kind, b.owner, x, z);
    if (b.dir !== null) u.heading = b.dir;
    if (kind !== 'truck' && (kind !== 'builder' || b.rally)) this.orderMove([u], b.rally?.x ?? clamp(x + dx * 10, 4, S - 4), b.rally?.z ?? clamp(z + dz * 10, 4, S - 4), !!b.rally);
    this.emit({ t: 'spawn', x, z, owner: b.owner, k: kind }); if (isHero(kind)) this.emit({ t: 'heroReady', x, z, k: kind, owner: b.owner });
    return u;
  }

  private stepPoints(dt: number) {
    this.pointT += dt; if (this.pointT < 0.25) return;
    const step = this.pointT; this.pointT = 0;
    for (const p of this.points) {
      if (p.kind === 'supply') continue;
      const def = this.cfg.points[p.kind], present = new Map<number, number>(); let first = -1;
      this.hash.each<Unit>(p.x, p.z, def.radius, (u) => {
        if (!u.alive || u.kind === 'heli' || Math.hypot(u.x - p.x, u.z - p.z) > def.radius) return;
        present.set(u.team, (present.get(u.team) ?? 0) + 1); if (first < 0) first = u.owner;
      });
      for (const b of this.buildings) if (b.garrison.length && Math.hypot(b.cx - p.x, b.cz - p.z) < def.radius) present.set(b.gTeam, (present.get(b.gTeam) ?? 0) + 2);
      const rate = step / def.captureTime;
      if (present.size === 1) {
        const [team, n] = [...present][0], r = rate * Math.min(2, 0.6 + n * 0.25);
        if (p.owner === team) { p.prog = 0; continue; }
        if (p.capTeam !== team) { p.prog -= r; if (p.prog <= 0) { p.prog = 0; p.capTeam = team; } }
        else { p.prog += r; if (p.prog >= 1) {
          p.owner = team; p.prog = 0; p.ownerPlayer = this.units.find((u) => u.team === team && u.owner >= 0 && Math.hypot(u.x - p.x, u.z - p.z) < def.radius)?.owner ?? first;
          const pl = this.players[p.ownerPlayer], bonus = p.claimed || !pl ? 0 : def.bonus; p.claimed = true; if (pl) pl.tally.captures++;
          if (bonus) { pl.money += bonus; pl.earned += bonus; if (pl.human) this.say(pl.id, `+$${bonus} first-capture bonus`); }
          this.emit({ t: 'captured', x: p.x, z: p.z, team });
        } }
      } else if (present.size === 0 && p.prog > 0) p.prog = Math.max(0, p.prog - rate * 0.3);
    }
  }

  private economy(dt: number) {
    const er = this.cfg.economy, ps = this.players, incs = ps.map(() => er.hqIncome), rep: Building[] = [];
    for (const pt of this.points) if (pt.owner >= 0 && ps[pt.ownerPlayer]) incs[pt.ownerPlayer] += this.cfg.points[pt.kind].income;
    for (const p of ps) p.uplink = false;
    for (const b of this.buildings) {
      if (b.type === 'hq' || b.type === 'helipad' || ((b.type === 'dropzone' || b.type === 'recoverybay') && b.done)) rep.push(b);
      if (b.owner < 0 || !b.done || b.dead) continue;
      if (b.type === 'uplink') ps[b.owner].uplink = true;
      incs[b.owner] += this.buildingIncome(b);
    }
    for (const p of ps) {
      if (p.defeated) { p.income = 0; continue; }
      const inc = incs[p.id] * p.eff.income; p.income = inc + p.gatherRate; p.money += inc * dt; p.earned += inc * dt;
      for (const k of POWERS) p.cd[k] = Math.max(0, p.cd[k] - dt); p.heroCd = Math.max(0, p.heroCd - dt);
    }
    for (const u of this.units) {
      if (!u.alive || u.hp >= u.maxHp || u.garrison) continue;
      const p = ps[u.owner];
      for (const b of rep) if (b.owner === p.id && !b.dead && Math.hypot(b.cx - u.x, b.cz - u.z) < er.repairRadius) { u.hp = Math.min(u.maxHp, u.hp + u.maxHp * er.repairRate * p.eff.repairRate * dt); break; }
    }
  }

  buildingIncome(b: Building) {
    const base = b.type === 'farm' ? farmIncome(this, b) : this.cfg.buildings[b.type].income ?? 0;
    return base + (b.type === 'market' || b.type === 'farm' ? this.players[b.owner]?.eff.marketIncome ?? 0 : 0);
  }

  onBuildingLost(b: Building) { onBuildingLost(this, b); }
  recover(ids: Unit[], wreckId: number) { orderRecover(this, ids, wreckId); }
  fortRubble(pid: number, bid: number, ids: number[]) { return fortRubble(this, pid, bid, ids); }
  bolt(pid: number, us: Unit[], k: BoltKind) { applyBolt(this, pid, us, k); }
  pack(pid: number, bid: number) { return packBuilding(this, pid, bid); }
  unpack(pid: number, uid: number, x: number, z: number, rot = false, dir: number | null = null, yaw?: number) { orderUnpack(this, pid, uid, x, z, rot, dir, yaw); }
  setRepeat(pid: number, bid: number, on: boolean) { const b = this.bById.get(bid); if (b && b.owner === pid) b.repeat = on; }
  isPainted(t: Unit | Building, team: number) { return painted(this, t, team); }

  checkVictory() {
    for (const p of this.players) {
      if (p.defeated) continue;
      if (!this.buildings.some((b) => b.owner === p.id && b.type === 'hq' && !b.collapsed)) {
        p.defeated = true; this.emit({ t: 'defeat', owner: p.id });
        for (const u of this.units) if (u.owner === p.id && u.alive) this.schedule(this.rng.range(0.5, 6), { k: 'kill', u });
      }
    }
    if (this.winner !== -2 || !this.autoWin) return;
    if (this.cfg.mutators?.koth) {
      const rigs = this.points.filter((p) => p.kind === 'rig');
      if (rigs.length) {
        const counts = new Map<number, number>();
        for (const r of rigs) if (r.owner >= 0) counts.set(r.owner, (counts.get(r.owner) ?? 0) + 1);
        let lead = -1;
        for (const [t, c] of counts) if (c > rigs.length / 2) { lead = t; break; }
        if (lead >= 0) {
          if (lead !== this.kothTeam) { this.kothTeam = lead; this.kothLeft = 180; }
          else if (--this.kothLeft <= 0) { this.winner = lead; return; }
        } else { this.kothTeam = -1; this.kothLeft = 180; }
      }
    }
    const alive = new Set(this.players.filter((p) => !p.defeated).map((p) => p.team));
    if (alive.size <= 1) this.winner = alive.size ? [...alive][0] : -1;
  }
}
export { explode };
