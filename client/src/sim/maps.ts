import type { BuildingType, PointKind } from './config';
import { angDiff, clamp, makeNoise, Rng, smooth } from './rng';
import { B } from './config';
import { Building } from './entities';
import { registerBuilding } from './buildings';
import { Terrain } from './terrain';
import type { World } from './world';
import { LANDMARKS, SCULPTED_MAPS } from './sculpted';
import { carveBridge, type BridgeDef } from './bridges';

export type Biome = 'temperate' | 'desert' | 'urban';
export type Prop = [type: BuildingType, x: number, z: number, floors?: number, rotated?: boolean];
export interface MapDef {
  id: string; name: string; desc: string; size: number; maxPlayers: number; biome: Biome;
  slots: [number, number][]; points: [PointKind, number, number][];
  rivers?: [number, number][][]; fords?: [number, number][]; plateaus?: [number, number, number, number][];
  hidden?: boolean; daynight?: 'day' | 'night' | 'cycle';
  sculpt?: (t: Terrain) => void; landmark?: (t: Terrain) => void;
  props?: Prop[]; fill?: number; hills?: number; lakes?: number; bridges?: BridgeDef[]; streams?: [number, number][][]; causeways?: [[number, number], [number, number]][];
}

const C4 = (m: number, s: number): [number, number][] => [[m, m], [s - m, s - m], [m, s - m], [s - m, m]];

const RAW: MapDef[] = [
  { id: 'ridge', name: 'Skirmish Ridge', desc: 'Open 1v1 duel over rolling hills.', size: 224, maxPlayers: 2, biome: 'temperate',
    slots: [[40, 40], [184, 184]], points: [['rig', 112, 112], ['rig', 112, 47], ['rig', 112, 177], ['supply', 77, 147], ['supply', 147, 77]] },
  { id: 'valley', name: 'Green Valley', desc: 'Rolling countryside, lakes, hamlets and oil fields.', size: 256, maxPlayers: 4, biome: 'temperate', slots: C4(40, 256), lakes: 0.04,
    points: [['rig', 128, 128], ['rig', 128, 48], ['rig', 128, 208], ['rig', 48, 128], ['rig', 208, 128], ['supply', 128, 92], ['supply', 128, 164], ['supply', 92, 128], ['supply', 164, 128]] },
  { id: 'city', name: 'Iron City', desc: 'Street fighting between towers. Garrison everything.', size: 320, maxPlayers: 4, biome: 'urban', slots: C4(48, 320),
    points: [['plant', 160, 160], ['supply', 160, 64], ['supply', 160, 256], ['supply', 64, 160], ['supply', 256, 160], ['plant', 96, 96], ['plant', 224, 224], ['plant', 96, 224], ['plant', 224, 96]] },
  { id: 'dunes', name: 'Dune Sea', desc: 'Vast desert of mesas and canyons. Up to six commanders.', size: 384, maxPlayers: 6,
    biome: 'desert', slots: [[48, 48], [336, 336], [48, 336], [336, 48], [48, 192], [336, 192]],
    points: [['rig', 192, 192], ['rig', 192, 80], ['rig', 192, 304], ['rig', 116, 192], ['rig', 268, 192], ['rig', 192, 136], ['rig', 192, 248], ['rig', 114, 70], ['rig', 270, 314], ['rig', 114, 314], ['rig', 270, 70], ['supply', 130, 40], ['supply', 254, 40], ['supply', 130, 344], ['supply', 254, 344], ['supply', 130, 192], ['supply', 254, 192]] },
  { id: 'fordland', name: 'Fordland', desc: 'A river splits the valley in two. Hold the fords or go around.', size: 224, maxPlayers: 4, biome: 'temperate',
    slots: [[36, 36], [188, 36], [36, 188], [188, 188]], rivers: [[[112, -10], [106, 44], [120, 100], [108, 150], [116, 234]]], fords: [[113, 72], [111, 138]],
    points: [['rig', 62, 112], ['rig', 162, 112], ['supply', 84, 70], ['supply', 140, 154], ['supply', 140, 70], ['supply', 84, 154]] },
  { id: 'highlands', name: 'Highlands', desc: 'A central plateau with steep ramps. Whoever holds the high ground sees everything.', size: 256, maxPlayers: 4, biome: 'temperate',
    slots: C4(40, 256), plateaus: [[128, 128, 62, 20]],
    points: [['rig', 128, 128], ['rig', 128, 40], ['rig', 128, 216], ['rig', 40, 128], ['rig', 216, 128], ['supply', 96, 96], ['supply', 160, 160], ['supply', 96, 160], ['supply', 160, 96]] },
  { id: 'twinrivers', name: 'Twin Rivers', desc: 'Three bands of land split by two rivers. Cross at the fords.', size: 288, maxPlayers: 6, biome: 'temperate',
    slots: [[36, 36], [252, 36], [36, 144], [252, 144], [36, 252], [252, 252]],
    rivers: [[[-10, 88], [40, 90], [90, 104], [144, 110], [198, 104], [248, 90], [298, 88]], [[-10, 200], [40, 198], [90, 184], [144, 178], [198, 184], [248, 198], [298, 200]]], fords: [[90, 104], [198, 104], [90, 184], [198, 184]],
    points: [['rig', 144, 66], ['rig', 144, 144], ['rig', 144, 222], ['supply', 80, 56], ['supply', 208, 232], ['supply', 208, 56], ['supply', 80, 232], ['supply', 92, 144], ['supply', 196, 144]] },
  { id: 'steppe', name: 'Great Steppe', desc: 'The largest battlefield: a wide river valley with fords and open ground for armour.', size: 400, maxPlayers: 4, biome: 'temperate', fill: 0.45, hills: 0.35,
    slots: C4(40, 400), rivers: [[[200, -10], [196, 100], [210, 200], [194, 300], [204, 410]]], fords: [[196, 100], [194, 300]],
    points: [['rig', 120, 140], ['rig', 120, 260], ['rig', 280, 140], ['rig', 280, 260], ['supply', 150, 200], ['supply', 250, 200]] },
  { id: 'ford', name: 'Ford Country', desc: 'Two banks, one river, a single ford.', size: 172, maxPlayers: 4, biome: 'temperate', hidden: true, slots: C4(30, 172),
    rivers: [[[86, -10], [80, 40], [92, 86], [84, 130], [88, 182]]], fords: [[86, 63], [88, 110]],
    points: [['rig', 60, 86], ['rig', 112, 86], ['rig', 86, 150], ['supply', 60, 40], ['supply', 112, 132]] },
];
const PLAYED_SCALE = 1.7;
const rescale = (m: MapDef): MapDef => {
  const k = Math.round(m.size * PLAYED_SCALE / 8) * 8 / m.size, sc2 = ([x, z]: [number, number]) => [x * k, z * k] as [number, number];
  return { ...m, size: m.size * k, slots: m.slots.map(sc2), points: m.points.map(([p, x, z]) => [p, x * k, z * k] as [PointKind, number, number]),
    rivers: m.rivers?.map((r) => r.map(sc2)), fords: m.fords?.map(sc2), plateaus: m.plateaus?.map(([x, z, r, h]) => [x * k, z * k, r * k, h] as [number, number, number, number]) };
};
export const MAPS: MapDef[] = [...RAW.map((m) => ({ ...rescale(m), ...LANDMARKS[m.id] })), ...SCULPTED_MAPS];
export function baseSupply(def: MapDef, i: number): [number, number] {
  const [bx, bz] = def.slots[i], m = def.size / 2, dx = m - bx, dz = m - bz, l = Math.hypot(dx, dz) || 1, s = i % 2 ? 1 : -1;
  return [bx + dx / l * 34 - dz / l * 10 * s, bz + dz / l * 34 + dx / l * 10 * s];
}
export const getMap = (id: string) => MAPS.find((m) => m.id === id || m.name === id) ?? MAPS[1];
export const PUBLIC_MAPS = MAPS.filter((m) => !m.hidden).sort((a, b) => a.maxPlayers - b.maxPlayers);

