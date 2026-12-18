import { POWERS, cloneBalance, listed, type Balance, type BuildingType, type NodeId, type PowerKind, type UnitDef, type UnitKind } from './config';
import { effectiveFor, effectiveUnits } from './factions';
import { applyBolt, loadTandem, fortRubble, onBuildingLost, orderRecover, orderUnpack, packBuilding, painted, type BoltKind, type Zone } from './habits';
import { toggleDeploy } from './abilities';
import { ensureConnected } from './connect';
import type { Target } from './combat';
import { emptyTally, habitDefaults, type Building, type CapturePoint, type Marker, type Player, type Projectile, type Unit } from './entities';
import { Hash, NavGrid } from './nav';
import { Rng } from './rng';
import type { Terrain } from './terrain';
import { deckHeight, type Bridge } from './bridges';
import { baseSupply, buildTerrain, getMap, populate, type MapDef } from './maps';
import { addBuilding, advanceBuild, buildEnv, canConstruct, hasBuilding, orderBuild, pickBuilders, placeBuilding } from './world/construction';
import { buildingIncome, sellBuilding } from './world/economy';
import { ejectUnit, tunnelUnits, dismount } from './world/garrison';
import { addMarker, orderAttack, orderForceFire, orderGuard, orderHarvest, orderHold, orderMove, orderScatter, setRally, stop } from './world/orders';
import { canBuildHero, dequeue, heroLock, heroQueued, queueUnit, setRepeat } from './world/production';
import { addXp, damageUnit, inCraterCover, killUnit } from './world/damage';
import { cancelResearch, canResearch, grantUpgrade, research, researching, researchLock } from './world/research';
import { canPower, unleashPower, usePower } from './world/powers';
import { pick, pickLock } from './world/general';
import { addPoint, buildBase, spawnScrapyard } from './world/setup';
import { tick } from './world/tick';
import { checkVictory } from './world/victory';
import { canBoard, board, enterGarrison, orderBoard, orderGarrison, orderUnload, unload, unloadApc, unloadOne } from './world/transport';
import { alliedTo, heroOf, refreshDefs, spawnUnit, unitCost, unitDef } from './world/units';
import { visible, stepVision } from './world/vision';

export { READY, type BlockReason } from './world/locks';

export interface GameEvent { t: string; [k: string]: any }
export interface PlayerSpec { name: string; human: boolean; team: number; faction?: string; sub?: string; slot?: number; bare?: boolean }
export interface Lift { v: Unit; x: number; z: number; hx: number; hz: number; phase: 0 | 1 | 2 }
export interface Sortie { v: Unit; kind: 'carpet' | 'strafe'; x: number; z: number; dx: number; dz: number; n: number; ox: number; oz: number; phase: 0 | 1 | 2 }
export interface Ticker { update(dt: number): void }
// Scheduled work is plain data (no closures) so pending strikes survive a save game.
export type Scheduled = { k: 'shell'; x: number; z: number; dmg: number; splash: number; w: 'shell' | 'bomb'; pid: number } | { k: 'kill'; u: Unit | null } | { k: 'drop'; kind: UnitKind; pid: number; x: number; z: number; rank?: number };

export const PLAYER_COLORS = [0x3b82f6, 0xef4444, 0x22c55e, 0xeab308, 0xa855f7, 0x22d3ee, 0xf97316, 0xec4899];

export class World {
  cfg: Balance; rng: Rng; time = 0; dt = 1 / 30; tickN = 0; map: MapDef; size: number;
  terrain: Terrain; nav: NavGrid; hash: Hash;
  players: Player[] = []; units: Unit[] = []; buildings: Building[] = []; points: CapturePoint[] = [];
  projectiles: Projectile[] = []; markers: Marker[] = []; wrecks: Unit[] = [];
  bById = new Map<number, Building>(); pending: { at: number; ev: Scheduled }[] = [];
  events: GameEvent[] = []; chat: { t: number; owner: number; team: number; text: string }[] = [];
  id = Math.random().toString(36).slice(2);
  emitFx = true; winner = -2; navDirty = false; navAt = 0; ais: Ticker[] = []; abilT = 0; reveals: { team: number; x: number; z: number; r: number; until: number; detect?: boolean }[] = [];
  allowed: { pid: number; units?: string[]; buildings?: string[]; upgrades?: string[]; powers?: string[] } | null = null; autoWin = true;
  allows(pid: number, k: 'units' | 'buildings' | 'upgrades' | 'powers', id: string) { const a = this.allowed, l = a?.pid === pid ? a[k] : undefined; return !l || listed(l, id); }
  get skirmish() { return !this.allowed; }
  campaign: { id: string; camp: Record<string, number>; s: object } | null = null; bridges: Bridge[] = []; buildingDefeat = true; lifts: Lift[] = []; sorties: Sortie[] = [];
  zones: Zone[] = []; habitT = 0; kothTeam = -1; kothLeft = 180;
  gatherT = 0; pointT = 0; victT = 0; markerId = 1;
  vcell = 4; vn = 0; visN = 0; visionK = 1; vis: Uint8Array[] = []; expl: Uint8Array[] = []; visT = 99;

