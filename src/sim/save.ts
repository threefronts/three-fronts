import { AIPlayer, installAI } from '../ai/brain';
import { getMission, Run, type RunState } from '../campaign/mission';
import { cloneBalance, POWERS, type Balance, type Difficulty } from './config';
import { Building, CapturePoint, Unit, emptyTally, habitDefaults, nextUid } from './entities';
import { getMap, buildTerrain } from './maps';
import { CELL, type Field, type NavClass, type NavGrid } from './nav';
import { World, type PlayerSpec } from './world';

export const SAVE_VERSION = 1;
type J = any;
export interface SaveData {
  v: number; map: string; seed: number; specs: PlayerSpec[]; uid: number; rng: number; time: number; cfg: Balance;
  world: J; units: J[]; wrecks: J[]; buildings: J[]; points: J[]; terrain: J; nav: J; fields: { cls: NavClass; tx: number; tz: number }[];
  ais: J[]; shared: J[]; mission?: { id: string; s: RunState; run: J };
}
interface Enc { fields: Field[]; fi: Map<Field, number> }
interface Refs { u: Map<number, Unit>; b: Map<number, Building>; p: Map<number, CapturePoint>; f: (Field | null)[] }

const WORLD_SKIP = new Set(['cfg', 'rng', 'map', 'size', 'seed', 'terrain', 'nav', 'hash', 'bById', 'ais', 'events', 'emitFx', 'units', 'wrecks', 'buildings', 'points']);
const RUN_SKIP = new Set(['w', 'm', 'goals', 'ents', 's']);
const isField = (v: object): v is Field => (v as Field).dist instanceof Float32Array && 'cls' in v;

function b64(v: ArrayBufferView) {
  const u = new Uint8Array(v.buffer, v.byteOffset, v.byteLength); let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
function unb64(s: string) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }

function enc(v: unknown, c: Enc): J {
  if (typeof v === 'function') return undefined;
  if (v === null || typeof v !== 'object') return typeof v === 'number' && !Number.isFinite(v) ? { $n: String(v) } : v;
  if (v instanceof Unit) return { $u: v.id };
  if (v instanceof Building) return { $b: v.id };
  if (v instanceof CapturePoint) return { $p: v.id };
  if (ArrayBuffer.isView(v)) return { $t: v.constructor.name, d: b64(v) };
  if (v instanceof Map) return { $m: [...v].map(([k, x]) => [enc(k, c), enc(x, c)]) };
  if (v instanceof Set) return { $s: [...v].map((x) => enc(x, c)) };
  if (Array.isArray(v)) return Array.from(v, (x) => enc(x, c));
  if (isField(v)) { let i = c.fi.get(v); if (i === undefined) { c.fi.set(v, (i = c.fields.length)); c.fields.push(v); } return { $f: i }; }
  return body(v, c);
}
const body = (o: object, c: Enc, skip?: Set<string>) => Object.fromEntries(Object.entries(o).filter(([k]) => !skip?.has(k)).map(([k, x]) => [k, enc(x, c)]));

// Saves written before a balance/state field existed get its default, so older saves keep loading.
function fillMissing(target: J, defaults: J) {
  for (const [k, v] of Object.entries(defaults)) {
    if (target[k] === undefined) target[k] = structuredClone(v);
    else if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object') fillMissing(target[k], v);
  }
  return target;
}
const fresh = <T extends object>(es: T[], proto: T) => { for (const e of es) for (const [k, v] of Object.entries(proto)) if ((e as J)[k] === undefined) (e as J)[k] = structuredClone(v); };

function dec(v: J, r: Refs): J {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => dec(x, r));
  if ('$n' in v) return Number(v.$n);
  if ('$u' in v) return r.u.get(v.$u) ?? null;
  if ('$b' in v) return r.b.get(v.$b) ?? null;
  if ('$p' in v) return r.p.get(v.$p) ?? null;
  if ('$f' in v) return r.f[v.$f];
  if ('$t' in v) { const u = unb64(v.d), C = (globalThis as J)[v.$t]; return new C(u.buffer, 0, u.byteLength / C.BYTES_PER_ELEMENT); }
  if ('$m' in v) return new Map(v.$m.map(([k, x]: J[]) => [dec(k, r), dec(x, r)]));
  if ('$s' in v) return new Set(v.$s.map((x: J) => dec(x, r)));
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, dec(x, r)]));
}

