import { MAPS, type MapDef, type Prop } from '../sim/maps';
import type { BuildingType } from '../sim/config';
import { clamp, smooth } from '../sim/rng';
import type { Terrain } from '../sim/terrain';

type P = [number, number]; type D = (x: number, z: number) => number; type H = number | D;
const proj = (pts: P[], x: number, z: number) => {
  let d = 1e9, s = 0, acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, k = clamp(((x - ax) * dx + (z - az) * dz) / (l * l), 0, 1), e = Math.hypot(x - ax - dx * k, z - az - dz * k);
    if (e < d) { d = e; s = acc + k * l; }
    acc += l;
  }
  return { d, s, len: acc };
};
const L = (...p: P[]): D => (x, z) => proj(p, x, z).d;
const O = (cx: number, cz: number): D => (x, z) => Math.hypot(x - cx, z - cz);
const R = (x0: number, z0: number, x1: number, z1: number): D => (x, z) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
const U = (...ds: D[]): D => (x, z) => Math.min(...ds.map((d) => d(x, z)));
const along = (pts: P[], h0: number, h1: number): D => (x, z) => { const p = proj(pts, x, z); return h0 + (h1 - h0) * p.s / p.len; };
const span = (a: P, b: P, low: number, ha: number, hb: number, flat: number): D => (x, z) => { const p = proj([a, b], x, z), m = p.len / 2; return low + ((p.s < m ? ha : hb) - low) * clamp((Math.abs(p.s - m) - flat) / (m - flat), 0, 1); };
const jit: D = (x, z) => Math.sin(x * 0.051 + Math.cos(z * 0.037) * 2) * 5 + Math.sin(z * 0.083 + x * 0.029) * 3;

const each = (t: Terrain, fn: (x: number, z: number, k: number) => void) => { for (let j = 0; j < t.n; j++) for (let i = 0; i < t.n; i++) fn(i, j, j * t.n + i); };
const to = (t: Terrain, d: D, hw: number, h: H, edge = 6) => each(t, (x, z, k) => { const e = d(x, z); if (e < hw + edge) t.h[k] += ((typeof h === 'number' ? h : h(x, z)) - t.h[k]) * (1 - smooth(hw, hw + edge, e)); });
const add = (t: Terrain, d: D, hw: number, dh: number, soft = 0.5) => each(t, (x, z, k) => { const e = d(x, z); if (e < hw) t.h[k] += dh * (1 - smooth(hw * soft, hw, e)); });
const pave = (t: Terrain, d: D, hw: number, v = 0.42) => each(t, (x, z, k) => { if (d(x, z) < hw && t.paved[k] < v) t.paved[k] = v; });
const damp = (t: Terrain, base = 8, f = 0.3) => each(t, (_x, _z, k) => { t.h[k] = Math.max(t.waterLevel + 2.2, base + (t.h[k] - 11) * f); });
// Absolute relief: fn gets the generator height as texture so hand-set plateaus still read as natural ground.
const relief = (t: Terrain, fn: (x: number, z: number, v: number) => number) => each(t, (x, z, k) => { t.h[k] = fn(x, z, clamp((t.h[k] - 11) * 0.12, -1.2, 1.2)); });
// Land shape → sea outside it; `beach` widens the shelf so the shore slopes instead of dropping.
const sea = (t: Terrain, land: D, edge = 4, depth = 3) => each(t, (x, z, k) => { const e = land(x, z); if (e > 0) t.h[k] += (t.waterLevel - depth - t.h[k]) * smooth(0, edge, e); });

