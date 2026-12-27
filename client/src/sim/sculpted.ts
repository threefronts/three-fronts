import type { PointKind } from './config';
import { baseSupply, type MapDef, type Prop } from './maps';
import { clamp, smooth } from './rng';
import type { Terrain } from './terrain';
import { ASHFORD, ASHFORD_BRIDGE, ASHFORD_RIVER, ASHFORD_ROADS, ASHFORD_TRACK } from './ashford';

type P = [number, number]; type Sh = { d: (x: number, z: number) => number; b: number[] }; type H = number | ((x: number, z: number) => number);
const seg = (x: number, z: number, [ax, az]: P, [bx, bz]: P) => { const dx = bx - ax, dz = bz - az, k = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - ax - dx * k, z - az - dz * k); };
const R = (x0: number, z0: number, x1: number, z1: number): Sh => ({ d: (x, z) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)), b: [x0, z0, x1, z1] });
const O = ([cx, cz]: P, r = 0): Sh => ({ d: (x, z) => Math.hypot(x - cx, z - cz) - r, b: [cx - r, cz - r, cx + r, cz + r] });
const L = (a: P, b: P, r = 0): Sh => ({ d: (x, z) => seg(x, z, a, b) - r, b: [Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r] });
const over = (t: Terrain, s: Sh, m: number, fn: (k: number, e: number, x: number, z: number) => void) => {
  const N = t.n, [x0, z0, x1, z1] = s.b;
  for (let j = Math.max(0, Math.floor(z0 - m)); j <= Math.min(N - 1, Math.ceil(z1 + m)); j++) for (let i = Math.max(0, Math.floor(x0 - m)); i <= Math.min(N - 1, Math.ceil(x1 + m)); i++) { const e = s.d(i, j); if (e < m) fn(j * N + i, e, i, j); }
};
const to = (t: Terrain, s: Sh, h: H, m = 6) => over(t, s, m, (k, e, x, z) => { t.h[k] += ((typeof h === 'number' ? h : h(x, z)) - t.h[k]) * (1 - smooth(0, m, e)); });
const add = (t: Terrain, s: Sh, dh: number, m: number) => over(t, s, m, (k, e) => { t.h[k] += dh * (1 - smooth(0, m, e)); });
const pave = (t: Terrain, s: Sh, v: number) => over(t, s, 0.01, (k) => { if (t.paved[k] < v) t.paved[k] = v; });
const rubble = (t: Terrain, s: Sh, v = 0.55) => over(t, s, 6, (k, e) => { t.rubble[k] = Math.max(t.rubble[k], v * (1 - smooth(0, 6, e))); });
const clearTrees = (t: Terrain, s: Sh, clumps: P[], r = 11) => over(t, s, 0.01, (k, _e, x, z) => { if (t.paved[k] >= TREE_FREE_PAVE) return; const q = (r + jit(x, z) * 0.6) ** 2; if (clumps.every(([cx, cz]) => (x - cx) ** 2 + (z - cz) ** 2 > q)) t.paved[k] = TREE_FREE_PAVE; });
const jit = (x: number, z: number) => Math.sin(x * 0.051 + Math.cos(z * 0.037) * 2) * 5 + Math.sin(z * 0.083 + x * 0.029) * 3;
const relief = (t: Terrain, fn: (x: number, z: number, v: number) => number) => { const N = t.n; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; t.h[k] = fn(i, j, clamp((t.h[k] - 11) * 0.12, -SEED_RANGE, SEED_RANGE) * SEED_TEXTURE); } };
const pol = (c: number, r: number, a: number): P => [c + Math.cos(a) * r, c + Math.sin(a) * r];
const rnd = ([x, z]: P): P => [Math.round(x), Math.round(z)];
const SEED_RANGE = 1.2, SEED_TEXTURE = 1.5, TREE_FREE_PAVE = 0.152;
const H0 = 8, TAU = Math.PI * 2;
const edge = (S: number, x: number, z: number) => (1 - smooth(0, 10, Math.min(x, z, S - x, S - z))) * 6;
const ridge = (t: Terrain, a: P, b: P, dh = 2.6) => add(t, L(a, b), dh, 9);
const boulders = (t: Terrain, c: P, n = 6, r = 8) => { add(t, O(c, r), 1.2, 7); for (let i = 0; i < n; i++) { const [x, z] = pol(0, i ? r * (0.6 + 0.4 * (i % 2)) : 0, i * TAU / (n - 1)); add(t, O([c[0] + x, c[1] + z], 1.3), 3.2, 2.4); } };
const pond = (t: Terrain, c: P, r = 5) => to(t, O(c, r), t.waterLevel - 1.2, 7);

