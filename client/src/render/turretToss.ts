import type { ViewWreck } from '../client/client';
import type { Terrain } from '../sim/terrain';

const FLIGHT = 1.25, RISE = 7;
export const TURRET_TOSS = new Set(['tank', 'titan', 'dragon', 'ironside']);
export const turretFlying = (w: ViewWreck) => TURRET_TOSS.has(w.kind) && w.t < FLIGHT;

// where a destroyed tank's turret is: blown up out of its ring (seat = ring height above the hull's origin), then lying beside the wreck
export function turretAt(w: ViewWreck, seat: number, terrain: Terrain) {
  const k = Math.min(1, w.t / FLIGHT), a = w.id * 2.4, d = (3.4 + (w.id % 3) * 0.5) * k, x = w.x + Math.cos(a) * d, z = w.z + Math.sin(a) * d;
  const from = w.y + seat, to = terrain.heightAt(x, z) + 0.35, spin = w.id % 2 ? 1 : -1;
  return { x, y: from + (to - from) * k + RISE * 4 * k * (1 - k), z, yaw: -w.heading + spin * 3.7 * k, pitch: spin * 0.18 * k, roll: spin * (Math.PI * 2 + 0.3) * k };
}