// Flow fields are rebuilt from their goal on load; recomputing stale ones in the live world too keeps both copies bit-identical.
function freshField(nav: NavGrid, cls: NavClass, tx: number, tz: number) {
  const cache = nav.cache, budget = nav.budget; nav.cache = new Map(); nav.budget = Infinity;
  const f = nav.field(cls, (tx + 0.5) * CELL, (tz + 0.5) * CELL); nav.cache = cache; nav.budget = budget; return f;
}
const xor = (a: Float32Array, b: Float32Array) => { const x = new Uint32Array(new Float32Array(a).buffer), y = new Uint32Array(b.buffer, b.byteOffset, b.length); for (let i = 0; i < x.length; i++) x[i] ^= y[i]; return x; };
const unxor = (base: Float32Array, d: Uint32Array) => { const x = new Uint32Array(base.buffer, base.byteOffset, base.length); for (let i = 0; i < x.length; i++) x[i] ^= d[i]; return base; };
const bases = new WeakMap<World, { wl: number; h: Float32Array; paved: Float32Array }>();
function baseTerrain(w: World, wl: number) {
  let b = bases.get(w); if (b?.wl === wl) return b;
  const t = buildTerrain(getMap(w.map.id), w.seed, w.players.length, wl); bases.set(w, (b = { wl, h: t.h, paved: t.paved })); return b;
}

export const primeSave = (w: World) => void baseTerrain(w, w.terrain.waterLevel);

export function saveWorld(w: World, mission: Run | null = null): SaveData {
  const c: Enc = { fields: [], fi: new Map() }, nav = w.nav;
  // Past a short budget stale fields are dropped instead (units re-path as on a fresh order), so a save never stalls the sim for long.
  const t0 = performance.now(), drop = new Set<Field>();
  for (const f of new Set([...nav.cache.values(), ...w.units.map((u) => u.order.field).filter((f): f is Field => !!f)])) {
    if (f.version === nav.version) continue;
    const g = performance.now() - t0 < 120 ? freshField(nav, f.cls, f.tx, f.tz) : null;
    if (g) Object.assign(f, { dist: g.dist, version: g.version, tx: g.tx, tz: g.tz }); else drop.add(f);
  }
  for (const [k, f] of nav.cache) if (drop.has(f)) nav.cache.delete(k);
  for (const u of w.units) if (u.order.field && drop.has(u.order.field)) u.order.field = null;
  for (const u of w.wrecks) u.order.field = null;
  const t = w.terrain, wl = t.waterLevel, base = baseTerrain(w, wl), shared: object[] = [];
  const ais = w.ais.filter((a): a is AIPlayer => a instanceof AIPlayer).map((a) => Object.fromEntries(Object.entries(a).filter(([k]) => k !== 'w').map(([k, x]) => {
    if (x && typeof x === 'object' && !(x instanceof Unit || x instanceof Building || x instanceof CapturePoint) && w.ais.some((b) => b !== a && Object.values(b).includes(x))) {
      let i = shared.indexOf(x); if (i < 0) i = shared.push(x) - 1; return [k, { $sh: i }];
    }
    return [k, enc(x, c)];
  })));
  const d: SaveData = {
    v: SAVE_VERSION, map: w.map.id, seed: w.seed, uid: nextUid(), rng: w.rng.state, time: w.time, cfg: structuredClone(w.cfg),
    specs: w.players.map((p) => ({ name: p.name, human: p.human, team: p.team, faction: p.faction, sub: p.sub, slot: p.slot })),
    world: body(w, c, WORLD_SKIP), units: w.units.map((u) => body(u, c)), wrecks: w.wrecks.map((u) => body(u, c)), buildings: w.buildings.map((b) => body(b, c)), points: w.points.map((p) => body(p, c)),
    terrain: { wl, version: t.version, h: enc(xor(t.h, base.h), c), scorch: enc(t.scorch, c), rubble: enc(t.rubble, c), paved: enc(xor(t.paved, base.paved), c) },
    nav: { version: nav.version, blocked: enc(nav.blocked, c), slope: enc(nav.slope, c), bld: enc(nav.bld, c), top: enc(nav.top, c), cache: [] as [string, number][] },
    fields: [], ais, shared: [], mission: mission ? { id: mission.m.id, s: mission.save(), run: body(mission, c, RUN_SKIP) } : undefined,
  };
  d.shared = shared.map((x) => enc(x, c));
  d.nav.cache = [...nav.cache].map(([k, f]) => [k, enc(f, c).$f]);
  d.fields = c.fields.map((f) => ({ cls: f.cls, tx: f.tx, tz: f.tz }));
  return d;
}