const BASE_FLAT = [58, 92], BASE_CLEAR = 64;
function thermalErode(t: Terrain, talusSlope: number, iterations: number) {
  const N = t.n, h = t.h, lim = N - 1;
  for (let it = 0; it < iterations; it++) for (let j = 0; j < lim; j++) {
    const row = j * N;
    for (let i = 0; i < lim; i++) {
      const k = row + i, hk = h[k];
      let d = hk - h[k + 1], ad = d < 0 ? -d : d;
      if (ad > talusSlope) { const m = (ad - talusSlope) * 0.4 * (d < 0 ? -1 : 1); h[k] -= m; h[k + 1] += m; }
      d = h[k] - h[k + N]; ad = d < 0 ? -d : d;
      if (ad > talusSlope) { const m = (ad - talusSlope) * 0.4 * (d < 0 ? -1 : 1); h[k] -= m; h[k + N] += m; }
    }
  }
}
const MAP_SEED = 1;
export function buildTerrain(def: MapDef, water = 2.4): Terrain {
  const t = new Terrain(def.size, water), S = def.size, N = t.n;
  const { fbm } = makeNoise(MAP_SEED), lake = makeNoise(MAP_SEED + 77).fbm;
  const bases = def.slots, flats: [string, number, number][] = [...def.points, ...bases.map((_, i) => ['supply', ...baseSupply(def, i)] as [string, number, number])];
  const dryMap = new Float32Array(N * N);
  const bMax2 = BASE_FLAT[1] * BASE_FLAT[1], fMax2 = 21 * 21;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let d = 0;
    for (const [bx, bz] of bases) { const dx = i - bx, dz = j - bz, r2 = dx * dx + dz * dz; if (r2 < bMax2) d = Math.max(d, 1 - smooth(BASE_FLAT[0], BASE_FLAT[1], Math.sqrt(r2))); }
    for (const [, px, pz] of flats) { const dx = i - px, dz = j - pz, r2 = dx * dx + dz * dz; if (r2 < fMax2) d = Math.max(d, 1 - smooth(9, 21, Math.sqrt(r2))); }
    dryMap[j * N + i] = d;
  }
  const plan = def.biome === 'urban' ? cityPlan(def) : null;
  const lakeDry = new Float32Array(N * N), [l0, l1] = def.lakes ? [30, 50] : [56, 80], lMax2 = l1 * l1;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let d = dryMap[j * N + i];
    for (const [, px, pz] of flats) { const dx = i - px, dz = j - pz, r2 = dx * dx + dz * dz; if (r2 < lMax2) d = Math.max(d, 1 - smooth(l0, l1, Math.sqrt(r2))); }
    lakeDry[j * N + i] = d;
  }
  // Mirror-fold noise so every slot (all layouts are symmetric about both centre lines) gets the same ground.
  const tier = (v: number, edge: number) => { const t = Math.floor(v); return Math.max(0, t + smooth(1 - edge, 1, v - t)); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const fx = Math.min(i, S - i), fz = Math.min(j, S - j), keep = dryMap[j * N + i], wet = 1 - lakeDry[j * N + i]; let h: number;
    if (def.sculpt) h = 11 + fbm(i / 95, j / 95, 5) * 14;
    else if (def.biome === 'temperate') {
      h = 7 + tier(0.8 + fbm(fx / 140, fz / 140, 3) * 2.3 * (def.hills ?? 1), 0.25) * 4.8 + fbm(fx / 45 + 9, fz / 45 + 3, 2) * 0.7;
      const lt = def.lakes ?? 0.2, l = def.lakes ? lake(i / 90 + 31, j / 90 + 17, 3) : lake(fx / 70 + 31, fz / 70 + 17, 3); if (l > lt) h -= Math.min(1, (l - lt) * 9) * 6 * wet;
    } else if (def.biome === 'desert') {
      h = 7 + tier(0.7 + fbm(fx / 120 + 11, fz / 120 + 5, 3) * 2.2, 0.2) * 6 * (1 - keep * 0.6) + Math.sin(i * 0.45 + j * 0.3 + fbm(i / 20, j / 20, 2) * 9) * 0.12;
      const l = lake(fx / 50 + 31, fz / 50 + 17, 3); if (l > 0.42) h -= Math.min(1, (l - 0.42) * 8) * 7 * wet;
    } else { h = 7 + fbm(i / 90, j / 90, 3) * 2.2; if (plan) h = carveRiver(plan, i, j, h); }
    for (const [px, pz, pr, ph] of def.plateaus ?? []) {
      const a = Math.atan2(j - pz, i - px), ramp = Math.max(...def.slots.map(([sx, sz]) => 1 - smooth(0.14, 0.24, Math.abs(angDiff(a, Math.atan2(sz - pz, sx - px))))));
      h += (ph - h) * (1 - smooth(pr * (0.86 - ramp * 0.5), pr * (1 + ramp * 0.3), Math.hypot(i - px, j - pz)));
    }
    const x = i, z = j;
    const edge = Math.min(x, z, S - x, S - z);
    h += (1 - smooth(0, 10, edge)) * (def.biome === 'urban' ? 3 : 7);
    for (const [bx, bz] of bases) { const dx = x - bx, dz = z - bz, r2 = dx * dx + dz * dz; if (r2 < bMax2) h += (7 - h) * (1 - smooth(BASE_FLAT[0], BASE_FLAT[1], Math.sqrt(r2))); }
    t.h[j * N + i] = h;
  }
  if (def.biome !== 'urban') {
    thermalErode(t, def.sculpt ? 0.32 : 0.6, def.sculpt ? 50 : 30);
    const micro = makeNoise(MAP_SEED + 303).fbm;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; t.h[k] += micro(i / 11 + 5, j / 11 + 9, 2) * 0.3 * (1 - dryMap[k]); }
  }
  for (const [, px, pz] of flats) {
    let ring = t.heightAt(px, pz);
    for (let a = 0; a < 8; a++) ring += t.heightAt(px + Math.cos(a * Math.PI / 4) * 26, pz + Math.sin(a * Math.PI / 4) * 26);
    const base = Math.max(ring / 9, t.waterLevel + 0.6);
    for (let j = Math.max(0, Math.floor(pz - 30)); j <= Math.min(N - 1, Math.ceil(pz + 30)); j++)
      for (let i = Math.max(0, Math.floor(px - 30)); i <= Math.min(N - 1, Math.ceil(px + 30)); i++) {
        const k = j * N + i; t.h[k] += (base - t.h[k]) * (1 - smooth(10, 30, Math.hypot(i - px, j - pz)));
      }
  }
  if (def.rivers) carveRivers(t, def);
  if (plan) paintCity(t, plan);
  if (def.biome !== 'desert') for (const [bx, bz] of bases) for (let j = Math.floor(bz - 24); j <= bz + 24; j++) for (let i = Math.floor(bx - 24); i <= bx + 24; i++)
    if (i >= 0 && j >= 0 && i < N && j < N && Math.hypot(i - bx, j - bz) < 22) t.paved[j * N + i] = 0.4;
  def.sculpt?.(t); def.landmark?.(t);
  for (const br of def.bridges ?? []) carveBridge(t, br);
  t.dirty = true;
  return t;
}