const def = (m: MapDef): MapDef => ({
  ...m, fill: 0,
  sculpt(t) {
    m.sculpt!(t);
    for (const s of m.slots) to(t, O(s, 46), H0, 34);
    for (const p of [...m.points.map(([, x, z]) => [x, z] as P), ...m.slots.map((_, i) => baseSupply(m, i))]) to(t, O(p, 9), Math.max(t.heightAt(p[0], p[1]), t.waterLevel + 1.6), 12);
  },
});

const A6 = Array.from({ length: 6 }, (_, j) => -Math.PI / 2 + j * Math.PI / 3), A8 = Array.from({ length: 8 }, (_, j) => -Math.PI / 2 + j * Math.PI / 4), A4 = [0, 1, 2, 3].map((k) => Math.PI / 4 + k * Math.PI / 2);
const ruin = (c: P, a: number, pool: Prop[0][] = ['house', 'shop', 'house'], fl = 1): Prop[] => pool.map((ty, i) => { const [x, z] = pol(0, 11, a + i * TAU / pool.length); return [ty, c[0] + x, c[1] + z, fl, i % 2 === 1] as Prop; });

export const SCULPTED_MAPS: MapDef[] = [
  def({ id: 'plain6', name: 'Broken Plain', desc: 'Six bases around a vast open desert plain. Rigs, a power plant and ruined outposts pull every army into the middle.', size: 640, maxPlayers: 6, biome: 'desert',
    slots: [0, 3, 1, 4, 2, 5].map((j) => rnd(pol(320, 240, A6[j]))),
    points: [['plant', 320, 320], ...A6.flatMap((a) => [['rig', ...rnd(pol(320, 82, a + Math.PI / 6))], ['supply', ...rnd(pol(320, 226, a + Math.PI / 6))]] as [PointKind, number, number][])],
    sculpt(t) {
      relief(t, (x, z, v) => { const rc = Math.hypot(x - 320, z - 320); return H0 + v + 9 * smooth(300, 352, rc + jit(x, z) * 1.6) + 1.8 * (1 - smooth(10, 60, rc)) + edge(640, x, z); });
      for (const a of A6) {
        const b = a + Math.PI / 6;
        ridge(t, pol(320, 172, a - 0.11), pol(320, 172, a + 0.11));
        for (const s of [-1, 1]) { boulders(t, pol(320, 138, a + s * 0.21)); ridge(t, pol(320, 128, b + s * 0.14), pol(320, 150, b + s * 0.2), 2); }
        pond(t, pol(320, 176, b)); rubble(t, O(pol(320, 112, b), 12));
      }
      rubble(t, O([320, 320], 26), 0.35);
    },
    props: A6.flatMap((a) => [['tower', ...pol(320, 36, a), 3] as Prop, ...ruin(pol(320, 112, a + Math.PI / 6), a)]) }),

  def({ id: 'crown', name: 'Crown Plateau', desc: 'Eight commanders ring a cliff-walled plateau. Eight ramps climb to the power plant; rigs and villages sit between neighbours.', size: 720, maxPlayers: 8, biome: 'temperate',
    slots: [0, 4, 2, 6, 1, 5, 3, 7].map((j) => rnd(pol(360, 285, A8[j]))),
    points: [['plant', 360, 360], ...A8.flatMap((a) => [['rig', ...rnd(pol(360, 128, a + Math.PI / 8))], ['supply', ...rnd(pol(360, 245, a + Math.PI / 8))]] as [PointKind, number, number][])],
    sculpt(t) {
      relief(t, (x, z, v) => {
        const rc = Math.hypot(x - 360, z - 360), q = (((Math.atan2(z - 360, x - 360) + Math.PI / 2) % (Math.PI / 4)) + Math.PI / 4) % (Math.PI / 4), ramp = 1 - smooth(0.1, 0.17, Math.min(q, Math.PI / 4 - q));
        return H0 + v + 7 * (1 - smooth(92 - ramp * 40, 108 + ramp * 30, rc)) + 9 * smooth(350, 385, rc) + edge(720, x, z);
      });
      for (const a of A8) { const b = a + Math.PI / 8; for (const s of [-1, 1]) { boulders(t, pol(360, 196, b + s * 0.13), 5, 7); ridge(t, pol(360, 212, a + s * 0.08), pol(360, 212, a + s * 0.24)); } }
      rubble(t, O([360, 360], 30), 0.35);
    },
    props: [...A4.map((a) => ['hall', ...pol(360, 44, a), 2] as Prop), ...A8.flatMap((a) => ruin(pol(360, 190, a + Math.PI / 8), a))] }),

  def({ id: 'anvil', name: 'Anvil Basin', desc: 'Four corners around a great crater. Only four gates lead down to the rigs; infantry can climb the rim.', size: 560, maxPlayers: 4, biome: 'desert',
    slots: [[80, 80], [480, 480], [80, 480], [480, 80]],
    points: [['plant', 280, 280], ...[0, 1, 2, 3].flatMap((k) => [['rig', ...rnd(pol(280, 42, k * Math.PI / 2))], ['supply', ...rnd(pol(280, 196, k * Math.PI / 2))]] as [PointKind, number, number][])],
    sculpt(t) {
      relief(t, (x, z, v) => { const rc = Math.hypot(x - 280, z - 280); return H0 + v * (rc > 130 ? 1 : 0.4) - 2 * (1 - smooth(70, 72, rc)) + 9 * smooth(72, 92, rc) * (1 - smooth(108, 126, rc)) + edge(560, x, z); });
      for (const a of A4) {
        const g = (p: P) => H0 - 2 + 2 * smooth(60, 140, Math.hypot(p[0] - 280, p[1] - 280));
        to(t, L(pol(280, 56, a), pol(280, 146, a), 7), (x, z) => g([x, z]), 5);
        ridge(t, pol(280, 168, a - 0.13), pol(280, 168, a + 0.13));
        for (const s of [-1, 1]) boulders(t, pol(280, 182, a + s * 0.32));
        rubble(t, O(pol(280, 232, a + Math.PI / 4), 14));
      }
      rubble(t, O([280, 280], 24), 0.3);
    },
    props: [...A4.map((a) => ['tower', ...pol(280, 24, a), 2] as Prop), ...[0, 1, 2, 3].flatMap((k) => ruin(pol(280, 236, k * Math.PI / 2), k * Math.PI / 2, ['house', 'hall', 'house'], 2))] }),

  def({ id: 'meadow', name: 'Long Meadow', desc: 'A 1v1 duel across a wide meadow. Three rigs in the open middle, woods and depots on both flanks.', size: 448, maxPlayers: 2, biome: 'temperate',
    slots: [[224, 70], [224, 378]],
    points: [['rig', 224, 224], ['rig', 146, 224], ['rig', 302, 224], ['supply', 62, 224], ['supply', 386, 224]],
    sculpt(t) {
      relief(t, (x, z, v) => { const dx = Math.abs(x - 224), dz = Math.abs(z - 224), f = smooth(100, 140, dx); return H0 + v + f * (2.2 + 0.8 * Math.sin(dz * 0.04 + dx * 0.015)) + edge(448, x, z); });
      for (const z of [166, 282]) { ridge(t, [162, z], [200, z]); ridge(t, [248, z], [286, z]); boulders(t, [224, z], 5, 7); }
      for (const [x, z] of [[120, 150], [328, 150], [120, 298], [328, 298]] as P[]) boulders(t, [x, z], 5, 7);
      rubble(t, O([224, 224], 30), 0.3);
      clearTrees(t, R(118, 16, 330, 432), [[174, 129], [274, 129], [174, 319], [274, 319], [129, 184], [319, 184], [129, 264], [319, 264]]);
    },
    props: [['hall', 224, 194, 2], ['hall', 224, 254, 2], ...([[184, 196], [264, 252], [184, 252], [264, 196]] as P[]).map(([x, z]) => ['house', x, z, 1] as Prop),
      ...([[84, 196], [364, 252], [84, 252], [364, 196]] as P[]).map(([x, z]) => ['house', x, z] as Prop)] }),

  def({ id: 'crossfire', name: 'Crossfire Steppe', desc: '2v2 on open grass. A river cuts only the outer flanks (one ford each); the dry centre holds a ruined town.', size: 512, maxPlayers: 4, biome: 'temperate', streams: [[[256, -20], [256, 140]], [[256, 372], [256, 532]]],
    slots: [[72, 96], [440, 416], [72, 416], [440, 96]],
    points: [['plant', 256, 256], ['rig', 256, 182], ['rig', 256, 330], ['rig', 172, 256], ['rig', 340, 256], ['supply', 204, 60], ['supply', 308, 60], ['supply', 204, 452], ['supply', 308, 452]],
    sculpt(t) {
      relief(t, (x, z, v) => H0 + v + edge(512, x, z));
      for (const [a, b, f] of [[[256, -20], [256, 140], 70], [[256, 372], [256, 532], 442]] as [P, P, number][]) { to(t, L(a, b, 7), t.waterLevel - 1.2, 7); to(t, O([256, f], 14), t.waterLevel + 0.6, 16); }
      for (const s of [-1, 1]) for (const q of [-1, 1]) { ridge(t, [256 + s * 58, 256 + q * 34], [256 + s * 58, 256 + q * 78]); boulders(t, [256 + s * 110, 256 + q * 70]); }
      pave(t, L([206, 256], [306, 256], 2.6), 0.42); pave(t, L([256, 206], [256, 306], 2.6), 0.42); pave(t, O([256, 256], 13), 0.42); rubble(t, O([256, 256], 44), 0.35);
      for (const s of [[72, 96], [440, 416], [72, 416], [440, 96]] as P[]) { pave(t, L(s, [s[0] < 256 ? 206 : 306, 256], 1.4), 0.3); pave(t, L(s, [s[0] < 256 ? 204 : 308, s[1] < 256 ? 60 : 452], 1.4), 0.3); }
      clearTrees(t, R(0, 0, 512, 512), [[0, 0], [1, 0], [0, 1], [1, 1]].flatMap(([a, b]) => ([[226, 24], [228, 122], [186, 150], [104, 196], [130, 250]] as P[]).map(([x, z]) => [a ? 512 - x : x, b ? 512 - z : z] as P)), 12);
    },
    props: ([[1, 1], [-1, 1], [1, -1], [-1, -1]] as P[]).flatMap(([s, q]) => [['hall', 256 + s * 26, 256 + q * 26, 2] as Prop, ['house', 256 + s * 46, 256 + q * 20, 1] as Prop, ['shop', 256 + s * 20,256 + q * 46, 1] as Prop, ['house', 256 + s * 44, 256 + q * 44, 1, true] as Prop]) }),
  { id: 'ashford', name: 'Ashford Crossing', desc: 'A river valley with one road bridge and a village at the crossroads.', size: 448, maxPlayers: 3, biome: 'temperate', hidden: true, fill: 0, streams: [ASHFORD_RIVER],
    slots: [[40, 40], [408, 408], [40, 40]], points: [], bridges: [ASHFORD_BRIDGE],
    sculpt(t) {
      relief(t, (x, z, v) => { const r = Math.min(...ASHFORD_RIVER.slice(1).map((b, k) => seg(x, z, ASHFORD_RIVER[k], b))); return 8.5 + v + 3.5 * smooth(30, 150, r) * (0.6 + 0.4 * Math.sin(x * 0.023 + 1.3) * Math.cos(z * 0.019)) + edge(448, x, z); });
      ASHFORD_RIVER.slice(1).forEach((b, k) => to(t, L(ASHFORD_RIVER[k], b, 8), t.waterLevel - 1.6, 9));
      for (const [c, r] of [[ASHFORD.station, 26], [ASHFORD.farm, 16], [ASHFORD.camp, 18], [ASHFORD.home, 20]] as [P, number][]) to(t, O(c, r), t.heightAt(...c), 12);
      ridge(t, [300, 330], [360, 390], 3); ridge(t, [110, 380], [60, 430], 3); boulders(t, [150, 260], 5, 7); boulders(t, [330, 170], 5, 7);
      for (const r of ASHFORD_ROADS) r.slice(1).forEach((b, k) => road(t, r[k], b, 2.4));
      ASHFORD_TRACK.slice(1).forEach((b, k) => road(t, ASHFORD_TRACK[k], b, 1.3, 0.3));
      pave(t, O(ASHFORD.station, 12), 0.42);
      clearTrees(t, R(0, 0, 448, 448), [[56, 268], [44, 330], [104, 330], [96, 250], [20, 230], [290, 120], [340, 120], [380, 180], [400, 330], [340, 400], [200, 420], [150, 360], [40, 120], [180, 40], [250, 140]], 14);
    },
    props: [['tower', 244, 196, 3], ['house', 232, 216, 2], ['house', 184, 206, 1, true], ['house', 232, 252, 2], ['house', 178, 252, 1], ['shop', 258, 236, 1, true], ['house', 196, 188, 2],
      ['house', 76, 300, 2], ['shop', 92, 314, 1], ['house', 322, 282, 1], ['shop', 336, 266, 1, true], ['warehouse', 352, 210, 2], ['house', 96, 66, 1], ['shop', 66, 92, 1, true]] },

];

