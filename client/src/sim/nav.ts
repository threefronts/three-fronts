import type { Terrain } from './terrain';

export const CELL = 2;
export type NavClass = 0 | 1;
export const STALE = 5;
const RING = 16;

interface Sweep { nc: number; cur: number; pending: number; q: number[][]; done: Uint8Array; bl: Uint8Array; sl: Float32Array }

// Lazy Dijkstra: buckets expand only as far as step() reads. Edge cost >= 1 makes bucket cur final once it is expanded, so reads see the same values as a full sweep.
export class Field {
  private d: Float32Array; private sw: Sweep | null;
  constructor(d: Float32Array, sw: Sweep | null, public version: number, public cls: NavClass, public tx: number, public tz: number) { this.d = d; this.sw = sw; }
  get dist() { while (this.sw) this.expand(this.sw); return this.d; }
  set dist(d: Float32Array) { this.d = d; this.sw = null; }
  settle(cx: number, cz: number): Float32Array {
    for (let s = this.sw; s; s = this.sw) {
      const NC = s.nc; let hi = 0;
      for (let z = Math.max(0, cz - 1); z <= Math.min(NC - 1, cz + 1); z++) for (let x = Math.max(0, cx - 1); x <= Math.min(NC - 1, cx + 1); x++) { const k = z * NC + x; if (!s.bl[k]) hi = Math.max(hi, this.d[k]); }
      if (hi < s.cur + 1) break;
      this.expand(s);
    }
    return this.d;
  }
  private expand(s: Sweep) {
    const d = this.d, NC = s.nc, bl = s.bl, sl = s.sl, cur = s.cur, list = s.q[cur & (RING - 1)], O = [1, -1, NC, -NC, NC + 1, 1 - NC, NC - 1, -1 - NC];
    for (let i = 0; i < list.length; i++) {
      const k = list[i], v = d[k]; if ((v | 0) !== cur || s.done[k]) continue; s.done[k] = 1;
      for (let n = 0; n < 8; n++) {
        const nk = k + O[n]; if (bl[nk]) continue;
        if (n >= 4 && (bl[k + (n < 6 ? 1 : -1)] || bl[k + (n & 1 ? -NC : NC)])) continue;
        const nd = v + (n < 4 ? 1 : 1.414) * (1 + sl[nk] * 1.5);
        if (nd < d[nk]) { d[nk] = nd; s.q[(d[nk] | 0) & (RING - 1)].push(nk); s.pending++; }
      }
    }
    s.pending -= list.length; list.length = 0; s.cur++;
    if (!s.pending) this.sw = null;
  }
}

const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];

