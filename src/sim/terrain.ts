import { clamp, smooth } from './rng';

export class Terrain {
  readonly n: number;
  h: Float32Array; scorch: Float32Array; rubble: Float32Array; paved: Float32Array; craters: Float32Array;
  dirty = true; version = 0; waterLevel: number;
  // Changed vertex bounds [x0, z0, x1, z1]: rect is drained by snapshot terrain sends, navRect by NavGrid.rebuild.
  rect = [0, 0, 1e9, 1e9]; navRect = [0, 0, 1e9, 1e9];
  constructor(public readonly size = 256, waterLevel = 2.4) {
    this.n = size + 1; this.waterLevel = waterLevel;
    const c = this.n * this.n;
    this.h = new Float32Array(c); this.scorch = new Float32Array(c); this.rubble = new Float32Array(c); this.paved = new Float32Array(c); this.craters = new Float32Array(c);
  }

  flatten(x: number, z: number, hw: number, hd: number, h: number, margin = 3) {
    const N = this.n;
    for (let j = Math.max(0, Math.floor(z - hd - margin)); j <= Math.min(N - 1, Math.ceil(z + hd + margin)); j++)
      for (let i = Math.max(0, Math.floor(x - hw - margin)); i <= Math.min(N - 1, Math.ceil(x + hw + margin)); i++) {
        const dx = Math.max(0, Math.abs(i - x) - hw), dz = Math.max(0, Math.abs(j - z) - hd);
        const t = 1 - smooth(0, margin, Math.hypot(dx, dz));
        const k = j * N + i; this.h[k] += (h - this.h[k]) * t;
      }
    this.markDirty(Math.floor(x - hw - margin), Math.floor(z - hd - margin), Math.ceil(x + hw + margin), Math.ceil(z + hd + margin));
  }

  scorchAt(x: number, z: number) { return this.scorch[Math.min(this.size, Math.max(0, Math.round(z))) * this.n + Math.min(this.size, Math.max(0, Math.round(x)))]; }
  pavedAt(x: number, z: number) { return this.paved[Math.min(this.size, Math.max(0, Math.round(z))) * this.n + Math.min(this.size, Math.max(0, Math.round(x)))]; }
  craterAt(x: number, z: number) { return this.craters[Math.min(this.size, Math.max(0, Math.round(z))) * this.n + Math.min(this.size, Math.max(0, Math.round(x)))]; }

  markDirty(x0 = 0, z0 = 0, x1 = this.size, z1 = this.size) {
    this.dirty = true; this.version++;
    for (const r of [this.rect, this.navRect]) { r[0] = Math.min(r[0], x0); r[1] = Math.min(r[1], z0); r[2] = Math.max(r[2], x1); r[3] = Math.max(r[3], z1); }
  }

  heightAt(x: number, z: number): number {
    const N = this.n, m = this.size - 0.001;
    x = x < 0 ? 0 : x > m ? m : x; z = z < 0 ? 0 : z > m ? m : z;
    const i = x | 0, j = z | 0, fx = x - i, fz = z - j, k = j * N + i, h = this.h;
    return (h[k] * (1 - fx) + h[k + 1] * fx) * (1 - fz) + (h[k + N] * (1 - fx) + h[k + N + 1] * fx) * fz;
  }

  slopeAt(x: number, z: number, d = 1): number {
    const gx = (this.heightAt(x + d, z) - this.heightAt(x - d, z)) / (2 * d);
    const gz = (this.heightAt(x, z + d) - this.heightAt(x, z - d)) / (2 * d);
    return Math.hypot(gx, gz);
  }

  crater(x: number, z: number, r: number, depth: number, scorchR: number) {
    const N = this.n, R = Math.max(r, scorchR) * 1.35;
    const i0 = Math.max(0, Math.floor(x - R)), i1 = Math.min(N - 1, Math.ceil(x + R));
    const j0 = Math.max(0, Math.floor(z - R)), j1 = Math.min(N - 1, Math.ceil(z + R));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(i - x, j - z), k = j * N + i;
      if (d < r * 1.35) {
        const t = d / r, bowl = t < 1 ? (1 - t * t) : 0;
        const rim = t >= 0.8 && t < 1.35 ? Math.sin((t - 0.8) / 0.55 * Math.PI) * 0.12 : 0;
        this.h[k] += -depth * bowl * bowl + depth * rim;
        if (t < 1) this.craters[k] = Math.min(1, Math.max(this.craters[k], bowl * Math.min(1, depth / 0.6)));
        if (t < 1.1) this.paved[k] *= 1 - Math.min(1, (1.1 - t) * 1.4);
      }
      if (d < scorchR) this.scorch[k] = Math.min(1, this.scorch[k] + (1 - d / scorchR) * 1.2);
    }
    this.markDirty(i0, j0, i1, j1);
  }

  raise(x: number, z: number, r: number, amt: number) {
    const N = this.n;
    for (let j = Math.max(0, Math.floor(z - r)); j <= Math.min(N - 1, Math.ceil(z + r)); j++)
      for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(N - 1, Math.ceil(x + r)); i++) {
        const d = Math.hypot(i - x, j - z); if (d > r) continue;
        const k = j * N + i, f = 1 - d / r;
        this.h[k] += amt * f; this.rubble[k] = Math.min(1, this.rubble[k] + f * 0.8);
        this.scorch[k] = Math.min(1, this.scorch[k] + f * 0.5); this.paved[k] *= 1 - f * 0.6;
      }
    this.markDirty(Math.floor(x - r), Math.floor(z - r), Math.ceil(x + r), Math.ceil(z + r));
  }

  rayHit(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, surf?: (x: number, z: number) => number): [number, number, number] | null {
    const step = 0.75, S = this.size; let t = 0;
    for (let n = 0; n < 1600; n++, t += step) {
      const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
      if (x < 0 || z < 0 || x > S || z > S) { if (y < 0) return null; continue; }
      const s = surf ? surf(x, z) : this.heightAt(x, z);
      if (y <= s) return [x, s, z];
    }
    return null;
  }
}
export const clampT = clamp;