export interface Road { x0: number; z0: number; x1: number; z1: number; hw: number; sw: number; lv: number }
export interface CityLot { x0: number; z0: number; x1: number; z1: number; zone: number; use: number }
export interface CityPlan { roads: Road[]; lots: CityLot[]; river: [number, number][]; flats: [number, number][]; monument: [number, number] | null; r1: number }

const segDist = (x: number, z: number, ax: number, az: number, bx: number, bz: number) => {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1);
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};
const polyDist = (r: [number, number][], x: number, z: number) => { let d = 1e9; for (let i = 1; i < r.length; i++) d = Math.min(d, segDist(x, z, r[i - 1][0], r[i - 1][1], r[i][0], r[i][1])); return d; };
export const riverDist = (p: CityPlan, x: number, z: number) => polyDist(p.river, x, z);

const plans = new Map<string, CityPlan>();
export function cityPlan(def: MapDef): CityPlan {
  const hit = plans.get(def.id); if (hit) return hit;
  const S = def.size, f = S / 320, C = S / 2, r1 = def.slots[0][0], r2 = Math.round(S * 0.3), rng = new Rng(MAP_SEED * 4513 + 77);
  const flats: [number, number][] = [...def.points.map(([, x, z]) => [x, z] as [number, number]), ...def.slots.map((_, i) => baseSupply(def, i))];
  const base: [number, number][] = [[112, -8], [118, 36], [128, 80], [124, 128], [160, 124], [196, 128], [200, 180], [194, 232], [204, 280], [210, 328]].map(([x, z]) => [x * f, z * f]);
  const clear = (r: [number, number][]) => flats.every(([x, z]) => polyDist(r, x, z) > 28 * f) && def.slots.every(([x, z]) => polyDist(r, x, z) > 62 * f);
  let river = base;
  for (let a = 0; a < 8; a++) {
    const c = base.map(([x, z], i) => (i === 0 || i === base.length - 1 ? [x, z] : [x + rng.range(-8, 8) * f, z + rng.range(-8, 8) * f]) as [number, number]);
    if (clear(c)) { river = c; break; }
  }
  const roads: Road[] = [], lots: CityLot[] = [];
  const add = (x0: number, z0: number, x1: number, z1: number, hw: number, sw: number, lv: number) => roads.push({ x0, z0, x1, z1, hw, sw, lv });
  add(C, 4, C, S - 4, 5, 2.4, 0); add(4, C, S - 4, C, 5, 2.4, 0);
  for (const r of [r1, r2]) { const a = r, b = S - r; add(a, a, b, a, 4, 2.4, 0); add(b, a, b, b, 4, 2.4, 0); add(b, b, a, b, 4, 2.4, 0); add(a, b, a, a, 4, 2.4, 0); }
  const m = (v: number, s: boolean) => (s ? S - v : v);
  const ang = (x: number, z: number) => Math.atan2(z - C, x - C), ind1 = ang(river[river.length - 1][0], river[river.length - 1][1]), ind2 = rng.pick([0, Math.PI, -Math.PI / 2]);
  const zoneAt = (x: number, z: number) => {
    const dc = Math.hypot(x - C, z - C) / f; if (dc < 62) return 0; if (dc < 100) return 1;
    const a = ang(x, z); return polyDist(river, x, z) < 22 * f || Math.abs(angDiff(a, ind1)) < 0.55 || Math.abs(angDiff(a, ind2)) < 0.4 ? 3 : 2;
  };
  const split = (x0: number, z0: number, x1: number, z1: number, depth: number, iL: number, iR: number, iB: number, iT: number) => {
    const w = x1 - x0, h = z1 - z0; if (w < 5 || h < 5) return;
    const zone = zoneAt((x0 + x1) / 2, (z0 + z1) / 2), T = [17, 21, 26, 30][zone] * f;
    if (Math.max(w, h) > T * 1.45 && depth < 7) {
      const vert = w >= h, s = (vert ? x0 + w * rng.range(0.36, 0.64) : z0 + h * rng.range(0.36, 0.64));
      const hw = depth < 2 || zone === 0 ? 2.6 : rng.next() < 0.5 ? 2 : 2.6, sw = hw === 2 ? 0.9 : 1.7, inn = hw + sw + 0.4;
      if (zone === 2 && depth >= 1 && rng.next() < 0.25) {
        const fromLow = rng.next() < 0.5, L = (vert ? h : w) * 0.62;
        if (vert) { const za = fromLow ? z0 - iB : z1 + iT, zb = fromLow ? z0 + L : z1 - L; add(s, za, s, zb, 2.5, 1.2, 2); add(s, zb, s, zb, 5, 1.2, 2); }
        else { const xa = fromLow ? x0 - iL : x1 + iR, xb = fromLow ? x0 + L : x1 - L; add(xa, s, xb, s, 2.5, 1.2, 2); add(xb, s, xb, s, 5, 1.2, 2); }
        lots.push({ x0, z0, x1, z1, zone, use: 0 }); return;
      }
      if (vert) { add(s, z0 - iB, s, z1 + iT, hw, sw, 1); split(x0, z0, s - inn, z1, depth + 1, iL, inn, iB, iT); split(s + inn, z0, x1, z1, depth + 1, inn, iR, iB, iT); }
      else { add(x0 - iL, s, x1 + iR, s, hw, sw, 1); split(x0, z0, x1, s - inn, depth + 1, iL, iR, iB, inn); split(x0, s + inn, x1, z1, depth + 1, iL, iR, inn, iT); }
      return;
    }
    const r = rng.next(), use = zone === 0 ? (r < 0.1 ? 2 : 0) : zone === 1 ? (r < 0.12 ? 1 : 0) : zone === 2 ? (r < 0.09 ? 1 : r < 0.22 ? 3 : 0) : 0;
    lots.push({ x0, z0, x1, z1, zone, use });
  };
  const I5 = 5 + 3, I4 = 4 + 3, I3 = 3 + 2.8;
  for (const sx of [false, true]) for (const sz of [false, true]) {
    add(m(r1, sx), m(r1, sz), m(r2, sx), m(r2, sz), 3.5, 2.2, 0);
    add(m(r2, sx), m(r1, sz), m(r2, sx), m(r2, sz), 3, 2.2, 1); add(m(r1, sx), m(r2, sz), m(r2, sx), m(r2, sz), 3, 2.2, 1);
    const rect = (ax: number, az: number, bx: number, bz: number, iax: number, ibx: number, iaz: number, ibz: number) => {
      const xa = m(ax, sx), xb = m(bx, sx), za = m(az, sz), zb = m(bz, sz);
      const [x0, x1, iL, iR] = xa < xb ? [xa + iax, xb - ibx, iax, ibx] : [xb + ibx, xa - iax, ibx, iax];
      const [z0, z1, iB, iT] = za < zb ? [za + iaz, zb - ibz, iaz, ibz] : [zb + ibz, za - iaz, ibz, iaz];
      split(x0, z0, x1, z1, 0, iL, iR, iB, iT);
    };
    rect(r2, r2, C, C, I4, I5, I4, I5);
    rect(r1, r1, r2, C, I4, I4, I4, I5);
    rect(r2, r1, C, r2, I3, I5, I4, I4);
  }
  let best = 1e9, monument: [number, number] | null = null, ml: CityLot | null = null;
  for (const l of lots) {
    const cx = (l.x0 + l.x1) / 2, cz = (l.z0 + l.z1) / 2, dc = Math.hypot(cx - C, cz - C);
    if (l.zone > 1 || (l.x1 - l.x0) * (l.z1 - l.z0) < 220 * f * f || dc < 30 * f || flats.some(([x, z]) => Math.hypot(x - cx, z - cz) < 26) || polyDist(river, cx, cz) < 16) continue;
    if (dc < best) { best = dc; monument = [cx, cz]; ml = l; }
  }
  if (ml) ml.use = 2;
  const plan: CityPlan = { roads: stopAtRiver(roads, river), lots, river, flats, monument, r1 };
  plans.set(def.id, plan); return plan;
}