  constructor(specs: PlayerSpec[], diceSeed = 1, cfg: Balance = cloneBalance(), mapId = 'valley') {
    this.cfg = cfg; this.rng = new Rng(diceSeed * 7919 + 13);
    const def = this.map = getMap(mapId); this.size = def.size;
    const n = Math.min(specs.length, def.maxPlayers);
    this.terrain = buildTerrain(def, cfg.terrain.waterLevel);
    this.nav = new NavGrid(this.terrain, [0.55, 0.9]); this.hash = new Hash(def.size);
    specs.slice(0, n).forEach((s, i) => {
      const [bx, bz] = def.slots[s.slot ?? i], eff = effectiveFor(s.faction ?? 'aegis', s.sub ?? '');
      const p: Player = { id: i, team: s.team, name: s.name, human: s.human, color: PLAYER_COLORS[(s.slot ?? i) % PLAYER_COLORS.length], money: cfg.economy.startMoney * eff.startMoney, income: 0,
        baseX: bx, baseZ: bz, defeated: false, cd: Object.fromEntries(POWERS.map((k) => [k, 0])) as Record<PowerKind, number>, upgrades: new Set(), heroCd: 0, heroLost: 0, spent: 0, made: 0, earned: 0, kills: 0, lost: 0, tally: emptyTally(), gathered: 0, gatherRate: 0, slot: s.slot ?? i, faction: s.faction ?? 'aegis', sub: s.sub ?? '', eff, bare: !!s.bare, defs: effectiveUnits(cfg, eff), ...habitDefaults(cfg.fx.requisition.period) };
      this.players.push(p); if (!s.bare) buildBase(this, p);
    });
    for (const [k, x, z] of def.points) addPoint(this, k, x, z, cfg.supply.stock);
    if (!specs.every((s) => s.bare)) def.slots.forEach((_, s) => { const [x, z] = baseSupply(def, s); addPoint(this, 'supply', x, z, cfg.supply.baseStock); });
    this.bridges = (def.bridges ?? []).map((b) => ({ ...b, deck: deckHeight(this.terrain, b), down: false }));
    populate(this, def);
    if (this.cfg.mutators?.nightRaid) {
      this.cfg.cycle = { enabled: true, dayLength: 1e9, start: 0.75, nightVision: 0.5 };
      this.cfg.powers.flare.cooldown = 16;
    }
    if (this.cfg.mutators?.scrapyard) spawnScrapyard(this);
    this.nav.rebuild();
    ensureConnected(this); this.nav.rebuild(); stepVision(this, 0);
  }

  buildEnv() { return buildEnv(this); }
  has(pid: number, type: BuildingType) { return hasBuilding(this, pid, type); }
  sellBuilding(pid: number, bid: number): boolean { return sellBuilding(this, pid, bid); }
  placeBuilding(pid: number, type: BuildingType, x: number, z: number, builderIds: number[] = [], rot = false, queue = false, dir?: number, yaw?: number): Building | null { return placeBuilding(this, pid, type, x, z, builderIds, rot, queue, dir, yaw); }
  canConstruct(pid: number, type: BuildingType) { return canConstruct(this, pid, type); }
  pickBuilders(pid: number, ids: number[], x: number, z: number): Unit[] { return pickBuilders(this, pid, ids, x, z); }
  orderBuild(us: Unit[], b: Building, queue = false) { orderBuild(this, us, b, queue); }
  advanceBuild(u: Unit) { advanceBuild(this, u); }
  addBuilding(type: BuildingType, owner: number, team: number, cx: number, cz: number, rot = false, yaw = 0) { return addBuilding(this, type, owner, team, cx, cz, rot, yaw); }

  emit(e: GameEvent) { if (this.emitFx) this.events.push(e); }
  say(owner: number, text: string) { const p = this.players[owner]; this.chat.push({ t: this.time, owner, team: p ? p.team : -1, text }); if (this.chat.length > 30) this.chat.shift(); }
  spawnProj(p: Omit<Projectile, 'px' | 'py' | 'pz'>) { const q = { ...p, px: p.x, py: p.y, pz: p.z }; this.projectiles.push(q); return q; }
  schedule(delay: number, ev: Scheduled) { this.pending.push({ at: this.time + delay, ev }); }

  def(owner: number, kind: UnitKind): UnitDef { return unitDef(this, owner, kind); }
  refreshDefs() { refreshDefs(this); }
  spawnUnit(kind: UnitKind, owner: number, x: number, z: number) { return spawnUnit(this, kind, owner, x, z); }
  inCraterCover(u: Unit) { return inCraterCover(this, u); }
  damageUnit(u: Unit, dmg: number, by: number, src: Unit | null = null) { damageUnit(this, u, dmg, by, src); }
  addXp(u: Unit, v: number) { addXp(this, u, v); }
  killUnit(u: Unit, by: number) { killUnit(this, u, by); }
  heroOf(pid: number) { return heroOf(this, pid); }
  heroQueued(pid: number) { return heroQueued(this, pid); }
  heroLock(pid: number) { return heroLock(this, pid); }
  canBuildHero(pid: number) { return canBuildHero(this, pid); }
  unitCost(pid: number, kind: UnitKind) { return unitCost(this, pid, kind); }

