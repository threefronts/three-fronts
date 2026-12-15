import { smooth } from './rng';
import type { Terrain } from './terrain';
import type { World } from './world';

type P = [number, number];
// gap: the stretch of a→b (as fractions) that spans water; only that part falls when the bridge is blown.
export interface BridgeDef { a: P; b: P; hw: number; gap: [number, number] }
export interface Bridge extends BridgeDef { deck: number; down: boolean }

const MIN_ABOVE_WATER = 3.2, BED_BELOW_WATER = 1.6, BLASTS = 7;

export const bridgePoint = (br: BridgeDef, k: number): P => [br.a[0] + (br.b[0] - br.a[0]) * k, br.a[1] + (br.b[1] - br.a[1]) * k];
const ends = (t: Terrain, br: BridgeDef) => [t.heightAt(...br.a), t.heightAt(...br.b)].map((h) => Math.max(h, t.waterLevel + MIN_ABOVE_WATER));
export const deckHeight = (t: Terrain, br: BridgeDef) => { const [ha, hb] = ends(t, br); return (ha + hb) / 2; };

function along(br: BridgeDef, x: number, z: number) {
  const dx = br.b[0] - br.a[0], dz = br.b[1] - br.a[1], l2 = dx * dx + dz * dz, k = ((x - br.a[0]) * dx + (z - br.a[1]) * dz) / l2;
  return { k, d: Math.abs((x - br.a[0]) * dz - (z - br.a[1]) * dx) / Math.sqrt(l2) };
}

function each(t: Terrain, br: BridgeDef, m: number, fn: (k: number, idx: number, kk: number) => void) {
  const N = t.n, x0 = Math.max(0, Math.floor(Math.min(br.a[0], br.b[0]) - br.hw - m)), x1 = Math.min(N - 1, Math.ceil(Math.max(br.a[0], br.b[0]) + br.hw + m));
  const z0 = Math.max(0, Math.floor(Math.min(br.a[1], br.b[1]) - br.hw - m)), z1 = Math.min(N - 1, Math.ceil(Math.max(br.a[1], br.b[1]) + br.hw + m));
  for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const { k, d } = along(br, i, j); if (k >= 0 && k <= 1 && d <= br.hw + m) fn(1 - smooth(br.hw, br.hw + m, d), j * N + i, k); }
  t.markDirty(x0, z0, x1, z1);
}

export function carveBridge(t: Terrain, br: BridgeDef) {
  const [ha, hb] = ends(t, br);
  each(t, br, 1.2, (e, idx, k) => { t.h[idx] += (ha + (hb - ha) * k - t.h[idx]) * e; if (e > 0.5) t.paved[idx] = Math.max(t.paved[idx], 0.42); });
}

function lower(t: Terrain, br: BridgeDef) {
  const bed = t.waterLevel - BED_BELOW_WATER;
  each(t, br, 1.6, (e, idx, k) => { if (k >= br.gap[0] && k <= br.gap[1]) { t.h[idx] += (bed - t.h[idx]) * e; t.paved[idx] = 0; } });
}

export function dropBridge(w: World, i: number) {
  const br = w.bridges[i]; if (!br || br.down) return;
  br.down = true; lower(w.terrain, br); w.navDirty = true; w.nav.rebuild();
}

export function blowBridge(w: World, i: number, by = -1) {
  const br = w.bridges[i]; if (!br || br.down) return;
  for (let n = 0; n < BLASTS; n++) {
    const k = br.gap[0] + (br.gap[1] - br.gap[0]) * (n + 0.5) / BLASTS, [x, z] = bridgePoint(br, k);
    w.emit({ t: 'expl', x, y: br.deck, z, r: 7, w: 'bomb' });
  }
  for (const u of w.units) {
    if (!u.alive || u.ride || u.garrison || u.kind === 'chinook' || u.kind === 'heli') continue;
    const { k, d } = along(br, u.x, u.z);
    if (k >= br.gap[0] - 0.04 && k <= br.gap[1] + 0.04 && d <= br.hw + 1.5) w.killUnit(u, by);
  }
  br.down = true; lower(w.terrain, br); w.navDirty = true; w.nav.rebuild();
  w.emit({ t: 'bridge', i, x: bridgePoint(br, 0.5)[0], z: bridgePoint(br, 0.5)[1] });
}