// Side streets end at their last junction before the river instead of running into it. Main roads (lv 0) cross it.
function stopAtRiver(roads: Road[], river: [number, number][]): Road[] {
  const wet = (x: number, z: number) => polyDist(river, x, z) < 9;
  return roads.flatMap((r) => {
    if (r.lv === 0) return [r];
    const dx = r.x1 - r.x0, dz = r.z1 - r.z0, L = Math.hypot(dx, dz);
    if (L < 1) return polyDist(river, r.x0, r.z0) < 14 ? [] : [r];
    const blocked: number[] = [], joins: number[] = [];
    for (let s = 0; s <= L; s++) if (wet(r.x0 + dx / L * s, r.z0 + dz / L * s)) blocked.push(s);
    if (!blocked.length) return [r];
    for (let s = 0; s <= L; s += 0.5) if (roads.some((o) => o !== r && segDist(r.x0 + dx / L * s, r.z0 + dz / L * s, o.x0, o.z0, o.x1, o.z1) < 0.3)) joins.push(s);
    const piece = (a: number, b: number): Road[] => (b - a > 4 ? [{ ...r, x0: r.x0 + dx / L * a, z0: r.z0 + dz / L * a, x1: r.x0 + dx / L * b, z1: r.z0 + dz / L * b }] : []);
    const before = joins.filter((s) => s < blocked[0]), after = joins.filter((s) => s > blocked[blocked.length - 1]);
    return [...(before.length ? piece(0, before[before.length - 1]) : []), ...(after.length ? piece(after[0], L) : [])];
  });
}