export function loadWorld(d: SaveData): { w: World; mission: Run | null } {
  if (d.v !== SAVE_VERSION) throw new Error(`Unsupported save version ${d.v}`);
  const w = new World(d.specs, d.seed, fillMissing(structuredClone(d.cfg), cloneBalance()), d.map);
  installAI(w, d.ais.map((a) => ({ pid: a.pid as number, diff: a.diff as Difficulty })));
  const r: Refs = { u: new Map(), b: new Map(), p: new Map(), f: [] };
  const shells = <T extends { id: number }>(list: J[], proto: object, m: Map<number, T>) => list.map((o) => { const e = Object.create(proto) as T; m.set(o.id, e); return e; });
  const units = shells(d.units, Unit.prototype, r.u), wrecks = shells(d.wrecks, Unit.prototype, r.u), buildings = shells(d.buildings, Building.prototype, r.b), points = shells(d.points, CapturePoint.prototype, r.p);
  const t = w.terrain, base = baseTerrain(w, d.terrain.wl), h = base.h.slice(), paved = base.paved.slice(), nav = w.nav, T = d.terrain, N = d.nav;
  t.h = unxor(h, dec(T.h, r)); t.paved = unxor(paved, dec(T.paved, r)); t.scorch = dec(T.scorch, r); t.rubble = dec(T.rubble, r);
  t.waterLevel = T.wl; t.markDirty(); t.version = T.version;
  nav.blocked = dec(N.blocked, r); nav.slope = dec(N.slope, r); nav.bld = dec(N.bld, r); nav.top = dec(N.top, r); nav.version = N.version;
  r.f = d.fields.map((f) => freshField(nav, f.cls, f.tx, f.tz));
  nav.cache = new Map(N.cache.filter(([, i]: [string, number]) => r.f[i]).map(([k, i]: [string, number]) => [k, r.f[i]!]));
  const fill = (es: object[], src: J[]) => es.forEach((e, i) => Object.assign(e, dec(src[i], r)));
  fill(units, d.units); fill(wrecks, d.wrecks); fill(buildings, d.buildings); fill(points, d.points);
  Object.assign(w, dec(d.world, r), { units, wrecks, buildings, points, bById: new Map(buildings.map((b) => [b.id, b])), events: [] });
  for (const p of w.players) { p.made ??= 0; p.earned ??= 0; p.tally ??= emptyTally(); fillMissing(p, habitDefaults(w.cfg.fx.requisition.period)); for (const k of POWERS) p.cd[k] ??= 0; }
  const protoU = new Unit('squad', 0, 0, 0, 0, 1, 'inf'), protoB = new Building('barracks', 0, 0, 0, 0, 1, 1, 1, 1, 0);
  fresh(units, { ...protoU, order: undefined, id: undefined } as J); fresh(wrecks, { ...protoU, order: undefined, id: undefined } as J); fresh(buildings, { ...protoB, id: undefined, hp: undefined, alive: undefined } as J);
  w.zones ??= []; w.habitT ??= 0;
  const shared = d.shared.map((x) => dec(x, r));
  w.ais.forEach((a, i) => Object.assign(a, Object.fromEntries(Object.entries(d.ais[i]).map(([k, x]) => [k, x && typeof x === 'object' && '$sh' in x ? shared[(x as J).$sh] : dec(x, r)]))));
  let mission: Run | null = null;
  if (d.mission) {
    const m = getMission(d.mission.id); if (!m) throw new Error(`Unknown mission ${d.mission.id}`);
    const run = mission = Object.create(Run.prototype) as Run; Object.assign(run, dec(d.mission.run, r), { w, m, goals: m.goals(), ents: new Map() });
    run.load(d.mission.s); w.ais.push(run);
  }
  w.rng.state = d.rng; nextUid(d.uid);
  return { w, mission };
}

async function pipe(data: Uint8Array, s: GenericTransformStream) {
  const out = new Blob([data as BlobPart]).stream().pipeThrough(s);
  return new Uint8Array(await new Response(out).arrayBuffer());
}
export const pack = (d: SaveData) => pipe(new TextEncoder().encode(JSON.stringify(d)), new CompressionStream('gzip'));
export async function unpack(b: Uint8Array): Promise<SaveData> {
  const raw = b[0] === 0x1f && b[1] === 0x8b ? await pipe(b, new DecompressionStream('gzip')) : b;
  return JSON.parse(new TextDecoder().decode(raw));
}
