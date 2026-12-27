export class Rng {
  private s: number;
  constructor(seed: number) { this.s = seed >>> 0 || 1; }
  get state() { return this.s; }
  set state(v: number) { this.s = v; }
  next(): number {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  // binary insertion sort with coin-flip comparisons: Array.sort did this, but Chrome repeats a comparison once the
  // code is optimised, so the same seed built a different city on later loads
  shuffle<T>(a: T[]): T[] {
    for (let i = 1; i < a.length; i++) {
      let lo = 0, hi = i;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (this.next() < 0.5) hi = mid; else lo = mid + 1; }
      a.splice(lo, 0, ...a.splice(i, 1));
    }
    return a;
  }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return Math.floor(this.range(a, b + 1)); }
  pick<T>(arr: T[]): T { return arr[Math.floor(this.next() * arr.length)]; }
}

const GX = Float64Array.from({ length: 8 }, (_, i) => Math.cos(i * Math.PI / 4));
const GY = Float64Array.from({ length: 8 }, (_, i) => Math.sin(i * Math.PI / 4));

export function makeNoise(seed: number) {
  const r = new Rng(seed);
  const perm = new Uint8Array(512);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r.next() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const grad = (h: number, x: number, y: number) => { const g = h & 7; return GX[g] * x + GY[g] * y; };
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const noise = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const X = xi & 255, Y = yi & 255, u = fade(xf), v = fade(yf);
    const aa = perm[perm[X] + Y], ab = perm[perm[X] + Y + 1], ba = perm[perm[X + 1] + Y], bb = perm[perm[X + 1] + Y + 1];
    const l1 = grad(aa, xf, yf) * (1 - u) + grad(ba, xf - 1, yf) * u;
    const l2 = grad(ab, xf, yf - 1) * (1 - u) + grad(bb, xf - 1, yf - 1) * u;
    return (l1 * (1 - v) + l2 * v) * 1.4;
  };
  const fbm = (x: number, y: number, oct = 4) => {
    let a = 1, f = 1, s = 0, n = 0;
    for (let i = 0; i < oct; i++) { s += noise(x * f, y * f) * a; n += a; a *= 0.5; f *= 2; }
    return s / n;
  };
  return { noise, fbm };
}

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const angDiff = (a: number, b: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
