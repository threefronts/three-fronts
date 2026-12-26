import { B, floorH, isAir, isInf, type Armor, type BuildingType, type PointKind, type PowerKind, type UnitKind, type Weapon } from './config';
import type { Field } from './nav';
import type { Effective } from './factions';
import type { UnitDef } from './config';

export interface Order {
  type: 'idle' | 'move' | 'attackMove' | 'attack' | 'garrison' | 'build' | 'harvest' | 'board' | 'unload' | 'recover' | 'hold' | 'guard' | 'forceFire';
  x: number; z: number; fx: number; fz: number;
  target: Unit | Building | null; building: Building | null; field: Field | null; fieldVer: number; cap: number; lock?: boolean;
}
export const newOrder = (): Order => ({ type: 'idle', x: 0, z: 0, fx: 0, fz: 0, target: null, building: null, field: null, fieldVer: 0, cap: Infinity });

// an order waiting for the ones before it
export type Step =
  | { k: 'move' | 'attackMove'; x: number; z: number; cap: number }
  | { k: 'attack'; t: Unit | Building; lock?: boolean } | { k: 'build'; b: Building } | { k: 'garrison'; b: Building } | { k: 'board'; t: Unit } | { k: 'recover'; t: Unit }
  | { k: 'harvest'; p: CapturePoint | null } | { k: 'deploy' };

let uid = 1;
export const nextUid = (set?: number) => (set === undefined ? uid : (uid = set));
export class Unit {
  id = uid++; alive = true; hp: number; maxHp: number; armor: Armor;
  y = 0; px: number; pz: number; py = 0; ph: number; pt: number;
  heading: number; turret: number; cd = 0; scan = 0; wreckT = 0; stuck = 0; flash = 0; lastHit = -99;
  order = newOrder(); plan: Step[] = []; target: Unit | Building | null = null; garrison: Building | null = null; cargo = 0; phase = 0; depot: CapturePoint | null = null; xp = 0; rank = 0;
  deployT = -1; horde = false; buffT = 0; firedT = -99; inv = false; ride: Unit | null = null; riders: Unit[] = [];
  paintT = -99; paintTeam = -1; stillT = 0; bolts = 0; recover = 0; scrap = 0; cloak = false; locked = false; lockT = 0; lockId = -1; tandem = false;
  v = 0; shots = 0; heat = 0; callT = -99; pinT = -99;
  constructor(public kind: UnitKind, public owner: number, public team: number, public x: number, public z: number, hp: number, armor: Armor, heading = 0) {
    this.hp = this.maxHp = hp; this.armor = armor; this.heading = this.turret = this.ph = this.pt = heading;
    this.px = x; this.pz = z; this.scan = (this.id * 0.6180339887) % 1;
  }
}

