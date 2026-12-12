import { B, BUILDABLE, BUILD_REQUIRES, DEFENSES, FACTION_ONLY, POWER_REQUIRES, isInf, UNIT_REQUIRES, cloneBalance, sellValue, type Balance, type BuildingType, type PointKind, type UnitDef, type UnitKind } from './config';
import { effectiveFor, effectiveUnits, getFaction } from './factions';
import { ensureConnected } from './connect';
import { visionMult } from './daycycle';
import { Building, CapturePoint, Unit, armorOf, newOrder, type Marker, type Player, type Projectile } from './entities';
import { Hash, NavGrid, type NavClass } from './nav';
import { Rng, clamp } from './rng';
import type { Terrain } from './terrain';
import { baseSupply, buildTerrain, getMap, populate, type MapDef } from './maps';
import { checkPlacement, type PlaceEnv } from './placement';
import { registerBuilding, stepCollapse } from './buildings';
import { explode, stepGun, stepProjectiles, type Target } from './combat';
import { canEnter, placeY, stepUnit } from './movement';

export interface GameEvent { t: string; [k: string]: any }
export interface PlayerSpec { name: string; human: boolean; team: number; faction?: string; sub?: string; slot?: number }
export interface Ticker { update(dt: number): void }

export const PLAYER_COLORS = [0x3b82f6, 0xef4444, 0x22c55e, 0xeab308, 0xa855f7, 0x22d3ee];