const road = (t: Terrain, a: P, b: P, w = 2.2, v = 0.42) => over(t, L(a, b, w), 0.01, (k) => { if (t.h[k] > t.waterLevel + 0.5 && t.paved[k] < v) t.paved[k] = v; });
const isDry = (t: Terrain, a: P, b: P) => Array.from({ length: 101 }, (_, i) => i / 100).every((k) => {
  const x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k;
  return [[4, 0], [-4, 0], [0, 4], [0, -4]].every(([u, v]) => t.heightAt(x + u, z + v) > t.waterLevel);
});
// bends around lakes; draws nothing rather than a road into the water
const dryRoad = (t: Terrain, a: P, b: P, w: number, v: number) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
  for (const o of [0, 24, -24, 48, -48, 72, -72]) {
    const m: P = [(a[0] + b[0]) / 2 - dz / l * o, (a[1] + b[1]) / 2 + dx / l * o];
    if (isDry(t, a, m) && isDry(t, m, b)) { road(t, a, m, w, v); road(t, m, b, w, v); return; }
  }
};
const causeway = (t: Terrain, a: P, b: P, span: number) => {
  const hi = (t.heightAt(...a) + t.heightAt(...b)) / 2, lo = t.waterLevel + 0.9, m: P = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], half = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2;
  to(t, L(a, b, 4), (x, z) => lo + (hi - lo) * smooth(span, half, Math.hypot(x - m[0], z - m[1])), 7); road(t, a, b, 2.6);
};

