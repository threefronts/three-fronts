import { B, floorH } from '../sim/config';
import { Terrain } from '../sim/terrain';
import { CELL } from '../sim/nav';
import type { Marker } from '../sim/entities';
import { BTYPES, BI_STRIDE, KINDS, PT_STRIDE, P_STRIDE, U_FLAGS_SLOT, U_LOCK_SLOT, U_STRIDE, UF, W_STRIDE, WEAPONS, type AiInfo, type Cmd, type InitReply, type PlayerSetup, type PlayerInfo, type Reply, type Snap, type StaticBuilding } from '../host/protocol';
import type { GameEvent } from '../sim/world';
import type { Report } from '../host/report';
import type { Balance, UnitKind } from '../sim/config';
import type { PlaceEnv } from '../sim/placement';

export interface ViewUnit { id: number; kind: UnitKind; owner: number; team: number; x: number; z: number; y: number; heading: number; turret: number; hp: number; maxHp: number; garrison: number; flash: number; target: number; seen: number; rank: number; idle: boolean; deploy: number; horde: boolean; frenzy: boolean; stealth: boolean; heal: boolean; painted: boolean; dug: boolean; cover: boolean; flags: number; lock: number }
export interface ViewWreck { id: number; kind: UnitKind; owner: number; x: number; z: number; y: number; heading: number; t: number; rec: number; scrap: number }
export interface ViewBuilding {
  id: number; type: string; owner: number; team: number; gx: number; gz: number; cx: number; cz: number; w: number; d: number; floors: number; baseY: number; capacity: number; yaw: number;
  alive: Uint8Array; dmg: Uint8Array; construct: number; frac: number; garrison: number; state: number; gTeam: number; lastHit: number; dirty: boolean; queue: { kind: UnitKind; t: number }[]; aim: number; rally: { x: number; z: number } | null; hp?: number; research?: { r: string; t: number } | null;
  income: number; repeat: boolean; charged: boolean; painted: boolean; spent: boolean; scrap: boolean;
}
export interface ViewPoint { id: number; kind: string; x: number; z: number; baseY: number; owner: number; ownerPlayer: number; capTeam: number; prog: number; stock: number; maxStock: number }
interface Frame { at: number; map: Map<number, number>; units: Float32Array }