function carveRivers(t: Terrain, def: MapDef) {
  const N = t.n, bed = t.waterLevel - 1.1, shallow = t.waterLevel + 0.4;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const d = Math.min(...def.rivers!.map((r) => polyDist(r, i, j))); if (d > 60) continue;
    const fd = Math.min(1e9, ...(def.fords ?? []).map(([x, z]) => Math.hypot(i - x, j - z))), ramp = 1 - smooth(10, 60, Math.max(fd, d));
    if (d > 12 && !ramp) continue;
    const k = j * N + i, target = bed + (shallow - bed) * (1 - smooth(7, 13, fd));
    if (ramp) t.h[k] += (shallow + Math.max(0, d - 5) * 0.2 - t.h[k]) * ramp;
    t.h[k] += (target - t.h[k]) * (1 - smooth(4, 12, d));
  }
}

function carveRiver(p: CityPlan, x: number, z: number, h: number) {
  const dr = riverDist(p, x, z); if (dr > 9) return h;
  let bm = 0;
  for (const r of p.roads) if (r.lv === 0) bm = Math.max(bm, 1 - smooth(r.hw + r.sw - 0.5, r.hw + r.sw + 2.5, segDist(x, z, r.x0, r.z0, r.x1, r.z1)));
  return h + (0.5 - h) * (1 - smooth(3.4, 6.2, dr)) * (1 - bm);
}

