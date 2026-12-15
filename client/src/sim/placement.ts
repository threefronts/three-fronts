import { B } from './config';
import type { Terrain } from './terrain';

export interface Rect { x0: number; z0: number; x1: number; z1: number; cx?: number; cz?: number; hw?: number; hd?: number; yaw?: number }
export interface PlaceEnv { terrain: Terrain; rects: Rect[]; points: { x: number; z: number; r: number }[]; gap: number }
export interface PlaceResult { ok: boolean; gx: number; gz: number; cx: number; cz: number; yaw: number; reason: string }

export const NOT_SEEN = 'Must be in sight of your units';
export const inSight = (see: (x: number, z: number) => boolean, cx: number, cz: number, w: number, d: number) => [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].every(([i, j]) => see(cx + i * w * B / 2, cz + j * d * B / 2));

interface Obb { cx: number; cz: number; hw: number; hd: number; cs: number; sn: number }

function obbFromRect(r: Rect): Obb {
  const cx = r.cx ?? (r.x0 + r.x1) / 2, cz = r.cz ?? (r.z0 + r.z1) / 2;
  const hw = r.hw ?? (r.x1 - r.x0) / 2, hd = r.hd ?? (r.z1 - r.z0) / 2;
  const yaw = r.yaw ?? 0;
  return { cx, cz, hw, hd, cs: Math.cos(yaw), sn: Math.sin(yaw) };
}

function obbOverlap(a: Obb, b: Obb, gap: number): boolean {
  const dx = b.cx - a.cx, dz = b.cz - a.cz;
  const ahw = a.hw + gap, ahd = a.hd + gap;
  const axes: [number, number][] = [[a.cs, a.sn], [-a.sn, a.cs], [b.cs, b.sn], [-b.sn, b.cs]];
  for (const [ax, az] of axes) {
    const dist = Math.abs(dx * ax + dz * az);
    const ra = ahw * Math.abs(a.cs * ax + a.sn * az) + ahd * Math.abs(-a.sn * ax + a.cs * az);
    const rb = b.hw * Math.abs(b.cs * ax + b.sn * az) + b.hd * Math.abs(-b.sn * ax + b.cs * az);
    if (dist >= ra + rb) return false;
  }
  return true;
}

export function checkPlacement(env: PlaceEnv, w: number, d: number, x: number, z: number, yaw = 0): PlaceResult {
  const cs = Math.cos(yaw), sn = Math.sin(yaw), hw = w * B / 2, hd = d * B / 2;
  const aligned = Math.abs(yaw) < 1e-4;
  const gx = aligned ? Math.round((x - hw) / B) * B : x - hw;
  const gz = aligned ? Math.round((z - hd) / B) * B : z - hd;
  const cx = gx + hw, cz = gz + hd, t = env.terrain, S = t.size;
  const r = (reason: string): PlaceResult => ({ ok: false, gx, gz, cx, cz, yaw, reason });
  const extX = Math.abs(cs) * hw + Math.abs(sn) * hd, extZ = Math.abs(sn) * hw + Math.abs(cs) * hd;
  if (cx - extX < 8 || cz - extZ < 8 || cx + extX > S - 8 || cz + extZ > S - 8) return r('Too close to the map edge');
  let lo = 1e9, hi = -1e9;
  for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) {
    const lx = (i / 2 - 1) * hw, lz = (j / 2 - 1) * hd;
    const px = cx + lx * cs - lz * sn, pz = cz + lx * sn + lz * cs, h = t.heightAt(px, pz);
    if (h < t.waterLevel + 0.5) return r('Water');
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  if (hi - lo > 2.4) return r('Ground too steep');
  const g = env.gap, me: Obb = { cx, cz, hw, hd, cs, sn };
  for (const o of env.rects) if (obbOverlap(me, obbFromRect(o), g)) return r('Blocked');
  for (const p of env.points) if (Math.hypot(cx - p.x, cz - p.z) < p.r + Math.max(hw, hd) + 2) return r('Too close to a capture point');
  return { ok: true, gx, gz, cx, cz, yaw, reason: '' };
}