export class World {
  cfg: Balance; rng: Rng; time = 0; tickN = 0; seed: number; map: MapDef; size: number;
  terrain: Terrain; nav: NavGrid; hash: Hash;
  players: Player[] = []; units: Unit[] = []; buildings: Building[] = []; points: CapturePoint[] = [];
  projectiles: Projectile[] = []; markers: Marker[] = []; wrecks: Unit[] = [];
  bById = new Map<number, Building>(); pending: { at: number; fn: () => void }[] = [];
  events: GameEvent[] = []; chat: { t: number; owner: number; team: number; text: string }[] = [];
  emitFx = true; winner = -2; navDirty = false; navAt = 0; ais: Ticker[] = [];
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
        baseX: bx, baseZ: bz, defeated: false, cd: { barrage: 0, carpet: 0 }, spent: 0, kills: 0, lost: 0, gathered: 0, gatherRate: 0, slot: s.slot ?? i, faction: s.faction ?? 'aegis', sub: s.sub ?? '', eff, defs: effectiveUnits(cfg, eff) };
      this.players.push(p); this.buildBase(p);
    });
    for (const [k, x, z] of def.points) this.addPoint(k, x, z, cfg.supply.stock);
    this.players.forEach((p) => { const [x, z] = baseSupply(def, p.slot); this.addPoint('supply', x, z, cfg.supply.baseStock); });
    populate(this, def, n);
    this.nav.rebuild();
    ensureConnected(this); this.nav.rebuild();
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
      rects: this.buildings.filter((b) => !b.collapsed).map((b) => ({ x0: b.gx, z0: b.gz, x1: b.gx + b.w * B, z1: b.gz + b.d * B })),
      points: this.points.map((p) => ({ x: p.x, z: p.z, r: this.cfg.points[p.kind].radius })),
    };
  }

  has(pid: number, type: BuildingType) { return this.buildings.some((b) => b.owner === pid && b.type === type && b.done && !b.dead); }

  sellBuilding(pid: number, bid: number): boolean {
    const b = this.bById.get(bid), p = this.players[pid];
    if (!b || !p || b.owner !== pid || b.dead || b.collapseT >= 0) return false;
    for (const u of b.garrison.slice()) this.ejectUnit(u, b);
    for (const q of b.queue) p.money += this.def(pid, q.kind).cost;
    b.queue = []; p.money += sellValue(this.cfg, b.type) * (b.done ? 1 : b.construct);
    b.collapseT = 0; this.navDirty = true; return true;
  }

  placeBuilding(pid: number, type: BuildingType, x: number, z: number, builderIds: number[] = [], rot = false): Building | null {
    const p = this.players[pid], d0 = this.cfg.buildings[type], d = rot ? { ...d0, w: d0.d, d: d0.w } : d0, cost = Math.round(d.cost * (p?.eff.buildCost ?? 1));
    if (!p || p.defeated || !BUILDABLE.includes(type) || p.money < cost || (DEFENSES.includes(type) && getFaction(p.faction).defense !== type) || (FACTION_ONLY[type] ?? p.faction) !== p.faction) return null;
    if ((BUILD_REQUIRES[type] ?? []).some((req) => !this.has(pid, req))) return null;
    const r = checkPlacement(this.buildEnv(), d.w, d.d, x, z); if (!r.ok) return null;
    const crew = this.pickBuilders(pid, builderIds, r.cx, r.cz); if (!crew.length) return null;
    p.money -= cost; p.spent += cost;
    const b = this.addBuilding(type, pid, p.team, r.cx, r.cz, rot); b.construct = 0; b.buildTime = d.buildTime * p.eff.buildTime;
    this.navDirty = true; this.emit({ t: 'construct', x: b.cx, z: b.cz, owner: pid });
    this.orderBuild(crew, b);
    return b;
  }

  pickBuilders(pid: number, ids: number[], x: number, z: number): Unit[] {
    const mine = this.units.filter((u) => u.alive && u.owner === pid && u.kind === 'builder');
    const chosen = mine.filter((u) => ids.includes(u.id));
    if (chosen.length) return chosen;
    const free = mine.filter((u) => u.order.type !== 'build' || !u.order.building || u.order.building.done);
    free.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    return free.slice(0, 1);
  }

  orderBuild(us: Unit[], b: Building) {
    for (const u of us) {
      if (u.kind !== 'builder') continue;
      const o = u.order; o.type = 'build'; o.building = b; o.target = null; o.x = b.cx; o.z = b.cz; o.field = this.nav.field(0, b.cx, b.cz); u.target = null;
    }
  }

  addBuilding(type: BuildingType, owner: number, team: number, cx: number, cz: number, rot = false) {
    const d = this.cfg.buildings[type];
    const b = new Building(type, owner, team, cx, cz, rot ? d.d : d.w, rot ? d.w : d.d, d.floors, d.blockHp, d.capacity);
    this.buildings.push(b); registerBuilding(this, b); return b;
  }

  emit(e: GameEvent) { if (this.emitFx) this.events.push(e); }
  say(owner: number, text: string) { const p = this.players[owner]; this.chat.push({ t: this.time, owner, team: p ? p.team : -1, text }); if (this.chat.length > 30) this.chat.shift(); }
  spawnProj(p: Omit<Projectile, 'px' | 'py' | 'pz'>) { this.projectiles.push({ ...p, px: p.x, py: p.y, pz: p.z }); }
  schedule(delay: number, fn: () => void) { this.pending.push({ at: this.time + delay, fn }); }

  def(owner: number, kind: UnitKind): UnitDef { return this.players[owner]?.defs[kind] ?? this.cfg.units[kind]; }
  refreshDefs() { for (const p of this.players) p.defs = effectiveUnits(this.cfg, p.eff); }

  spawnUnit(kind: UnitKind, owner: number, x: number, z: number) {
    const p = this.players[owner], d = this.def(owner, kind);
    const u = new Unit(kind, owner, p.team, x, z, d.hp, armorOf(kind), Math.atan2(this.size / 2 - z, this.size / 2 - x));
    u.y = this.terrain.heightAt(x, z) + (kind === 'heli' ? 9 : 0); u.py = u.y;
    this.units.push(u); return u;
  }

  damageUnit(u: Unit, dmg: number, by: number, src: Unit | null = null) {
    if (!u.alive || dmg <= 0) return;
    u.hp -= dmg; u.lastHit = this.time;
    if (u.hp <= 0) { this.killUnit(u, by); if (src?.alive) this.addXp(src, this.def(u.owner, u.kind).cost); }
  }

  private addXp(u: Unit, v: number) {
    const V = this.cfg.vet, cost = this.def(u.owner, u.kind).cost; u.xp += v;
    while (u.rank < V.ranks.length && u.xp >= V.ranks[u.rank] * cost) {
      u.rank++; const add = u.maxHp * V.hp; u.maxHp += add; u.hp = Math.min(u.maxHp, u.hp + add + u.maxHp * V.heal);
      this.emit({ t: 'promote', x: u.x, z: u.z, owner: u.owner, rank: u.rank });
    }
  }

  killUnit(u: Unit, by: number) {
    u.alive = false; u.hp = 0;
    if (u.garrison) { u.garrison.garrison.splice(u.garrison.garrison.indexOf(u), 1); u.garrison = null; }
    this.players[u.owner].lost++; if (by >= 0 && this.players[by]) this.players[by].kills++;
    if (!isInf(u.kind)) { u.wreckT = 0; this.wrecks.push(u); if (this.wrecks.length > 40) this.wrecks.shift(); }
    this.emit({ t: 'death', x: u.x, y: u.y, z: u.z, k: u.kind, owner: u.owner });
  }

  tunnelUnits(pid: number) { return this.units.filter((u) => u.alive && u.owner === pid && u.garrison?.type === 'tunnel'); }
  private tunnels(pid: number) { return this.buildings.filter((b) => b.type === 'tunnel' && b.owner === pid && b.done && !b.dead); }
  unload(pid: number, bid: number) {
    const b = this.bById.get(bid); if (!b || b.type !== 'tunnel' || b.owner !== pid || b.dead) return;
    this.tunnelUnits(pid).forEach((u, i) => this.ejectUnit(u, b, i));
  }

  enterGarrison(u: Unit, b: Building) {
    if (!canEnter(u, b, this)) return;
    if (b.type === 'tunnel') { u.garrison = b; u.x = b.cx; u.z = b.cz; u.order = newOrder(); u.target = null; this.emit({ t: 'tunnel', x: b.cx, z: b.cz, owner: u.owner }); return; }
    u.garrison = b; b.garrison.push(u); u.x = b.cx; u.z = b.cz; u.order = newOrder(); u.target = null;
  }
  ejectUnit(u: Unit, b: Building, k = -1) {
    const i = b.garrison.indexOf(u); if (i >= 0) b.garrison.splice(i, 1);
    u.garrison = null;
    if (k >= 0) { const a = k * 2.4, r = Math.max(b.w, b.d) + 2 + Math.sqrt(k) * 1.6; u.x = clamp(b.cx + Math.cos(a) * r, 3, this.size - 3); u.z = clamp(b.cz + Math.sin(a) * r, 3, this.size - 3); if (k === 0) this.emit({ t: 'tunnel', x: b.cx, z: b.cz, owner: u.owner }); }
    else { u.x = clamp(b.cx + this.rng.range(-1, 1), 3, this.size - 3); u.z = clamp(b.gz + b.d * B + 2 + this.rng.range(0, 2), 3, this.size - 3); }
    u.y = this.terrain.heightAt(u.x, u.z); u.px = u.x; u.pz = u.z; u.py = u.y;
  }

  vcell = 4; vn = 0; visN = 0; vis: Uint8Array[] = []; expl: Uint8Array[] = []; private visT = 99;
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
    const vm = visionMult(this.cfg.cycle, this.time);
    for (const u of this.units) if (u.alive) stamp(u.team, u.x, u.z, this.def(u.owner, u.kind).vision * vm);
    for (const b of this.buildings) if (b.owner >= 0 && !b.dead) stamp(b.team, b.cx, b.cz, (!b.done ? 26 : this.cfg.buildings[b.type].vision ?? 42) * vm);
  }

  alliedTo(a: number, b: number) { return this.players[a].team === this.players[b].team; }

  // ---- orders ----
  private release(u: Unit, x = u.x, z = u.z) {
    const g = u.garrison; if (!g) return;
    if (g.type !== 'tunnel') { this.ejectUnit(u, g); return; }
    const exit = this.tunnels(u.owner).sort((a, b) => Math.hypot(a.cx - x, a.cz - z) - Math.hypot(b.cx - x, b.cz - z))[0] ?? g;
    this.ejectUnit(u, exit, (u.id % 10));
  }
  orderMove(us: Unit[], x: number, z: number, attackMove = false) {
    const n = us.length;
    us.forEach((u, i) => {
      this.release(u, x, z);
      const r = 2.6 * Math.sqrt(i), a = i * 2.4;
      const o = u.order; o.type = attackMove ? 'attackMove' : 'move'; o.x = x; o.z = z; o.target = null; o.building = null;
      o.fx = clamp(x + Math.cos(a) * r, 3, this.size - 3); o.fz = clamp(z + Math.sin(a) * r, 3, this.size - 3);
      o.field = u.kind === 'heli' ? null : this.nav.field((isInf(u.kind) ? 1 : 0) as NavClass, x, z);
      if (!attackMove) u.target = null;
    });
    void n;
  }
  orderAttack(us: Unit[], t: Target) {
    for (const u of us) { this.release(u, t.x, t.z); const o = u.order; o.type = 'attack'; o.target = t; o.field = null; }
  }
  orderGarrison(us: Unit[], b: Building) {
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

  queueUnit(pid: number, kind: UnitKind, bid = -1): boolean {
    const p = this.players[pid], d = this.def(pid, kind), req = UNIT_REQUIRES[kind];
    if (!p || p.defeated || p.money < d.cost || (req && !this.has(pid, req))) return false;
    let best: Building | null = null;
    for (const b of this.buildings) if (b.owner === pid && (bid < 0 || b.id === bid) && d.producedBy.includes(b.type) && !b.dead && b.done && b.queue.length < 5 && (!best || b.queue.length < best.queue.length)) best = b;
    if (!best) return false;
    p.money -= d.cost; p.spent += d.cost; best.queue.push({ kind, t: d.buildTime }); return true;
  }

  // Cancel a queued unit: waiting slots refund in full, the one in production refunds half.
  dequeue(pid: number, bid: number, index: number) {
    const b = this.bById.get(bid), p = this.players[pid]; if (!b || !p || b.owner !== pid) return;
    const i = index < 0 ? b.queue.length - 1 : index, q = b.queue[i]; if (!q) return;
    const cost = this.def(pid, q.kind).cost, back = i === 0 ? Math.round(cost * 0.5) : cost;
    b.queue.splice(i, 1); p.money += back; p.spent -= back;
  }

  usePower(pid: number, kind: 'barrage' | 'carpet', x: number, z: number, x2 = x, z2 = z): boolean {
    const p = this.players[pid], c = this.cfg.powers[kind], cost = c.cost * (p?.eff.powerCost ?? 1);
    if (!p || p.defeated || p.cd[kind] > 0 || p.money < cost || !this.has(pid, POWER_REQUIRES[kind])) return false;
    p.money -= cost; p.spent += cost; p.cd[kind] = c.cooldown * p.eff.powerCooldown;
    const shell = (sx: number, sz: number, dmg: number, splash: number, w: 'shell' | 'bomb') =>
      this.spawnProj({ x: sx, y: 90, z: sz, tx: sx, tz: sz, vx: 0, vz: 0, vy: -45, weapon: w, owner: pid, team: p.team, dmg, splash, life: 6 });
    if (kind === 'barrage') {
      const cb = this.cfg.powers.barrage;
      this.emit({ t: 'incoming', x, z, r: cb.radius, d: cb.delay + cb.duration, owner: pid });
      for (let i = 0; i < cb.shells; i++) {
        const a = this.rng.range(0, 6.283), r = Math.sqrt(this.rng.next()) * cb.radius;
        this.schedule(cb.delay + (i / cb.shells) * cb.duration, () => shell(x + Math.cos(a) * r, z + Math.sin(a) * r, cb.dmg, cb.splash, 'shell'));
      }
    } else {
      const cc = this.cfg.powers.carpet;
      let dx = x2 - x, dz = z2 - z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      this.emit({ t: 'bomber', x0: x - dx * 70, z0: z - dz * 70, x1: x + dx * (cc.length + 70), z1: z + dz * (cc.length + 70), speed: cc.speed, delay: cc.delay - 70 / cc.speed, owner: pid });
      this.emit({ t: 'incoming', x: x + dx * cc.length / 2, z: z + dz * cc.length / 2, r: cc.length / 2, d: cc.delay + cc.length / cc.speed, owner: pid });
      for (let i = 0; i < cc.bombs; i++) {
        const s = (i / (cc.bombs - 1)) * cc.length, lat = this.rng.range(-2.5, 2.5);
        this.schedule(cc.delay + s / cc.speed, () => shell(x + dx * s - dz * lat, z + dz * s + dx * lat, cc.dmg, cc.splash, 'bomb'));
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
    for (const u of this.units) if (u.alive && !u.garrison) this.hash.add(u);
    for (let i = this.pending.length - 1; i >= 0; i--) if (this.pending[i].at <= this.time) { const f = this.pending[i].fn; this.pending.splice(i, 1); f(); }
    for (const a of this.ais) a.update(dt);
    for (const u of this.units) if (u.alive && u.garrison?.type === 'tunnel' && u.garrison.dead) { const t = this.tunnels(u.owner)[0]; if (t) u.garrison = t; else this.ejectUnit(u, u.garrison, u.id % 10); }
    for (const u of this.units) if (u.alive && u.kind === 'truck' && u.order.type === 'idle' && !u.garrison) u.order.type = 'harvest';
    for (const u of this.units) if (u.alive) { stepUnit(this, u, dt); placeY(this, u, dt); }
    this.stepVision(dt);
    stepProjectiles(this, dt);
    for (const b of this.buildings) if (!b.collapsed) { if (b.collapseT >= 0) stepCollapse(this, b, dt); else if (!b.done) { const crew = b.crew; b.crew = 0; if (crew) { b.construct = Math.min(1, b.construct + dt / b.buildTime * (1 + this.cfg.build.crewBonus * (crew - 1))); b.dirty = true; } if (b.done) { this.emit({ t: 'built', x: b.cx, z: b.cz, owner: b.owner }); if (b.type === 'supplycenter') this.deploy(b, 'truck'); } } else { this.produce(b, dt); const g = this.cfg.buildings[b.type].gun; if (g && b.owner >= 0) stepGun(this, b, g, dt); } }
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
    q.t -= dt * (0.5 + 0.5 * b.frac);
    if (q.t > 0) return;
    b.queue.shift(); this.deploy(b, q.kind);
  }

  private deploy(b: Building, kind: UnitKind) {
    const mid = this.size / 2, S = this.size, sx = Math.sign((b.rally?.x ?? mid) - b.cx) || 1, sz = Math.sign((b.rally?.z ?? mid) - b.cz) || 1;
    const x = clamp(b.cx + sx * (b.w * B / 2 + 4) + this.rng.range(-2, 2), 4, S - 4), z = clamp(b.cz + sz * (b.d * B / 2 + 4) + this.rng.range(-2, 2), 4, S - 4);
    const u = this.spawnUnit(kind, b.owner, x, z);
    if (kind !== 'truck' && (kind !== 'builder' || b.rally)) this.orderMove([u], b.rally?.x ?? clamp(x + sx * 10, 4, S - 4), b.rally?.z ?? clamp(z + sz * 10, 4, S - 4), !!b.rally);
    this.emit({ t: 'spawn', x, z, owner: b.owner, k: kind });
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
          this.emit({ t: 'captured', x: p.x, z: p.z, team });
        } }
      } else if (present.size === 0 && p.prog > 0) p.prog = Math.max(0, p.prog - rate * 0.3);
    }
  }

  private economy(dt: number) {
    const er = this.cfg.economy;
    for (const p of this.players) {
      if (p.defeated) { p.income = 0; continue; }
      let inc = er.hqIncome;
      for (const pt of this.points) if (pt.owner >= 0 && pt.ownerPlayer === p.id) inc += this.cfg.points[pt.kind].income;
      for (const b of this.buildings) if (b.owner === p.id && b.done && !b.dead) inc += this.cfg.buildings[b.type].income ?? 0;
      inc *= p.eff.income; p.income = inc + p.gatherRate; p.money += inc * dt;
      p.cd.barrage = Math.max(0, p.cd.barrage - dt); p.cd.carpet = Math.max(0, p.cd.carpet - dt);
    }
    for (const u of this.units) {
      if (!u.alive || u.hp >= u.maxHp || u.garrison) continue;
      const p = this.players[u.owner];
      for (const b of this.buildings) if (b.owner === p.id && (b.type === 'hq' || b.type === 'helipad') && !b.dead && Math.hypot(b.cx - u.x, b.cz - u.z) < er.repairRadius) { u.hp = Math.min(u.maxHp, u.hp + u.maxHp * er.repairRate * dt); break; }
    }
  }

  checkVictory() {
    for (const p of this.players) {
      if (p.defeated) continue;
      if (!this.buildings.some((b) => b.owner === p.id && b.type === 'hq' && !b.collapsed)) {
        p.defeated = true; this.emit({ t: 'defeat', owner: p.id });
        for (const u of this.units) if (u.owner === p.id && u.alive) this.schedule(this.rng.range(0.5, 6), () => { if (u.alive) this.killUnit(u, -1); });
      }
    }
    if (this.winner !== -2) return;
    const alive = new Set(this.players.filter((p) => !p.defeated).map((p) => p.team));
    if (alive.size <= 1) this.winner = alive.size ? [...alive][0] : -1;
  }
}
export { explode };
