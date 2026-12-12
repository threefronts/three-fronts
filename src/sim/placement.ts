import { B } from './config';
import type { Terrain } from './terrain';

export interface Rect { x0: number; z0: number; x1: number; z1: number }
export interface PlaceEnv { terrain: Terrain; rects: Rect[]; points: { x: number; z: number; r: number }[]; gap: number }
export interface PlaceResult { ok: boolean; gx: number; gz: number; cx: number; cz: number; reason: string }

export function checkPlacement(env: PlaceEnv, w: number, d: number, x: number, z: number): PlaceResult {
  const gx = Math.round((x - w * B / 2) / B) * B, gz = Math.round((z - d * B / 2) / B) * B;
  const cx = gx + w * B / 2, cz = gz + d * B / 2, t = env.terrain, S = t.size;
  const r = (reason: string): PlaceResult => ({ ok: false, gx, gz, cx, cz, reason });
  if (gx < 8 || gz < 8 || gx + w * B > S - 8 || gz + d * B > S - 8) return r('Too close to the map edge');
  let lo = 1e9, hi = -1e9;
  for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) {
    const px = gx + w * B * i / 4, pz = gz + d * B * j / 4, h = t.heightAt(px, pz);
    if (h < t.waterLevel + 0.5) return r('Water');
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  if (hi - lo > 2.4) return r('Ground too steep');
  const g = env.gap;
  for (const o of env.rects) if (gx < o.x1 + g && gx + w * B > o.x0 - g && gz < o.z1 + g && gz + d * B > o.z0 - g) return r('Blocked');
  for (const p of env.points) if (Math.hypot(cx - p.x, cz - p.z) < p.r + Math.max(w, d) * B / 2 + 2) return r('Too close to a capture point');
  return { ok: true, gx, gz, cx, cz, reason: '' };
}