// Contiguous building run from a to b: neutral walls, terraces, hangar rows.
const SZ: Partial<Record<BuildingType, number>> = { shop: 8, house: 6, warehouse: 8, hall: 8, apartment: 8, tower: 6 };
const run = (type: BuildingType, [ax, az]: P, [bx, bz]: P, fl?: number, gap = 0): Prop[] => {
  const len = Math.hypot(bx - ax, bz - az), s = SZ[type]! + gap, n = Math.max(1, Math.floor((len + gap) / s)), o = (len - n * s + gap) / 2, ux = (bx - ax) / len, uz = (bz - az) / len;
  return Array.from({ length: n }, (_, i) => [type, ax + ux * (o + s * i + SZ[type]! / 2), az + uz * (o + s * i + SZ[type]! / 2), fl, Math.abs(uz) > Math.abs(ux)] as Prop);
};
// Rectangular wall of runs with a gate gap (g wide) centred on the listed sides.
const walls = (type: BuildingType, x0: number, z0: number, x1: number, z1: number, gates: string, fl?: number, g = 14): Prop[] => {
  const side = (a: P, b: P, gate: boolean): Prop[] => {
    if (!gate) return run(type, a, b, fl);
    const m: P = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u: P = [(b[0] - a[0]) / l * g / 2, (b[1] - a[1]) / l * g / 2];
    return [...run(type, a, [m[0] - u[0], m[1] - u[1]], fl), ...run(type, [m[0] + u[0], m[1] + u[1]], b, fl)];
  };
  return [...side([x0, z0], [x1, z0], gates.includes('n')), ...side([x0, z1], [x1, z1], gates.includes('s')), ...side([x0, z0 + 5], [x0, z1 - 5], gates.includes('w')), ...side([x1, z0 + 5], [x1, z1 - 5], gates.includes('e'))];
};
const MIX: BuildingType[] = ['house', 'house', 'hall', 'house', 'shop', 'house', 'warehouse'];
const hamlet = (cx: number, cz: number, n: number, r = 16, pool = MIX): Prop[] =>
  Array.from({ length: n }, (_, i) => { const a = i * 2.39996 + cx * 0.01, rr = r * (0.55 + 0.45 * ((i * 5) % 7) / 6); return [pool[(i + cx + cz) % pool.length], cx + Math.cos(a) * rr, cz + Math.sin(a) * rr, undefined, i % 2 === 1] as Prop; });
// Street block: buildings along its north and south edges, facing the streets.
const block = (x0: number, z0: number, x1: number, z1: number, pool: BuildingType[]): Prop[] =>
  [...run(pool[0], [x0, z0 + 3.5], [x1, z0 + 3.5], undefined, 1), ...run(pool[1 % pool.length], [x0, z1 - 3.5], [x1, z1 - 3.5], undefined, 1)];

const def = (m: Omit<MapDef, 'hidden' | 'maxPlayers'> & { maxPlayers?: number }): MapDef => ({
  ...m, hidden: true, maxPlayers: m.maxPlayers ?? m.slots.length,
  // Point pads are re-levelled last so set-piece relief never leaves a rig on a slope.
  sculpt(t) { m.sculpt?.(t); for (const [, x, z] of m.points) to(t, O(x, z), 8, Math.max(t.heightAt(x, z), t.waterLevel + 1.6), 4); },
});

