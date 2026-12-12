import type { Terrain } from './terrain';

export const CELL = 2;
export type NavClass = 0 | 1;
export const STALE = 5;

export interface Field { dist: Float32Array; version: number; cls: NavClass; tx: number; tz: number }

class Heap {
  keys = new Float32Array(1 << 16); vals = new Int32Array(1 << 16); size = 0; topKey = 0;
  push(k: number, v: number) {
    if (this.size === this.keys.length) { const nk = new Float32Array(this.size * 2), nv = new Int32Array(this.size * 2); nk.set(this.keys); nv.set(this.vals); this.keys = nk; this.vals = nv; }
    const ks = this.keys, vs = this.vals; let i = this.size++;
    while (i > 0) { const p = (i - 1) >> 1; if (ks[p] <= k) break; ks[i] = ks[p]; vs[i] = vs[p]; i = p; }
    ks[i] = k; vs[i] = v;
  }
  pop(): number {
    const ks = this.keys, vs = this.vals, top = vs[0]; this.topKey = ks[0];
    const n = --this.size; if (n === 0) return top;
    const k = ks[n], v = vs[n]; let i = 0;
    for (;;) {
      let c = 2 * i + 1; if (c >= n) break;
      if (c + 1 < n && ks[c + 1] < ks[c]) c++;
      if (ks[c] >= k) break; ks[i] = ks[c]; vs[i] = vs[c]; i = c;
    }
    ks[i] = k; vs[i] = v; return top;
  }
}

const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];

export class NavGrid {
  nc: number; blocked: [Uint8Array, Uint8Array]; slope: Float32Array; bld: Int32Array; top: Float32Array;
  version = 1;
  budget = Infinity;
  cache = new Map<string, Field>(); private heap = new Heap();
  constructor(private terrain: Terrain, private maxSlope: [number, number]) {
    const nc = this.nc = terrain.size / CELL;
    this.blocked = [new Uint8Array(nc * nc), new Uint8Array(nc * nc)]; this.slope = new Float32Array(nc * nc);
    this.bld = new Int32Array(nc * nc).fill(-1); this.top = new Float32Array(nc * nc).fill(-1e9);
  }

  // Cells whose bld changed outside a terrain edit; rebuild() only revisits cells near changed vertices or these.
  private cellRect = [0, 0, 1e9, 1e9]; private wl = NaN;
  touch(k: number) { const i = k % this.nc, j = (k / this.nc) | 0, r = this.cellRect; r[0] = Math.min(r[0], i); r[1] = Math.min(r[1], j); r[2] = Math.max(r[2], i); r[3] = Math.max(r[3], j); }
  rebuild() {
    const t = this.terrain, NC = this.nc, tr = t.navRect, cr = this.cellRect, full = t.waterLevel !== this.wl;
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
    const NC = this.nc, dist = new Float32Array(NC * NC).fill(Infinity), bl = this.blocked[cls], heap = this.heap; heap.size = 0;
    const g = goal[1] * NC + goal[0]; dist[g] = 0;
    if (!this.dial(dist, bl, g)) { dist.fill(Infinity); dist[g] = 0; heap.push(0, g); }
    while (heap.size) {
      const k = heap.pop(), d = dist[k]; if (heap.topKey > d) continue;
      const x = k % NC, z = (k / NC) | 0;
      for (let n = 0; n < 8; n++) {
        const nx = x + DX[n], nz = z + DZ[n];
        if (nx < 0 || nz < 0 || nx >= NC || nz >= NC) continue;
        const nk = nz * NC + nx; if (bl[nk]) continue;
        if (n >= 4 && (bl[z * NC + nx] || bl[nz * NC + x])) continue;
        const nd = d + (n < 4 ? 1 : 1.414) * (1 + this.slope[nk] * 1.5);
        if (nd < dist[nk]) { dist[nk] = nd; heap.push(nd, nk); }
      }
    }
    const f: Field = { dist, version: this.version, cls, tx: goal[0], tz: goal[1] };
    if (this.cache.size > 96) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, f);
    return f;
  }

  // Dial's bucket queue: every edge costs >= 1, so cells sharing a unit-wide bucket cannot relax each other and pop order inside a
  // bucket is irrelevant; settled values are bit-identical to the binary heap. Relies on rebuild() blocking the border ring.
  private bHead = new Int32Array(16); private bNext = new Int32Array(0); private bVal = new Int32Array(0); private done = new Uint32Array(0); private stamp = 0;
  private dial(dist: Float32Array, bl: Uint8Array, g: number): boolean {
    const NC = this.nc, N = NC * NC, sl = this.slope, head = this.bHead.fill(-1), M = 15;
    if (!bl[0] || !bl[N - 1]) return false;
    if (this.done.length !== N) { this.bNext = new Int32Array(N); this.bVal = new Int32Array(N); this.done = new Uint32Array(N); }
    let nxt = this.bNext, val = this.bVal; const done = this.done, st = ++this.stamp, O = [1, -1, NC, -NC, NC + 1, 1 - NC, NC - 1, -1 - NC];
    let used = 1, pending = 1, cur = 0; val[0] = g; nxt[0] = -1; head[0] = 0;
    while (pending > 0) {
      const s = cur & M; let e = head[s]; head[s] = -1;
      while (e >= 0) {
        const k = val[e]; e = nxt[e]; pending--;
        const d = dist[k]; if ((d | 0) !== cur || done[k] === st) continue; done[k] = st;
        for (let n = 0; n < 8; n++) {
          const nk = k + O[n]; if (bl[nk]) continue;
          if (n >= 4 && (bl[k + (n < 6 ? 1 : -1)] || bl[k + (n & 1 ? -NC : NC)])) continue;
          const nd = d + (n < 4 ? 1 : 1.414) * (1 + sl[nk] * 1.5);
          if (nd < dist[nk]) {
            dist[nk] = nd; const b = dist[nk] | 0; if (b - cur > M) return false;
            if (used === val.length) { const a = new Int32Array(used * 2), c = new Int32Array(used * 2); a.set(val); c.set(nxt); this.bVal = val = a; this.bNext = nxt = c; }
            val[used] = nk; nxt[used] = head[b & M]; head[b & M] = used++; pending++;
          }
        }
      }
      cur++;
    }
    return true;
  }

  step(f: Field, x: number, z: number, out: { x: number; z: number }): boolean {
    const NC = this.nc, cx = this.cellOf(x), cz = this.cellOf(z), d = f.dist;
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