export class NavGrid {
  nc: number; blocked: [Uint8Array, Uint8Array]; slope: Float32Array; bld: Int32Array; top: Float32Array;
  version = 1;
  budget = Infinity;
  cache = new Map<string, Field>();
  constructor(private terrain: Terrain, private maxSlope: [number, number]) {
    const nc = this.nc = terrain.size / CELL;
    this.blocked = [new Uint8Array(nc * nc), new Uint8Array(nc * nc)]; this.slope = new Float32Array(nc * nc);
    this.bld = new Int32Array(nc * nc).fill(-1); this.top = new Float32Array(nc * nc).fill(-1e9);
  }
  private bldDirtyRect = [0, 0, 1e9, 1e9]; private wl = NaN;
  touch(k: number) { const i = k % this.nc, j = (k / this.nc) | 0, r = this.bldDirtyRect; r[0] = Math.min(r[0], i); r[1] = Math.min(r[1], j); r[2] = Math.max(r[2], i); r[3] = Math.max(r[3], j); }
  rebuild() {
    this.blocked = [this.blocked[0].slice(), this.blocked[1].slice()]; this.slope = this.slope.slice();
    const t = this.terrain, NC = this.nc, tr = t.navRect, cr = this.bldDirtyRect, full = t.waterLevel !== this.wl;
    const i0 = full ? 0 : Math.max(0, Math.min(Math.floor((tr[0] - 3) / CELL) - 1, cr[0])), j0 = full ? 0 : Math.max(0, Math.min(Math.floor((tr[1] - 3) / CELL) - 1, cr[1]));
    const i1 = full ? NC - 1 : Math.min(NC - 1, Math.max(Math.ceil((tr[2] + 1) / CELL) + 1, cr[2])), j1 = full ? NC - 1 : Math.min(NC - 1, Math.max(Math.ceil((tr[3] + 1) / CELL) + 1, cr[3]));
    tr[0] = tr[1] = cr[0] = cr[1] = Infinity; tr[2] = tr[3] = cr[2] = cr[3] = -Infinity; this.wl = t.waterLevel;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * NC + i, x = (i + 0.5) * CELL, z = (j + 0.5) * CELL;
      const s = t.slopeAt(x, z, 1.2); this.slope[k] = s;
      const wet = t.heightAt(x, z) < t.waterLevel + 0.1;
      const edge = i < 1 || j < 1 || i >= NC - 1 || j >= NC - 1;
      const b = this.bld[k] >= 0;
      for (let c = 0; c < 2; c++) this.blocked[c][k] = wet || edge || b || s > this.maxSlope[c] ? 1 : 0;
    }
    this.version++;
  }

  cellOf(x: number) { return Math.max(0, Math.min(this.nc - 1, (x / CELL) | 0)); }
  isBlocked(cls: NavClass, x: number, z: number) { return this.blocked[cls][this.cellOf(z) * this.nc + this.cellOf(x)] === 1; }

  nearestOpen(cls: NavClass, cx: number, cz: number): [number, number] | null {
    const NC = this.nc, bl = this.blocked[cls];
    if (!bl[cz * NC + cx]) return [cx, cz];
    for (let r = 1; r < 16; r++)
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = cx + dx, z = cz + dz;
        if (x >= 0 && z >= 0 && x < NC && z < NC && !bl[z * NC + x]) return [x, z];
      }
    return null;
  }

  field(cls: NavClass, wx: number, wz: number, share = false): Field | null {
    const cx = this.cellOf(wx), cz = this.cellOf(wz), key = share ? `s${cls}:${cx >> 2},${cz >> 2}` : `${cls}:${cx},${cz}`;
    const hit = this.cache.get(key);
    if (hit && this.version - hit.version <= STALE) return hit;
    if (this.budget <= 0) return hit ?? null;
    this.budget--;
    const goal = this.nearestOpen(cls, cx, cz);
    if (!goal) return null;
    const NC = this.nc, dist = new Float32Array(NC * NC).fill(Infinity), g = goal[1] * NC + goal[0], q = Array.from({ length: RING }, () => [] as number[]);
    dist[g] = 0; q[0].push(g);
    const f = new Field(dist, { nc: NC, cur: 0, pending: 1, q, done: new Uint8Array(NC * NC), bl: this.blocked[cls], sl: this.slope }, this.version, cls, goal[0], goal[1]);
    if (this.cache.size > 96) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, f);
    return f;
  }
  step(f: Field, x: number, z: number, out: { x: number; z: number }): boolean {
    const NC = this.nc, cx = this.cellOf(x), cz = this.cellOf(z), d = f.settle(cx, cz);
    let best = d[cz * NC + cx], bx = cx, bz = cz;
    if (!isFinite(best)) best = Infinity;
    for (let n = 0; n < 8; n++) {
      const nx = cx + DX[n], nz = cz + DZ[n];
      if (nx < 0 || nz < 0 || nx >= NC || nz >= NC) continue;
      const v = d[nz * NC + nx]; if (v < best) { best = v; bx = nx; bz = nz; }
    }
    if (bx === cx && bz === cz) return false;
    out.x = (bx + 0.5) * CELL; out.z = (bz + 0.5) * CELL; return true;
  }
}

export class Hash {
  static C = 10;
  n: number; cells: any[][]; private used: number[] = [];
  constructor(size: number) { this.n = Math.ceil(size / Hash.C) + 1; this.cells = Array.from({ length: this.n * this.n }, () => []); }
  clear() { for (const k of this.used) this.cells[k].length = 0; this.used.length = 0; }
  add<T extends { x: number; z: number }>(e: T) {
    const i = Math.max(0, Math.min(this.n - 1, (e.x / Hash.C) | 0)), j = Math.max(0, Math.min(this.n - 1, (e.z / Hash.C) | 0)), k = j * this.n + i;
    if (this.cells[k].push(e) === 1) this.used.push(k);
  }
  each<T>(x: number, z: number, r: number, fn: (e: T) => void) {
    const C = Hash.C, n = this.n;
    const i0 = Math.max(0, ((x - r) / C) | 0), i1 = Math.min(n - 1, ((x + r) / C) | 0);
    const j0 = Math.max(0, ((z - r) / C) | 0), j1 = Math.min(n - 1, ((z + r) / C) | 0);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = this.cells[j * n + i]; for (let k = 0; k < c.length; k++) fn(c[k]); }
  }
}