function paintCity(t: Terrain, p: CityPlan) {
  const N = t.n, P = t.paved, S = t.size, cover = new Uint8Array(N * N), rd = new Float32Array(N * N), r1 = p.r1;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) rd[j * N + i] = riverDist(p, i, j);
  const each = (x0: number, z0: number, x1: number, z1: number, fn: (i: number, j: number, k: number) => void) => {
    for (let j = Math.max(1, Math.floor(z0)); j <= Math.min(N - 2, Math.ceil(z1)); j++) for (let i = Math.max(1, Math.floor(x0)); i <= Math.min(N - 2, Math.ceil(x1)); i++) fn(i, j, j * N + i);
  };
  const put = (k: number, v: number) => { if (P[k] < v) P[k] = v; };
  each(r1 - 6, r1 - 6, S - r1 + 6, S - r1 + 6, (_i, _j, k) => { if (rd[k] > 5.6 && rd[k] < 8.4) put(k, 0.4); });
  for (const l of p.lots) if (l.use === 1 || l.use === 2) each(l.x0, l.z0, l.x1, l.z1, (_i, _j, k) => put(k, l.use === 1 ? 0.12 : 0.45));
  for (const [x, z] of p.flats) each(x - 18, z - 18, x + 18, z + 18, (i, j, k) => { if (Math.hypot(i - x, j - z) < 13) put(k, 0.45); });
  for (const r of p.roads) {
    const R = r.hw + r.sw;
    each(Math.min(r.x0, r.x1) - R, Math.min(r.z0, r.z1) - R, Math.max(r.x0, r.x1) + R, Math.max(r.z0, r.z1) + R, (i, j, k) => {
      if (r.lv > 0 && rd[k] < 7.5) return;
      const d = segDist(i, j, r.x0, r.z0, r.x1, r.z1);
      if (d < r.hw) { put(k, 0.75); cover[k]++; } else if (d < R) put(k, 0.4);
    });
  }
  const axis = p.roads.filter((r) => r.lv < 2 && (r.x0 === r.x1) !== (r.z0 === r.z1));
  const run = (r: Road, a0: number, a1: number, fn: (k: number, a: number, d: number) => void) => {
    const hz = r.z0 === r.z1, lo = Math.min(a0, a1), hi = Math.max(a0, a1);
    if (hz) each(lo, r.z0 - r.hw, hi, r.z0 + r.hw, (i, j, k) => { if (i >= lo && i <= hi && Math.abs(j - r.z0) < r.hw) fn(k, i, j - r.z0); });
    else each(r.x0 - r.hw, lo, r.x0 + r.hw, hi, (i, j, k) => { if (j >= lo && j <= hi && Math.abs(i - r.x0) < r.hw) fn(k, j, i - r.x0); });
  };
  for (const A of axis) for (const Bd of axis) {
    const ah = A.z0 === A.z1; if ((Bd.z0 === Bd.z1) === ah) continue;
    const at = ah ? Bd.x0 : Bd.z0, cross = ah ? A.z0 : A.x0, bs = ah ? [Bd.z0, Bd.z1] : [Bd.x0, Bd.x1], as = ah ? [A.x0, A.x1] : [A.z0, A.z1];
    if (cross < Math.min(...bs) - 0.6 || cross > Math.max(...bs) + 0.6 || at < Math.min(...as) || at > Math.max(...as)) continue;
    for (const s of [-1, 1]) {
      const a = at + s * (Bd.hw + Bd.sw + 0.8);
      run(A, a, a + s * 3, (k, _a, d) => { if (cover[k] === 1 && P[k] === 0.75 && Math.abs(d) < A.hw - 0.4) P[k] = ah ? 0.84 : 0.8; });
    }
  }
  for (const r of axis) {
    const hz = r.z0 === r.z1, a0 = hz ? r.x0 : r.z0, a1 = hz ? r.x1 : r.z1, dash = hz ? 0.93 : 0.9;
    run(r, a0, a1, (k, a, d) => {
      if (cover[k] !== 1 || P[k] !== 0.75) return; const ad = Math.abs(d);
      if (r.lv === 0 && ad < 0.5) P[k] = 1;
      else if (r.lv === 0 && r.hw >= 5 && Math.abs(ad - 2.5) < 0.5 && ((a % 6) + 6) % 6 < 3) P[k] = dash;
      else if (r.lv === 1 && r.hw >= 2.5 && ad < 0.5 && ((a % 5) + 5) % 5 < 2.5) P[k] = dash;
    });
  }
}

function placer(w: World, def: MapDef) {
  const t = w.terrain, NC = def.size / B, occ = new Uint8Array(NC * NC), slots = def.slots;
  const mark = (gx: number, gz: number, bw: number, bd: number) => { for (let j = Math.max(0, gz); j < Math.min(NC, gz + bd); j++) for (let i = Math.max(0, gx); i < Math.min(NC, gx + bw); i++) occ[j * NC + i] = 1; };
  for (const b of w.buildings) mark(b.gx / B - 2, b.gz / B - 2, b.w + 4, b.d + 4);
  const rectD = (x0: number, z0: number, x1: number, z1: number, x: number, z: number) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
  const fits = (gx: number, gz: number, bw: number, bd: number, gap: number, maxPave = 0.3) => {
    if (gx - gap < 1 || gz - gap < 1 || gx + bw + gap > NC - 1 || gz + bd + gap > NC - 1) return false;
    for (let j = gz - gap; j < gz + bd + gap; j++) for (let i = gx - gap; i < gx + bw + gap; i++) if (occ[j * NC + i]) return false;
    const x0 = gx * B, z0 = gz * B, x1 = x0 + bw * B, z1 = z0 + bd * B;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (t.pavedAt(x, z) >= maxPave) return false;
    let lo = 1e9, hi = -1e9;
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [(x0 + x1) / 2, (z0 + z1) / 2]]) { const h = t.heightAt(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (lo < t.waterLevel + 1.2 || hi - lo > 2.2) return false;
    return slots.every(([x, z]) => rectD(x0, z0, x1, z1, x, z) >= BASE_CLEAR) && w.points.every((p) => rectD(x0, z0, x1, z1, p.x, p.z) >= 16);
  };
  const place = (type: BuildingType, gx: number, gz: number, bw: number, bd: number, floors: number) => {
    const d = w.cfg.buildings[type], b = new Building(type, -1, -1, gx * B + bw, gz * B + bd, bw, bd, floors, d.blockHp, d.capacity);
    w.buildings.push(b); registerBuilding(w, b); mark(gx, gz, bw, bd); return b;
  };
  const free = (gx: number, gz: number, bw: number, bd: number) => {
    if (gx < 1 || gz < 1 || gx + bw > NC - 1 || gz + bd > NC - 1) return false;
    for (let j = gz; j < gz + bd; j++) for (let i = gx; i < gx + bw; i++) if (occ[j * NC + i]) return false;
    const x0 = gx * B, z0 = gz * B, x1 = x0 + bw * B, z1 = z0 + bd * B;
    return t.heightAt((x0 + x1) / 2, (z0 + z1) / 2) > t.waterLevel + 0.6 && w.points.every((p) => rectD(x0, z0, x1, z1, p.x, p.z) >= 7);
  };
  return { fits, place, free, NC };
}