const lerpAng = (a: number, b: number, t: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

export class SimClient {
  worker = new Worker(new URL('../host/worker.ts', import.meta.url), { type: 'module' });
  terrain = new Terrain(64); terrainTex!: Float32Array; terrainVersion = 0; size = 256; nc = 128; biome = 'temperate'; mapName = ''; matchId = '';
  units: ViewUnit[] = []; unitById = new Map<number, ViewUnit>(); wrecks: ViewWreck[] = [];
  setup: PlayerSetup[] = [];
  fog: Uint8Array = new Uint8Array(0); fogN = 0; fogVersion = 0;
  buildings: ViewBuilding[] = []; bById = new Map<number, ViewBuilding>(); points: ViewPoint[] = [];
  players: PlayerInfo[] = []; markers: Marker[] = []; chat: Snap['chat'] = []; ai: AiInfo[] = [];
  projs: Float32Array = new Float32Array(0); projAt = 0; events: GameEvent[] = [];
  bTop = new Float32Array(0); bId = new Int32Array(0);
  zones: Snap['zones'] = []; koth: Snap['koth']; mission: Snap['mission']; bridges: InitReply['bridges'] = [];
  time = 0; winner = -2; stepMs = 0; stepsPerSec = 0; speed = 1; paused = false; snapRate = 0;
  counts = { hash: 0, proj: 0, pending: 0 };
  private frames: Frame[] = []; private lastSnapAt = 0; private rateN = 0; private rateT = 0;
  ready: Promise<void>; private resolve!: () => void; private reject!: (e: Error) => void; private saves: [(d: Uint8Array) => void, (e: Error) => void][] = []; private reports: ((r: Report) => void)[] = []; private replays: ((d: Uint8Array) => void)[] = [];
  onSnap: (() => void) | null = null;

  constructor() {
    this.ready = new Promise((r, j) => { this.resolve = r; this.reject = j; });
    this.worker.onmessage = (e: MessageEvent<Reply>) => { const d = e.data; if (d.m === 'init') this.onInit(d); else if (d.m === 'snap') this.onSnapshot(d); else if (d.m === 'saved') this.saves.shift()?.[0](d.data); else if (d.m === 'report') this.reports.shift()?.(d); else if (d.m === 'replay') this.replays.shift()?.(d.data); else { console.warn(d.text); const err = new Error(d.text); this.reject(err); this.saves.shift()?.[1](err); } };
  }
  send(c: Cmd) { this.worker.postMessage(c); }
  save(): Promise<Uint8Array> { this.send({ c: 'save' }); return new Promise((r, j) => this.saves.push([r, j])); }
  report(): Promise<Report> { this.send({ c: 'report' }); return new Promise((r) => this.reports.push(r)); }
  replay(): Promise<Uint8Array> { this.send({ c: 'replay' }); return new Promise((r) => this.replays.push(r)); }
  playing = false;
  play(data: Uint8Array) { this.playing = true; this.worker.postMessage({ c: 'play', data } satisfies Cmd, [data.buffer]); }
  load(data: Uint8Array) { this.worker.postMessage({ c: 'load', data } satisfies Cmd, [data.buffer]); }

  terrainDirty = [0, 0, 1e9, 1e9];
  private unpackTerrain(rgba: Float32Array, r?: number[]) {
    const t = this.terrain, N = t.n, [x0, z0, W, H] = r ?? [0, 0, N, N], tex = r ? this.terrainTex : (this.terrainTex = rgba);
    for (let j = 0, o = 0; j < H; j++) for (let k = (z0 + j) * N + x0, e = k + W; k < e; k++, o += 4) {
      t.h[k] = rgba[o]; t.scorch[k] = rgba[o + 1]; t.rubble[k] = rgba[o + 2]; t.paved[k] = rgba[o + 3];
      if (r) { const q = k * 4; tex[q] = rgba[o]; tex[q + 1] = rgba[o + 1]; tex[q + 2] = rgba[o + 2]; tex[q + 3] = rgba[o + 3]; }
    }
    const d = this.terrainDirty; d[0] = Math.min(d[0], x0); d[1] = Math.min(d[1], z0); d[2] = Math.max(d[2], x0 + W - 1); d[3] = Math.max(d[3], z0 + H - 1);
    this.terrainVersion++; t.version++;
  }

  private onInit(r: InitReply) {
    this.setup = r.setup; this.bridges = r.bridges; this.size = r.size; this.nc = r.size / CELL; this.biome = r.biome; this.mapName = r.mapName; this.matchId = r.match;
    this.terrain = new Terrain(r.size); this.bTop = new Float32Array(this.nc * this.nc).fill(-1e9); this.bId = new Int32Array(this.nc * this.nc).fill(-1);
    this.unpackTerrain(r.terrain);
    this.buildings = []; this.bById = new Map();
    for (const b of r.buildings) this.addBuilding(b, false);
    this.points = r.points.map((p) => ({ ...p, owner: -1, ownerPlayer: -1, capTeam: -1, prog: 0, stock: 0, maxStock: 0 }));
    this.fog = new Uint8Array(0); this.fogN = 0; this.fogVersion = 0;
    this.players = r.players;
    this.resolve();
  }

  placeEnv(cfg: Balance): PlaceEnv {
    return {
      terrain: this.terrain, gap: cfg.build.gap,
      rects: this.buildings.filter((b) => b.state < 2).map((b) => ({
        x0: b.gx, z0: b.gz, x1: b.gx + b.w * B, z1: b.gz + b.d * B,
        cx: b.cx, cz: b.cz, hw: b.w * B / 2, hd: b.d * B / 2, yaw: b.yaw,
      })),
      points: this.points.map((p) => ({ x: p.x, z: p.z, r: cfg.points[p.kind as 'rig'].radius })),
    };
  }

  private addBuilding(b: StaticBuilding, grid = true) {
    const v: ViewBuilding = { ...b, yaw: b.yaw ?? 0, alive: new Uint8Array(b.w * b.d * b.floors).fill(1), dmg: new Uint8Array(b.w * b.d * b.floors), construct: 1, frac: 1, garrison: 0, state: 0, gTeam: -1, lastHit: -99, dirty: true, queue: [], aim: 0, rally: null, hp: 1, research: null, income: 0, repeat: false, charged: false, painted: false, spent: false, scrap: false };
    this.buildings.push(v); this.bById.set(v.id, v); this.refreshGrid(v);
  }

  private refreshGrid(b: ViewBuilding) {
    const setCell = (c: number, i: number, j: number) => {
      let top = -1e9;
      for (let k = b.floors - 1; k >= 0; k--) if (b.alive[(j * b.w + i) * b.floors + k]) { top = b.baseY + (k + 1) * floorH(b.type); break; }
      this.bTop[c] = top; this.bId[c] = top > -1e8 || b.state < 2 ? b.id : -1;
    };
    if (Math.abs(b.yaw) < 1e-4) {
      for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) setCell((b.gz / CELL + j) * this.nc + b.gx / CELL + i, i, j);
      return;
    }
    const cs = Math.cos(b.yaw), sn = Math.sin(b.yaw), hw = b.w * B / 2, hd = b.d * B / 2;
    const ex = Math.abs(cs) * hw + Math.abs(sn) * hd, ez = Math.abs(sn) * hw + Math.abs(cs) * hd;
    const i0 = Math.max(0, Math.floor((b.cx - ex) / CELL)), i1 = Math.min(this.nc - 1, Math.floor((b.cx + ex) / CELL));
    const j0 = Math.max(0, Math.floor((b.cz - ez) / CELL)), j1 = Math.min(this.nc - 1, Math.floor((b.cz + ez) / CELL));
    for (let cj = j0; cj <= j1; cj++) for (let ci = i0; ci <= i1; ci++) {
      const dx = (ci + 0.5) * CELL - b.cx, dz = (cj + 0.5) * CELL - b.cz;
      const lx = dx * cs + dz * sn, lz = -dx * sn + dz * cs;
      if (Math.abs(lx) > hw || Math.abs(lz) > hd) continue;
      setCell(cj * this.nc + ci, Math.min(b.w - 1, Math.max(0, Math.floor((lx + hw) / B))), Math.min(b.d - 1, Math.max(0, Math.floor((lz + hd) / B))));
    }
  }

  private onSnapshot(s: Snap) {
    const now = performance.now();
    this.rateN++; if (now - this.rateT > 1000) { this.snapRate = this.rateN * 1000 / (now - this.rateT); this.rateN = 0; this.rateT = now; }
    if (s.terrain) this.unpackTerrain(s.terrain, s.terrainRect);
    for (const n of s.newB) this.addBuilding(n);
    for (const d of s.bdirty) { const b = this.bById.get(d.id)!; b.alive = d.alive; b.dmg = d.dmg; b.dirty = true; this.refreshGrid(b); }
    for (let i = 0; i < s.binfo.length; i += BI_STRIDE) {
      const b = this.bById.get(s.binfo[i]); if (!b) continue; b.frac = s.binfo[i + 1]; if (b.garrison !== s.binfo[i + 2]) b.dirty = true; b.garrison = s.binfo[i + 2];
      b.aim = s.binfo[i + 7]; b.rally = s.binfo[i + 8] >= 0 ? { x: s.binfo[i + 8], z: s.binfo[i + 9] } : null; b.state = s.binfo[i + 3]; b.gTeam = s.binfo[i + 4]; b.lastHit = s.binfo[i + 5]; b.construct = s.binfo[i + 6]; b.hp = s.binfo[i + 10]; b.queue = []; b.research = null;
      const bf = s.binfo[i + 12]; b.income = s.binfo[i + 11]; b.repeat = (bf & 1) > 0; b.charged = (bf & 2) > 0; b.painted = (bf & 4) > 0; b.spent = (bf & 8) > 0; b.scrap = (bf & 16) > 0;
    }
    for (const r of s.research) { const b = this.bById.get(r.id); if (b) b.research = { r: r.r, t: r.t }; }
    if (s.fog) { this.fog = s.fog; this.fogN = s.fogN; this.fogVersion++; }
    for (const q of s.queues) this.bById.get(q.id)!.queue = q.q;
    for (let i = 0; i < s.points.length; i += PT_STRIDE) {
      const p = this.points[i / PT_STRIDE]; p.owner = s.points[i + 1]; p.ownerPlayer = s.points[i + 2]; p.capTeam = s.points[i + 3]; p.prog = s.points[i + 4]; p.stock = s.points[i + 5]; p.maxStock = s.points[i + 6];
    }
    const map = new Map<number, number>(); for (let i = 0; i < s.units.length; i += U_STRIDE) map.set(s.units[i], i);
    this.frames.push({ at: now, map, units: s.units }); if (this.frames.length > 5) this.frames.shift();
    this.wrecks = []; for (let i = 0; i < s.wrecks.length; i += W_STRIDE) this.wrecks.push({ id: s.wrecks[i], kind: KINDS[s.wrecks[i + 1]], owner: s.wrecks[i + 2], x: s.wrecks[i + 3], z: s.wrecks[i + 4], y: s.wrecks[i + 5], heading: s.wrecks[i + 6], t: s.wrecks[i + 7], rec: s.wrecks[i + 8], scrap: s.wrecks[i + 9] });
    this.projs = s.projs; this.projAt = now;
    this.players = s.players; this.markers = s.markers; this.chat = s.chat; this.ai = s.ai; this.zones = s.zones ?? []; this.koth = s.koth; this.winner = s.winner; this.mission = s.mission; s.down.forEach((d, i) => { if (this.bridges[i]) this.bridges[i].down = !!d; });
    this.time = s.time; this.stepMs = s.stepMs; this.stepsPerSec = s.stepsPerSec; this.speed = s.speed; this.paused = s.paused; this.counts = s.counts;
    if (s.events.length) this.events.push(...s.events);
    this.lastSnapAt = now; this.onSnap?.();
  }

  interpolate(now: number) {
    const f = this.frames; if (!f.length) return;
    const rt = now - 45; let a = f[0], b = f[f.length - 1];
    for (let i = f.length - 1; i > 0; i--) if (f[i - 1].at <= rt) { a = f[i - 1]; b = f[i]; break; }
    const span = b.at - a.at, t = a === b || span <= 0 ? 1 : Math.min(1.15, Math.max(0, (rt - a.at) / span));
    const seen = now, next: ViewUnit[] = [];
    for (const [id, bo] of b.map) {
      const ao = a.map.get(id), bu = b.units; let u = this.unitById.get(id);
      if (!u) { u = { id, kind: KINDS[bu[bo + 1]], owner: bu[bo + 2], team: 0, x: 0, z: 0, y: 0, heading: 0, turret: 0, hp: 0, maxHp: 0, garrison: 0, flash: 0, target: 0, seen, rank: 0, idle: false, deploy: 0, horde: false, frenzy: false, stealth: false, heal: false, painted: false, dug: false, cover: false, flags: 0, lock: -1 }; this.unitById.set(id, u); }
      const au = a.units, k = ao === undefined ? 1 : t;
      const ax = ao === undefined ? bu[bo + 3] : au[ao + 3], az = ao === undefined ? bu[bo + 4] : au[ao + 4], ay = ao === undefined ? bu[bo + 5] : au[ao + 5];
      u.x = ax + (bu[bo + 3] - ax) * k; u.z = az + (bu[bo + 4] - az) * k; u.y = ay + (bu[bo + 5] - ay) * k;
      u.heading = ao === undefined ? bu[bo + 6] : lerpAng(au[ao + 6], bu[bo + 6], k); u.turret = ao === undefined ? bu[bo + 7] : lerpAng(au[ao + 7], bu[bo + 7], k);
      u.hp = bu[bo + 8]; u.maxHp = bu[bo + 9]; u.garrison = bu[bo + 10]; u.flash = bu[bo + 11]; u.target = bu[bo + 12]; u.rank = bu[bo + 13]; u.idle = bu[bo + 14] === 1; u.deploy = bu[bo + 15]; const f = u.flags = bu[bo + U_FLAGS_SLOT]; u.horde = (f & UF.horde) > 0; u.frenzy = (f & UF.frenzy) > 0; u.stealth = (f & UF.stealth) > 0; u.heal = (f & UF.heal) > 0; u.painted = (f & UF.painted) > 0; u.dug = (f & UF.dug) > 0; u.cover = (f & UF.cover) > 0; u.lock = bu[bo + U_LOCK_SLOT]; u.seen = seen;
      u.team = this.players[u.owner]?.team ?? 0; next.push(u);
    }
    for (const [id, u] of this.unitById) if (u.seen !== seen) this.unitById.delete(id);
    this.units = next;
  }

  surface(x: number, z: number) {
    const NC = this.nc, k = Math.max(0, Math.min(NC - 1, (z / CELL) | 0)) * NC + Math.max(0, Math.min(NC - 1, (x / CELL) | 0));
    return Math.max(this.terrain.heightAt(x, z), this.bTop[k]);
  }
  buildingAt(x: number, z: number): ViewBuilding | undefined {
    const NC = this.nc, id = this.bId[Math.max(0, Math.min(NC - 1, (z / CELL) | 0)) * NC + Math.max(0, Math.min(NC - 1, (x / CELL) | 0))];
    return id >= 0 ? this.bById.get(id) : undefined;
  }
  seeing(x: number, z: number) {
    if (!this.fogN) return true;
    const n = this.fogN, i = Math.min(n - 1, Math.max(0, (x / this.size * n) | 0)), j = Math.min(n - 1, Math.max(0, (z / this.size * n) | 0));
    return this.fog[j * n + i] === 2;
  }
  explored(x: number, z: number) {
    if (!this.fogN) return true;
    const n = this.fogN, i = Math.min(n - 1, Math.max(0, (x / this.size * n) | 0)), j = Math.min(n - 1, Math.max(0, (z / this.size * n) | 0));
    return this.fog[j * n + i] > 0;
  }
  setCfg(cfg: Balance) { this.send({ c: 'cfg', cfg }); }
}
export { B, WEAPONS, BTYPES, P_STRIDE };
