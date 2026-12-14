import * as THREE from 'three';
import type { ViewPoint, ViewUnit, ViewWreck } from '../../client/client';
import type { Ctx } from '../ctx';

const ray = { o: new THREE.Vector3(), d: new THREE.Vector3() }, proj = { x: 0, y: 0, z: 0 };

export const screenOf = (c: Ctx, x: number, y: number, z: number) => c.stage.project(x, y, z, proj);
export const onScreen = (c: Ctx, u: ViewUnit) => { const p = screenOf(c, u.x, u.y, u.z); return p.x > 0 && p.x < innerWidth && p.y > 0 && p.y < innerHeight; };

export function ground(c: Ctx, sx: number, sy: number) {
  const r = c.stage.ray(sx, sy, ray);
  return c.client.terrain.rayHit(r.o.x, r.o.y, r.o.z, r.d.x, r.d.y, r.d.z, (x, z) => c.client.surface(x, z));
}

export function pickUnit(c: Ctx, sx: number, sy: number, filter?: (u: ViewUnit) => boolean): ViewUnit | null {
  let best: ViewUnit | null = null, bd = 18 * 18;
  for (const u of c.client.units) {
    if (filter && !filter(u)) continue;
    if (u.garrison) continue;
    const p = screenOf(c, u.x, u.y + (u.kind === 'heli' || u.kind === 'chinook' ? 0 : 1), u.z), d = (p.x - sx) ** 2 + (p.y - sy) ** 2;
    if (d < bd) { bd = d; best = u; }
  }
  return best;
}

export function pickWreck(c: Ctx, sx: number, sy: number): ViewWreck | null {
  let best: ViewWreck | null = null, bd = 20 * 20;
  for (const w of c.client.wrecks) { const p = screenOf(c, w.x, w.y + 1, w.z), d = (p.x - sx) ** 2 + (p.y - sy) ** 2; if (d < bd) { bd = d; best = w; } }
  return best;
}

export const recoverableWreck = (c: Ctx, sx: number, sy: number) => { const w = pickWreck(c, sx, sy); return w && w.owner === c.me && w.rec >= 0 ? w : null; };

export function pointAt(c: Ctx, x: number, z: number): ViewPoint | null {
  let best: ViewPoint | null = null, bd = 1e9;
  for (const p of c.client.points) { if (!c.client.explored(p.x, p.z)) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < c.cfg.points[p.kind as 'rig'].radius + 2 && d < bd) { bd = d; best = p; } }
  return best;
}

export function refreshHover(c: Ctx, x: number, y: number) {
  if (x < 0) return;
  const h = c.hover, g = ground(c, x, y);
  h.ok = !!g; h.unit = pickUnit(c, x, y); h.bld = null; h.pt = null;
  if (g) {
    h.x = g[0]; h.z = g[2]; h.pt = pointAt(c, g[0], g[2]);
    const b = c.client.buildingAt(g[0], g[2]); if (b && g[1] > c.client.terrain.heightAt(g[0], g[2]) + 0.3) h.bld = b;
  }
}