  tunnelUnits(pid: number) { return tunnelUnits(this, pid); }
  unload(pid: number, bid: number) { unload(this, pid, bid); }
  unloadOne(pid: number, bid: number, uid: number) { unloadOne(this, pid, bid, uid); }
  canBoard(u: Unit, v: Unit) { return canBoard(this, u, v); }
  orderBoard(us: Unit[], v: Unit, swap = false) { orderBoard(this, us, v, swap); }
  board(u: Unit, v: Unit) { board(this, u, v); }
  dismount(u: Unit, k = 0) { dismount(this, u, k); }
  unloadApc(vs: Unit[]) { unloadApc(this, vs); }
  orderUnload(vs: Unit[]) { orderUnload(this, vs); }
  enterGarrison(u: Unit, b: Building) { enterGarrison(this, u, b); }
  ejectUnit(u: Unit, b: Building, k = -1) { ejectUnit(this, u, b, k); }
  orderGarrison(us: Unit[], b: Building, swap = false) { orderGarrison(this, us, b, swap); }

  visible(team: number, x: number, z: number) { return visible(this, team, x, z); }
  stepVision(dt: number) { stepVision(this, dt); }
  alliedTo(a: number, b: number) { return alliedTo(this, a, b); }

  orderMove(us: Unit[], x: number, z: number, attackMove = false, queue = false) { orderMove(this, us, x, z, attackMove, queue); }
  orderHold(us: Unit[]) { orderHold(us); }
  orderHarvest(us: Unit[], depot: CapturePoint | null = null) { orderHarvest(this, us, depot); }
  orderGuard(us: Unit[], x: number, z: number, target: Unit | Building | null = null) { orderGuard(this, us, x, z, target); }
  orderScatter(us: Unit[]) { orderScatter(this, us); }
  orderForceFire(us: Unit[], x: number, z: number, t: Target | null = null) { orderForceFire(this, us, x, z, t); }
  orderAttack(us: Unit[], t: Target) { orderAttack(this, us, t); }
  setRally(pid: number, bid: number, x: number, z: number) { setRally(this, pid, bid, x, z); }
  stop(us: Unit[]) { stop(this, us); }
  toggleDeploy(us: Unit[]) { toggleDeploy(this, us); }
  addMarker(owner: number, kind: 'attack' | 'defend', x: number, z: number) { addMarker(this, owner, kind, x, z); }

  queueUnit(pid: number, kind: UnitKind, bid = -1, cap = this.cfg.economy.queueMax): boolean { return queueUnit(this, pid, kind, bid, cap); }
  dequeue(pid: number, bid: number, index: number) { dequeue(this, pid, bid, index); }
  setRepeat(pid: number, bid: number, on: boolean) { setRepeat(this, pid, bid, on); }

  researchLock(pid: number, id: string) { return researchLock(this, pid, id); }
  canResearch(pid: number, id: string) { return canResearch(this, pid, id); }
  researching(pid: number, id?: string) { return researching(this, pid, id); }
  research(pid: number, id: string, bid = -1): boolean { return research(this, pid, id, bid); }
  cancelResearch(pid: number, bid: number) { cancelResearch(this, pid, bid); }
  grantUpgrade(pid: number, id: string) { grantUpgrade(this, pid, id); }

  canPower(pid: number, kind: PowerKind) { return canPower(this, pid, kind); }
  usePower(pid: number, kind: PowerKind, x: number, z: number, x2 = x, z2 = z): boolean { return usePower(this, pid, kind, x, z, x2, z2); }
  unleashPower(pid: number, kind: PowerKind, x: number, z: number, x2 = x, z2 = z) { unleashPower(this, pid, kind, x, z, x2, z2); }
  pickLock(pid: number, id: NodeId) { return pickLock(this, pid, id); }
  pick(pid: number, id: NodeId) { return pick(this, pid, id); }

  onBuildingLost(b: Building) { onBuildingLost(this, b); }
  recover(ids: Unit[], wreckId: number) { orderRecover(this, ids, wreckId); }
  fortRubble(pid: number, bid: number, ids: number[]) { return fortRubble(this, pid, bid, ids); }
  bolt(pid: number, us: Unit[], k: BoltKind) { applyBolt(this, pid, us, k); }
  loadTandem(pid: number, us: Unit[]) { loadTandem(this, pid, us); }
  pack(pid: number, bid: number) { return packBuilding(this, pid, bid); }
  unpack(pid: number, uid: number, x: number, z: number, rot = false, dir: number | null = null, yaw?: number) { orderUnpack(this, pid, uid, x, z, rot, dir, yaw); }
  isPainted(t: Unit | Building, team: number) { return painted(this, t, team); }
  buildingIncome(b: Building) { return buildingIncome(this, b); }

  step(dt: number) { tick(this, dt); }
  checkVictory() { checkVictory(this); }
}