export const CAMPAIGN_MAPS2: MapDef[] = [
  def({ id: 'm_kharsa', name: 'Kharsa Flats', desc: 'A caravan road across open desert, two wadis and a ruined serai.', size: 384, biome: 'desert', daynight: 'cycle', fill: 0.45,
    slots: [[32, 320], [200, 352], [350, 70]], points: [['rig', 104, 292], ['rig', 192, 224], ['rig', 284, 150]],
    sculpt(t) {
      damp(t);
      const road = L([22, 324], [104, 292], [192, 224], [284, 150], [350, 70]), esc = L([338, 82], [318, 40], [300, 0]);
      for (const w of [[[66, 176], [140, 270], [168, 316]], [[182, 82], [250, 170], [316, 252]]] as P[][]) {
        const wd = L(...w);
        each(t, (x, z, k) => { const e = wd(x, z) + jit(x, z) * 0.5; if (e < 40) t.h[k] += -2 * (1 - smooth(6, 12, e)) + 6 * smooth(9, 15, e) * (1 - smooth(22, 38, e)) * smooth(9, 18, road(x, z)); });
      }
      add(t, O(345, 62), 84, 5, 0.4);
      each(t, (x, z, k) => { t.h[k] += Math.sin(x * 0.33 + z * 0.12 + Math.sin(z * 0.05) * 3) * smooth(296, 330, z) * smooth(36, 60, Math.min(Math.hypot(x - 32, z - 320), Math.hypot(x - 200, z - 352))) * smooth(5, 12, road(x, z)); });
      pave(t, road, 3.4, 0.4); pave(t, esc, 2.6, 0.36); pave(t, R(170, 202, 214, 246), 0, 0.3);
    },
    props: [...walls('hall', 166, 198, 218, 250, '', 1).filter(([, x, z]) => Math.hypot(x - 168, z - 248) > 16 && Math.hypot(x - 216, z - 200) > 16 && Math.hypot(x - 218, z - 236) > 6),
      ...walls('hall', 312, 30, 384, 112, '', 2).filter(([, x, z]) => (x < 316 && z > 42 && z < 98) || (z > 108 && x > 330)),
      ...hamlet(122, 300, 5), ...hamlet(276, 176, 4), ...hamlet(206, 330, 4, 18, ['house', 'shop'])] }),

  def({ id: 'm_merrow', name: 'Port Merrow Airfield', desc: 'A harbour town, a seawall and the airfield where Voss waits.', size: 352, biome: 'temperate', daynight: 'day', fill: 0.5,
    slots: [[60, 300], [300, 60]], points: [['plant', 250, 120], ['rig', 120, 260], ['rig', 300, 250]],
    sculpt(t) {
      damp(t);
      add(t, O(60, 300), 96, 3, 0.4);
      to(t, R(130, 160, 222, 242), 0, 8.2, 10); to(t, R(214, 30, 340, 150), 0, 8.4, 12);
      sea(t, (x, z) => x - 336 + 14 * smooth(140, 200, z) - jit(x, z) * 0.5, 6);
      to(t, R(240, 278, 360, 292), 0, t.waterLevel - 2.2, 3);
      add(t, L([328, 96], [328, 140], [316, 200], [314, 272]), 2.6, 2.4, 0.4);
      pave(t, R(214, 30, 326, 150), 0, 0.16); pave(t, L([220, 80], [324, 80]), 5, 0.5); pave(t, L([240, 40], [322, 106]), 5, 0.5); pave(t, R(230, 108, 322, 148), 0, 0.45);
      for (const x of [130, 160, 190, 220]) pave(t, L([x, 160], [x, 242]), 3);
      for (const z of [160, 188, 214, 242]) pave(t, L([130, z], [222, z]), 3);
      pave(t, L([60, 300], [100, 262], [130, 242]), 3); pave(t, L([160, 160], [176, 130], [236, 120]), 3); pave(t, L([222, 214], [300, 214], [310, 190], [318, 150], [300, 132]), 3);
      pave(t, R(232, 266, 330, 276), 0, 0.45);
    },
    props: [...block(134, 163, 156, 185, ['apartment', 'shop']), ...block(164, 163, 186, 185, ['shop', 'apartment']), ...block(194, 163, 216, 185, ['hall', 'house']),
      ...block(134, 191, 156, 211, ['house', 'apartment']), ...block(164, 191, 186, 211, ['apartment', 'hall']), ...block(194, 191, 216, 211, ['shop', 'house']),
      ...block(134, 217, 156, 239, ['shop', 'house']), ...block(164, 217, 186, 239, ['house', 'shop']),
      ...walls('hall', 196, 218, 222, 240, 'w', 1, 10), ...walls('hall', 124, 132, 156, 154, 's', 1, 10), ...walls('hall', 284, 184, 312, 206, 'n', 1, 10),
      ...run('warehouse', [272, 140], [322, 140]), ...run('warehouse', [244, 262], [318, 262]), ...hamlet(92, 250, 4), ...hamlet(250, 300, 3)] }),

  def({ id: 'm_saltroad', name: 'The Salt Road', desc: 'A dead-flat salt lake ringed by caravan oases and a Lantern toll fort.', size: 352, biome: 'desert', daynight: 'day', fill: 0.2,
    slots: [[40, 176], [310, 40]], points: [['rig', 176, 176], ['supply', 110, 240], ['supply', 250, 280]],
    sculpt(t) {
      damp(t);
      to(t, O(176, 176), 58, 5.6, 10); to(t, O(176, 176), 13, 6.8, 5);
      pave(t, O(176, 176), 58, 0.16);
      add(t, O(176, 14), 34, 8, 0.7);
      to(t, L([204, 62], [190, 34]), 3.5, along([[204, 62], [190, 34]], 8, 15.5), 3);
      const ring: P[] = [[176, 70], [245, 95], [290, 176], [250, 262], [176, 290], [110, 262], [82, 190], [100, 120], [135, 82], [176, 70]];
      pave(t, L(...ring), 3.2, 0.4); pave(t, L([40, 176], [82, 190]), 3, 0.4); pave(t, L([310, 40], [245, 95]), 3, 0.4); pave(t, L([176, 70], [204, 62], [190, 34]), 2.6, 0.4);
      for (const [x, z] of [[154, 60], [306, 154], [198, 304], [86, 104]] as P[]) { to(t, O(x, z), 18, t.waterLevel + 1.9, 10); to(t, O(x, z), 5, t.waterLevel - 1.4, 3); }
    },
    props: [...walls('hall', 156, 6, 196, 32, 's', 1, 10), ['hall', 176, 18],
      ...hamlet(188, 82, 5, 14), ...hamlet(282, 190, 5, 14), ...hamlet(160, 296, 5, 14), ...hamlet(110, 118, 5, 14), ...hamlet(232, 106, 3, 10, ['shop'])] }),

  def({ id: 'm_wending', name: 'Wending Dam', desc: 'A reservoir, a dam crest and a dry spillway that floods on the hour.', size: 384, biome: 'temperate', daynight: 'cycle', fill: 0.35,
    slots: [[36, 200], [348, 200], [192, 190], [192, 60]], points: [['plant', 192, 150], ['rig', 130, 150], ['rig', 254, 150], ['supply', 80, 140]],
    // Flood contract: everything outside the spillway bed (3.1) and lake shore sits at ≥ 8, so waterLevel may rise to ~7 for a flood.
    sculpt(t) {
      relief(t, (x, z, v) => { const w = 1 - smooth(166, 172, x + v * 2); return w * (12 + v) + (1 - w) * (9.6 + v * 1.4 + Math.sin(x * 0.04 + z * 0.03) * 0.9); });
      to(t, (x, z) => R(134, 50, 250, 116)(x, z) - 20 - jit(x, z) * 1.3, 0, t.waterLevel - 2.6, 6);
      to(t, U(L([192, -4], [192, 64]), O(192, 66)), 30, 9.4, 5);
      to(t, R(-4, -4, 388, 22), 0, 10, 6);
      const bed = U((x, z) => R(176, 176, 208, 390)(x, z) - 6 - jit(x, z) * 0.4 * smooth(240, 270, z), (x, z) => R(158, 166, 226, 238)(x, z) - 8, (x, z) => R(130, 160, 254, 168)(x, z) - 4);
      to(t, bed, 0, 3.1, 3); pave(t, bed, 1, 0.24);
      to(t, R(120, 144, 264, 156), 0, 10.5, 2); to(t, O(192, 150), 13, 10.5, 2);
      to(t, R(178, 186, 206, 230), 0, 8.6, 2.5);
      to(t, L([192, 156], [192, 188]), 5, along([[192, 156], [192, 188]], 10.5, 8.6), 2);
      to(t, L([192, 228], [192, 256]), 5, along([[192, 228], [192, 256]], 8.6, 3.1), 2);
      for (const z of [262, 336]) { to(t, L([142, z], [172, z]), 5, along([[142, z], [172, z]], 12, 3.1), 2.5); to(t, L([212, z], [240, z]), 5, along([[212, z], [240, z]], 3.1, 9.8), 2.5); }
      pave(t, R(122, 146, 262, 154), 0, 0.42); pave(t, O(192, 150), 11, 0.42); pave(t, L([36, 200], [80, 140], [122, 150]), 3); pave(t, L([262, 150], [300, 170], [348, 200]), 3);
      pave(t, L([192, 154], [192, 230]), 3, 0.4); pave(t, L([192, 4], [192, 40]), 3);
    },
    props: [['tower', 183, 212, 4], ['tower', 201, 210, 4], ...hamlet(192, 52, 4, 20, ['warehouse', 'hall']), ...hamlet(320, 120, 4), ...hamlet(300, 300, 5), ...hamlet(60, 300, 3)] }),

  def({ id: 'm_ironline', name: 'The Iron Line', desc: 'A desert railway: two gorge bridges, a junction town and a mountain cutting.', size: 400, biome: 'desert', daynight: 'night', fill: 0.4,
    slots: [[60, 60], [340, 340]], points: [['rig', 200, 300], ['supply', 60, 120]],
    sculpt(t) {
      damp(t);
      const rail: P[] = [[-10, 322], [80, 300], [140, 240], [200, 230], [260, 160], [320, 120], [410, 98]];
      const ridge: P[] = [[250, 50], [286, 100], [312, 150], [348, 204]];
      each(t, (x, z, k) => { const p = proj(ridge, x, z), e = p.d + jit(x, z) * 1.4 + jit(x * 2.6, z * 2.6) * 0.5; if (e < 38) t.h[k] += (13 + 4 * Math.sin(p.s * 0.07) + jit(z, x) * 0.5) * (1 - smooth(22, 36, e)); });
      to(t, L(...rail), 4.5, 9.6, 6);
      to(t, L([200, 230], [206, 266], [210, 300]), 3.5, 9, 5);
      to(t, L([236, 176], [338, 114]), 5, 9.6, 2);
      for (const g of [[[48, 208], [110, 270], [170, 332]], [[332, -6], [360, 110], [386, 214]]] as P[][]) { const d: D = (x, z) => L(...g)(x, z) + jit(x, z) * 0.4; to(t, d, 11, 5.1, 3.5); pave(t, d, 10, 0.26); }
      for (const [x, z] of [[110, 270], [360, 110]]) to(t, (px, pz) => Math.max(L(...rail)(px, pz), Math.hypot(px - x, pz - z) - 16), 3, 9.6, 1.5);
      pave(t, L(...rail), 4.5, 0.3); pave(t, L(...rail), 2.2, 0.5); pave(t, L([200, 230], [206, 266], [210, 300]), 1.8, 0.5);
      pave(t, L([60, 60], [60, 120], [150, 210], [200, 230]), 2.6, 0.36); pave(t, L([340, 340], [270, 300], [210, 300]), 2.6, 0.36);
    },
    props: [...hamlet(178, 214, 5, 18), ...hamlet(226, 250, 5, 18), ['hall', 214, 216], ...run('warehouse', [276, 318], [276, 360]), ...run('warehouse', [294, 286], [330, 286]), ...hamlet(84, 92, 3)] }),

  def({ id: 'm_arsenal', name: 'The Red Arsenal', desc: 'A walled arsenal in a mountain valley, one switchback road and a fortress terrace.', size: 352, biome: 'temperate', daynight: 'cycle', fill: 0,
    slots: [[176, 320], [280, 60], [310, 220]], points: [['plant', 176, 140], ['rig', 240, 170], ['rig', 90, 260]],
    sculpt(t) {
      const Lo = 7, Up = 17, M = 30;
      relief(t, (x, z, v) => {
        const j = jit(x, z) * 0.6, zb = 244 + 28 * smooth(124, 150, x) + j, edge = Math.min(x, z, 352 - x, 352 - z) + j;
        const pocket = 1 - smooth(34, 40, Math.hypot(x - 310, z - 220));
        const m = Math.max(smooth(198, 203, z) * (1 - smooth(zb - 2, zb + 4, z)), smooth(276, 284, x + j) * smooth(196, 204, z), 1 - smooth(10, 18, edge), (1 - smooth(52, 60, x + j)) * (1 - smooth(122, 130, z - j))) * (1 - pocket);
        const base = Lo + (Up - Lo) * Math.max(1 - smooth(204, 214, z), pocket);
        return base + v + (M + v * 3 + Math.sin(x * 0.11) * Math.cos(z * 0.09) * 2 + jit(x * 1.7, z * 1.7) * 0.6 - base) * m;
      });
      const sw: P[] = [[176, 290], [236, 264], [140, 240], [232, 218], [176, 194]];
      to(t, L(...sw), 4.5, along(sw, Lo, Up), 1.5);
      to(t, O(282, 58), 30, 25, 3); to(t, L([240, 106], [266, 82]), 5, along([[240, 106], [266, 82]], Up, 25), 2);
      to(t, O(20, 36), 5, 25, 1.5); to(t, L([20, 36], [24, 72], [42, 100], [62, 114]), 2.6, 25, 1.5); to(t, L([62, 114], [70, 121]), 2.6, along([[62, 114], [70, 121]], 25, Up), 1.5);
      pave(t, L(...sw), 3); pave(t, L([176, 194], [176, 140]), 3); pave(t, L([250, 120], [240, 106]), 3); pave(t, R(150, 120, 202, 160), 0, 0.42);
    },
    props: [...walls('warehouse', 110, 90, 254, 196, 'swe', 2, 18).filter(([, x, z]) => Math.hypot(x - 240, z - 170) > 14), ...hamlet(94, 124, 4, 10, ['hall', 'warehouse']),
      ...run('hall', [150, 104], [200, 104]), ...hamlet(130, 310, 3), ...hamlet(240, 316, 3)] }),

  def({ id: 'm_heights', name: 'Ashford Heights', desc: 'The Ashford valley again: a hilltop base, the old bridge, a ford and a ridge path.', size: 320, biome: 'temperate', daynight: 'cycle', fill: 0.8,
    slots: [[90, 160], [260, 160]], points: [['rig', 200, 90], ['rig', 200, 240], ['supply', 60, 230]],
    sculpt(t) {
      damp(t);
      add(t, L([104, 304], [164, 284], [236, 268]), 16, 3.5, 0.15);
      to(t, O(80, 166), 44, 15, 6);
      for (const r of [[[88, 118], [90, 86]], [[120, 162], [146, 160]], [[76, 206], [68, 236]]] as P[][]) to(t, L(...r), 5, along(r, 15, 7.2), 3);
      add(t, O(280, 110), 22, 4, 0.4);
      const wl = t.waterLevel, h = (p: P) => t.heightAt(...p);
      to(t, L([160, -10], [156, 60], [162, 120], [160, 160], [154, 220], [164, 282], [160, 330]), 9, wl - 1.3, 7);
      for (const [a, b, low, hw, flat] of [[[128, 160], [192, 160], 4, 4.5, 14], [[130, 60], [182, 60], wl + 0.7, 6, 8], [[138, 290], [190, 276], wl + 0.7, 5, 8]] as [P, P, number, number, number][]) to(t, L(a, b), hw, span(a, b, low, h(a), h(b), flat), 2.5);
      pave(t, L([90, 160], [130, 160], [260, 160]), 3.2); pave(t, L([164, 282], [110, 302]), 1.6, 0.3); pave(t, L([164, 282], [230, 268]), 1.6, 0.3); pave(t, L([90, 86], [156, 60], [200, 90]), 2.4, 0.36);
    },
    props: [...hamlet(236, 120, 5), ...hamlet(232, 206, 5), ...hamlet(300, 220, 4), ...hamlet(36, 120, 3)] }),

  def({ id: 'm_corvo', name: 'Corvo Point', desc: 'A rocky headland: fishing village, walled harbour, lighthouse keep and a cliff path.', size: 352, biome: 'temperate', daynight: 'night', fill: 0.15,
    slots: [[60, 280], [300, 100], [240, 220]], points: [['rig', 150, 200], ['plant', 240, 200]],
    sculpt(t) {
      relief(t, (x, z, v) => 10.5 + v * 1.4);
      to(t, U((x, z) => L([100, 56], [170, 48], [246, 50])(x, z) - 28 - jit(x, z) * 0.5, R(232, 30, 262, 86)), 0, 20, 3);
      to(t, L([91, 92], [99, 82]), 1.8, along([[91, 92], [99, 82]], 10.6, 20), 1.5); to(t, L([262, 70], [272, 78]), 1.8, along([[262, 70], [272, 78]], 20, 10.6), 1.5);
      sea(t, (x, z) => Math.max(x - 328 - jit(x, z), z - 316 - jit(z, x) * 0.8, x > 96 ? 24 - z + jit(x, z) * 0.6 : -1), 5);
      each(t, (x, z, k) => { if (x < 130 && z > 286) { const s = clamp((z - 300 + (x - 20) * 0.06) / 34, 0, 1); t.h[k] = Math.min(t.h[k], 10.5 - s * 11); } });
      to(t, (x, z) => R(256, 214, 360, 238)(x, z) - 4 - jit(x, z) * 0.3, 0, t.waterLevel - 2.4, 3);
      to(t, L([314, 206], [338, 226]), 2.6, t.waterLevel + 1, 1.5);
      pave(t, L([62, 262], [50, 200], [70, 130], [90, 94]), 1.3, 0.3); pave(t, L([99, 84], [150, 64], [240, 58], [262, 70]), 1.3, 0.3);
      pave(t, R(216, 186, 254, 204), 0, 0.42); pave(t, L([60, 280], [150, 200], [230, 226]), 3); pave(t, L([238, 194], [270, 120], [300, 100]), 2.6);
    },
    props: [...run('hall', [254, 84], [254, 112], 2), ...run('hall', [254, 128], [254, 216], 2), ['hall', 270, 136],
      ...walls('hall', 278, 88, 318, 126, 'w', 2, 10), ['tower', 322, 78, 6],
      ...run('hall', [194, 178], [194, 212]), ...run('hall', [194, 228], [194, 262]), ...run('hall', [198, 176], [222, 176]), ...run('hall', [236, 176], [250, 176]),
      ...hamlet(100, 250, 5, 18, ['house', 'house', 'shop']), ...hamlet(36, 236, 3, 10, ['house'])] }),

  def({ id: 'm_marrow', name: 'Marrow Rock', desc: 'The Lantern\'s fortress island: three beaches, a crag keep and a sea-cave vault.', size: 400, biome: 'temperate', daynight: 'cycle', fill: 0.25,
    slots: [[40, 200], [200, 370], [350, 60], [200, 200], [290, 170]], points: [['plant', 200, 230], ['rig', 90, 90], ['rig', 330, 300], ['rig', 80, 330]],
    sculpt(t) {
      relief(t, (x, z, v) => 11 + v * 1.4);
      sea(t, (x, z) => Math.min(Math.hypot(x - 200, z - 200) - 158 - jit(x, z) * 0.7, Math.hypot(x - 90, z - 90) - 34, Math.hypot(x - 330, z - 300) - 34, Math.hypot(x - 80, z - 330) - 34), 5);
      const coves: [P, P][] = [[[40, 200], [108, 200]], [[200, 370], [200, 300]], [[350, 60], [294, 112]]];
      for (const [[cx, cz], to2] of coves) {
        each(t, (x, z, k) => { const d = Math.hypot(x - cx, z - cz); if (d < 60 && t.h[k] < 4) t.h[k] = Math.max(t.h[k], 4 - (d - 40) * 0.3); });
        to(t, (x, z) => Math.hypot(x - cx, z - cz) + jit(x, z) * 0.5, 40, 4, 3); pave(t, (x, z) => Math.hypot(x - cx, z - cz) + jit(x, z) * 0.5, 44, 0.22);
        const dir: P = [to2[0] - cx, to2[1] - cz], l = Math.hypot(...dir), a: P = [cx + dir[0] / l * 30, cz + dir[1] / l * 30];
        to(t, L(a, to2), 5.5, along([a, to2], 4, 11), 2.5);
      }
      to(t, O(200, 200), 30, 25, 5);
      to(t, L([266, 200], [226, 200]), 5, along([[266, 200], [226, 200]], 11, 25), 2.5);
      to(t, O(200, 234), 8, 16, 2.5); to(t, L([200, 272], [200, 244]), 2, along([[200, 272], [200, 244]], 11, 16), 1.5);
      pave(t, L([108, 200], [160, 220], [200, 272]), 2.6, 0.36); pave(t, L([200, 300], [200, 272]), 2.6, 0.36); pave(t, L([294, 112], [266, 200], [290, 170]), 2.6, 0.36);
    },
    props: [...walls('hall', 182, 182, 218, 218, 'e', 2, 10), ...hamlet(286, 150, 4, 16, ['warehouse', 'hall']), ...hamlet(120, 120, 3), ...hamlet(290, 260, 3), ...hamlet(130, 300, 3)] }),
];
for (const m of CAMPAIGN_MAPS2) if (!MAPS.some((x) => x.id === m.id)) MAPS.push(m);