export class Building {
  id = uid++;
  gx: number; gz: number; baseY: number;
  hp: Float32Array; alive: Uint8Array; maxBlockHp: number; aliveCount: number; total: number;
  garrison: Unit[] = []; queue: { kind: UnitKind; t: number; paid?: number }[] = []; research: { id: string; t: number } | null = null;
  paintT = -99; paintTeam = -1; doneT = -1; selfBuild = false; repeat = false; charges = 0; scrap = 0; forted = false; salvT = 0;
  collapseT = -1; collapsed = false; dirty = true; lastHit = -99; lastBy = -1; construct = 1; buildTime = 0; crew = 0; cd = 0; aim = 0; dir: number | null = null; yaw = 0; rally: { x: number; z: number } | null = null;
  constructor(public type: BuildingType, public owner: number, public team: number, public cx: number, public cz: number,
    public w: number, public d: number, public floors: number, blockHp: number, public capacity: number, yaw = 0) {
    this.yaw = yaw;
    if (Math.abs(yaw) < 1e-4) {
      this.gx = Math.round((cx - w * B / 2) / B) * B; this.gz = Math.round((cz - d * B / 2) / B) * B;
      this.cx = this.gx + w * B / 2; this.cz = this.gz + d * B / 2;
    } else {
      this.gx = cx - w * B / 2; this.gz = cz - d * B / 2;
    }
    this.total = w * d * floors; this.aliveCount = this.total;
    this.maxBlockHp = blockHp; this.hp = new Float32Array(this.total).fill(blockHp); this.alive = new Uint8Array(this.total).fill(1);
    this.baseY = 0;
  }
  get x() { return this.cx; }
  get z() { return this.cz; }
  idx(i: number, j: number, k: number) { return (j * this.w + i) * this.floors + k; }
  blockPos(i: number, j: number, k: number): [number, number, number] {
    if (Math.abs(this.yaw) < 1e-4) return [this.gx + (i + 0.5) * B, this.baseY + (k + 0.5) * this.fh, this.gz + (j + 0.5) * B];
    const lx = (i + 0.5 - this.w / 2) * B, lz = (j + 0.5 - this.d / 2) * B, cs = Math.cos(this.yaw), sn = Math.sin(this.yaw);
    return [this.cx + lx * cs - lz * sn, this.baseY + (k + 0.5) * this.fh, this.cz + lx * sn + lz * cs];
  }
  get frac() { return this.aliveCount / this.total; }
  get health() { let s = 0; for (let i = 0; i < this.total; i++) s += this.hp[i]; return Math.max(0, s / (this.total * this.maxBlockHp)); }
  get level() { return this.maxBlockHp * Math.min(1, this.construct + 0.001); }
  get fh() { return floorH(this.type); }
  get topY() { return this.baseY + this.floors * this.fh; }
  get radius() { return Math.hypot(this.w, this.d) * B / 2; }
  get gTeam() { return this.garrison.length ? this.garrison[0].team : -1; }
  get dead() { return this.collapsed || this.collapseT >= 0; }
  get done() { return this.construct >= 1; }
}

export class CapturePoint {
  id = uid++; owner = -1; ownerPlayer = -1; capTeam = -1; prog = 0; baseY = 0; stock = 0; maxStock = 0; claimed = false;
  constructor(public kind: PointKind, public x: number, public z: number) {}
}

export interface Marker { id: number; kind: 'attack' | 'defend'; team: number; owner: number; x: number; z: number; t: number; ttl: number }

export interface Projectile {
  x: number; y: number; z: number; vx: number; vy: number; vz: number; weapon: Weapon; tx: number; tz: number; ty: number;
  owner: number; team: number; dmg: number; splash: number; life: number; px: number; py: number; pz: number; src?: Unit | null; power?: boolean;
  heavy?: boolean;
  guided?: { t: Unit; x0: number; y0: number; z0: number; T: number; apex: number };
}

export interface Tally { made: Record<string, number>; killed: Record<string, number>; lost: Record<string, number>; built: Record<string, number>; powers: Record<string, number>; captures: number; bldLost: number }
export const emptyTally = (): Tally => ({ made: {}, killed: {}, lost: {}, built: {}, powers: {}, captures: 0, bldLost: 0 });
export const bump = (r: Record<string, number>, k: string) => { r[k] = (r[k] ?? 0) + 1; };

export interface Player {
  id: number; team: number; name: string; human: boolean; color: number; money: number; income: number;
  baseX: number; baseZ: number; defeated: boolean; cd: Record<PowerKind, number>; upgrades: Set<string>; heroCd: number; heroLost: number;
  spent: number; made: number; earned: number; kills: number; lost: number; kv?: Record<number, number>; tally: Tally; gathered: number; gatherRate: number; slot: number; faction: string; sub: string; eff: Effective; defs: Record<UnitKind, UnitDef>;
  bare?: boolean; reqT: number; reqLost: number; morale: number; surgeT: number; scrap: number; uplink: boolean; cp: number; gen: number; picks: string[];
}
export const habitDefaults = (period: number) => ({ reqT: period, reqLost: 0, morale: 0, surgeT: 0, scrap: 0, uplink: false, cp: 0, gen: 1, picks: [] as string[] });
export const armorOf = (k: UnitKind): Armor => (isInf(k) ? 'inf' : isAir(k) ? 'air' : 'veh');