function placeProps(w: World, def: MapDef) {
  const { place, free } = placer(w, def);
  for (const [type, x, z, fl, rot] of def.props!) {
    const d = w.cfg.buildings[type], bw = rot ? d.d : d.w, bd = rot ? d.w : d.d, gx = Math.round(x / B - bw / 2), gz = Math.round(z / B - bd / 2);
    if (free(gx, gz, bw, bd)) place(type, gx, gz, bw, bd, fl ?? d.floors);
  }
}

function pickW<T>(rng: Rng, pool: [T, number][]): T {
  let r = rng.next() * pool.reduce((s, [, k]) => s + k, 0);
  for (const [v, k] of pool) { r -= k; if (r <= 0) return v; }
  return pool[0][0];
}

const POOLS: [BuildingType, number][][] = [
  [['tower', 5], ['apartment', 2], ['hall', 1], ['shop', 1]],
  [['apartment', 4], ['shop', 3], ['hall', 1.5], ['tower', 0.7], ['house', 0.4]],
  [['house', 7], ['shop', 0.6], ['hall', 0.5], ['apartment', 0.4]],
  [['warehouse', 6], ['shop', 0.5], ['hall', 0.6]],
];

// Per-quadrant budgets: lots are generated quadrant by quadrant, so a global cap starved the last base's quarter.
const CITY_MAX = 90, CITY_VOL = 3250;
function populateCity(w: World, def: MapDef, rng: Rng) {
  const p = cityPlan(def), S = def.size, f = S / 320, { fits, place } = placer(w, def), N = w.terrain.n;
  const dims = (type: BuildingType, zone: number, dc: number): [number, number, number] => {
    switch (type) {
      case 'tower': return [rng.int(3, 4), rng.int(3, 4), clamp(Math.round(11 - dc / 10 + rng.range(-1.5, 1.5)), 4, 10)];
      case 'apartment': return [rng.int(3, 5), 3, rng.int(3, zone === 0 ? 6 : 5)];
      case 'hall': return [rng.int(3, 4), 3, rng.int(2, 3)];
      case 'shop': return [rng.int(2, 4), rng.int(2, 3), rng.next() < 0.7 ? 1 : 2];
      case 'house': return rng.next() < 0.6 ? [3, 2, rng.int(1, 2)] : [2, 3, rng.int(1, 2)];
      default: return [rng.int(4, 6), rng.int(3, 5), rng.int(1, 2)];
    }
  };
  const nq = [0, 0, 0, 0], vq = [0, 0, 0, 0];
  for (const l of p.lots) {
    if (l.use !== 0) continue;
    const q = ((l.x0 + l.x1) / 2 > S / 2 ? 1 : 0) + ((l.z0 + l.z1) / 2 > S / 2 ? 2 : 0);
    const gx0 = Math.ceil(l.x0 / B), gz0 = Math.ceil(l.z0 / B), gx1 = Math.floor(l.x1 / B), gz1 = Math.floor(l.z1 / B), W = gx1 - gx0, D = gz1 - gz0;
    if (W < 2 || D < 2) continue;
    const dc = Math.hypot((l.x0 + l.x1) / 2 - S / 2, (l.z0 + l.z1) / 2 - S / 2) / f, sides = rng.shuffle([0, 1, 2, 3]);
    for (const side of sides) {
      const len = side < 2 ? W : D; let c = rng.int(0, l.zone >= 2 ? 2 : 0);
      while (c < len - 1 && nq[q] < CITY_MAX && vq[q] < CITY_VOL) {
        const type = pickW(rng, POOLS[l.zone]); let [fw, fd, fl] = dims(type, l.zone, dc);
        fw = Math.min(fw, len - c);
        const sb = l.zone === 2 ? rng.int(1, 2) : l.zone === 3 ? rng.int(0, 1) : 0, gap = [rng.next() < 0.3 ? 1 : 0, rng.int(0, 1), rng.int(1, 2), 1][l.zone];
        fd = Math.min(fd, (side < 2 ? D : W) - sb);
        if (fw < 2 || fd < 2) { c++; continue; }
        const [gx, gz, bw, bd] = side === 0 ? [gx0 + c, gz0 + sb, fw, fd] : side === 1 ? [gx0 + c, gz1 - sb - fd, fw, fd] : side === 2 ? [gx0 + sb, gz0 + c, fd, fw] : [gx1 - sb - fd, gz0 + c, fd, fw];
        if (fits(gx, gz, bw, bd, gap)) { place(type, gx, gz, bw, bd, fl); vq[q] += bw * bd * fl; nq[q]++; c += fw + gap; } else c++;
      }
    }
    if (l.zone !== 2) for (let q = 0; q < 24 && nq[q] < CITY_MAX && vq[q] < CITY_VOL; q++) {
      const type = pickW(rng, POOLS[l.zone]), [fw, fd, fl] = dims(type, l.zone, dc), [bw, bd] = rng.next() < 0.5 ? [fw, fd] : [fd, fw];
      if (bw > W || bd > D) continue;
      const gx = gx0 + rng.int(0, W - bw), gz = gz0 + rng.int(0, D - bd);
      if (fits(gx, gz, bw, bd, 1)) { place(type, gx, gz, bw, bd, Math.max(1, fl - 1)); vq[q] += bw * bd * fl; nq[q]++; }
    }
    const yard = l.zone === 3 ? 0.62 : l.zone === 0 || (l.zone === 1 && rng.next() < 0.5) ? 0.4 : 0;
    if (yard) for (let j = Math.ceil(l.z0); j <= l.z1; j++) for (let i = Math.ceil(l.x0); i <= l.x1; i++) { const k = j * N + i; if (w.terrain.paved[k] < 0.12) w.terrain.paved[k] = yard; }
  }
}