// each respects the map's mirror symmetry so no slot gains from it
export const LANDMARKS: Record<string, Pick<MapDef, 'landmark' | 'props' | 'causeways'>> = {
  ridge: { landmark(t) {
    for (const [a, b] of [[24, 100], [284, 360]]) { add(t, L([a, 384 - a], [b, 384 - b]), 6.5, 16); }
    for (const [a, b] of [[104, 118], [146, 160], [224, 238], [266, 280]]) ridge(t, [a, 384 - a], [b, 384 - b], 2.4);
  } },
  valley: { landmark(t) {
    const c: P = [216, 216];
    for (const s of [[68, 68], [364, 364], [68, 364], [364, 68]] as P[]) dryRoad(t, s, c, 1.6, 0.3);
    over(t, O(c, 30), 3, (k, e) => { if (e > -3 && t.paved[k] < 0.3) t.paved[k] = 0.3; });
  }, props: ([[1, 0], [-1, 0], [0, 1], [0, -1]] as P[]).map(([a, b]) => ['hall', 216 + a * 44 + b * 14, 216 + b * 44 - a * 14, 2] as Prop) },
  highlands: { landmark(t) {
    pave(t, O([216, 216], 20), 0.42); rubble(t, O([216, 216], 70), 0.25);
  }, props: ([[1, 0], [-1, 0], [0, 1], [0, -1]] as P[]).map(([a, b]) => ['tower', 216 + a * 64, 216 + b * 64, 4] as Prop) },
  fordland: { causeways: [[[140, 192], [262, 192]]], landmark(t) {
    causeway(t, [140, 192], [262, 192], 24); road(t, [126, 192], [276, 192], 2.2);
  }, props: [['house', 160, 172], ['shop', 160, 212, 1], ['house', 242, 212], ['shop', 242, 172, 1], ['hall', 140, 160, 2], ['hall', 244, 224, 2]] },
  steppe: { causeways: [[[290, 340], [424, 340]]], landmark(t) {
    road(t, [24, 340], [656, 340], 2.8); causeway(t, [290, 340], [424, 340], 26);
    for (const x of [140, 540]) for (const z of [300, 380]) boulders(t, [x, z], 5, 7);
  } },
  dunes: { landmark(t) {
    for (const c of [[240, 240], [416, 240], [240, 416], [416, 416]] as P[]) { to(t, O(c, 16), t.waterLevel + 1.4, 26); pond(t, c, 8); }
  } },
};
