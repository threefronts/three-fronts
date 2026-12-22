import { isInf, type UnitKind } from './config';
import type { Unit } from './entities';
import type { World } from './world';

type Size = [length: number, width: number];
// ground footprint of each vehicle as drawn (model extent × its scale in render/worldView.ts), without barrels and antennas
const COMMON: Partial<Record<UnitKind, Size>> = { builder: [3.9, 2.4], truck: [4.9, 1.7], jeep: [3.7, 1.9] };
const HULLS: Record<string, Partial<Record<UnitKind, Size>>> = {
  aegis: { tank: [6.1, 2.6], howitzer: [4.1, 2.3], aa: [3.9, 2.5], apc: [4.8, 1.9], ironside: [5.3, 3.4], titan: [6.1, 3.9] },
  dominion: { tank: [5.6, 3], howitzer: [6.3, 2.1], aa: [5.2, 2.6], apc: [5.9, 2.5], jeep: [3.4, 1.8], hunter: [4.9, 2.7], dragon: [6.1, 3.7] },
  militia: { tank: [3.5, 1.9], howitzer: [5.6, 1.4], aa: [4, 2.1], apc: [4.2, 1.5], jeep: [3.7, 1.5], vbied: [3.3, 1.4] },
};
const INF_R = 1.3, GAP = 0.15;
export const HULL_REACH = 3.3;

export const hullSize = (faction: string, kind: UnitKind): Size | undefined => HULLS[faction]?.[kind] ?? COMMON[kind] ?? HULLS.aegis[kind];

// a capsule: every point within r of the spine, which runs h ahead of and behind the centre
export function hullOf(w: World, u: Unit): { h: number; r: number } {
  if (isInf(u.kind)) return { h: 0, r: INF_R };
  const s = hullSize(w.players[u.owner]?.faction ?? 'aegis', u.kind);
  return s ? { h: (s[0] - s[1]) / 2, r: s[1] / 2 + GAP } : { h: 0, r: w.def(u.owner, u.kind).size * 0.75 };
}

const lim = (v: number, h: number) => Math.max(-h, Math.min(h, v));

// shortest vector from b's spine to a's spine; points are centre + heading × t with |t| ≤ h
export function spineGap(a: Unit, ha: number, b: Unit, hb: number): [number, number] {
  const ax = Math.cos(a.heading), az = Math.sin(a.heading), bx = Math.cos(b.heading), bz = Math.sin(b.heading);
  const rx = a.x - b.x, rz = a.z - b.z, k = ax * bx + az * bz, d = ax * rx + az * rz, e = bx * rx + bz * rz, den = 1 - k * k;
  let s = den > 1e-4 ? lim((k * e - d) / den, ha) : lim(-d, ha);
  const t = lim(k * s + e, hb); s = lim(k * t - d, ha);
  return [rx + ax * s - bx * t, rz + az * s - bz * t];
}

export function pointGap(u: Unit, h: number, x: number, z: number): [number, number] {
  const c = Math.cos(u.heading), s = Math.sin(u.heading), t = lim((x - u.x) * c + (z - u.z) * s, h);
  return [x - u.x - c * t, z - u.z - s * t];
}

// free ground between two hulls, negative when they overlap
export function hullGap(w: World, a: Unit, b: Unit) {
  const A = hullOf(w, a), B = hullOf(w, b);
  return Math.hypot(...spineGap(a, A.h, b, B.h)) - A.r - B.r;
}