function populateRural(w: World, def: MapDef, rng: Rng) {
  const S = def.size, t = w.terrain, N = t.n, desert = def.biome === 'desert', { fits, place } = placer(w, def);
  const bases = def.slots, near = (x: number, z: number) => bases.some(([a, b]) => Math.hypot(a - x, b - z) < BASE_CLEAR) || w.points.some((p) => Math.hypot(p.x - x, p.z - z) < 20);
  const want = Math.round((desert ? 9 : 12) * (S * S) / (256 * 256) * (def.fill ?? 1)), taken: [number, number][] = [];
  const lane = (x: number, z: number, hz: boolean, len: number, ph: number, hw: number) => {
    for (const dir of [1, -1]) for (let s = dir > 0 ? 0 : 1; s <= len; s++) {
      const a = s * dir, o = Math.sin(a * 0.07 + ph) * 2.2, cx = hz ? x + a : x + o, cz = hz ? z + o : z + a;
      if ([[6, 0], [-6, 0], [0, 6], [0, -6]].some(([u, v]) => t.heightAt(cx + u, cz + v) < t.waterLevel + 0.3)) break;
      for (let j = Math.floor(cz - hw - 1); j <= cz + hw + 1; j++) for (let i = Math.floor(cx - hw - 1); i <= cx + hw + 1; i++) {
        if (i < 1 || j < 1 || i >= N - 1 || j >= N - 1 || Math.hypot(i - cx, j - cz) > hw) continue;
        const k = j * N + i; if (t.paved[k] < 0.3) t.paved[k] = 0.3;
      }
    }
  };
  for (let tries = 0; tries < 600 && taken.length < want; tries++) {
    const x = rng.range(30, S - 30), z = rng.range(30, S - 30);
    if (near(x, z) || taken.some(([a, b]) => Math.hypot(a - x, b - z) < 40) || t.heightAt(x, z) < t.waterLevel + 1.5 || t.slopeAt(x, z, 4) > 0.3) continue;
    taken.push([x, z]);
    const hz = rng.next() < 0.5, len = rng.range(16, 26), ph = rng.range(0, 6);
    lane(x, z, hz, len, ph, 1.4);
    const cross = rng.next() < 0.45; if (cross) lane(x, z, !hz, len * 0.55, ph + 1, 1.2);
    if (desert) for (let j = Math.floor(z - 6); j <= z + 6; j++) for (let i = Math.floor(x - 6); i <= x + 6; i++) if (Math.hypot(i - x, j - z) < 5.5) t.paved[j * N + i] = 0.3;
    const n = rng.int(desert ? 4 : 3, desert ? 7 : 6);
    for (let q = 0, made = 0; q < n * 6 && made < n; q++) {
      const along = hz !== (cross && q % 3 === 2), a = rng.range(-len, len) * (along === hz ? 1 : 0.55), side = rng.next() < 0.5 ? -1 : 1;
      const type: BuildingType = desert ? (rng.next() < 0.25 ? 'warehouse' : 'house') : rng.next() < 0.2 ? 'hall' : 'house';
      const d = w.cfg.buildings[type], long = rng.next() < 0.65, fw = long ? d.w : d.d, fd = long ? d.d : d.w, sb = desert ? rng.range(2.4, 3.4) : rng.range(3, 6);
      const o = Math.sin(a * 0.07 + ph) * 2.2;
      let cx: number, cz: number, bw: number, bd: number;
      if (along) { cx = x + a; cz = z + o + side * (sb + fd); bw = fw; bd = fd; } else { cx = x + o + side * (sb + fd); cz = z + a; bw = fd; bd = fw; }
      const gx = Math.round(cx / B - bw / 2), gz = Math.round(cz / B - bd / 2);
      if (fits(gx, gz, bw, bd, 2, 0.29)) { place(type, gx, gz, bw, bd, type === 'house' && !desert && rng.next() < 0.3 ? 1 : d.floors); made++; }
    }
  }
}

export function populate(w: World, def: MapDef) {
  const rng = new Rng(MAP_SEED * 7919 + 13);
  if (def.props) placeProps(w, def);
  if (def.biome === 'urban') populateCity(w, def, rng); else populateRural(w, def, rng);
}
