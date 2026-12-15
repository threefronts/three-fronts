import * as THREE from 'three';

export const TILE = 32;
export const tileKey = (x: number, z: number) => (Math.floor(x / TILE) + 512) * 1024 + Math.floor(z / TILE) + 512;

const NAMES = ['aTeam', 'aInfo', 'aBlk', 'aPc', 'aFace'], SIZES = [4, 4, 4, 3, 1], PANEL_CAP = 30000;
const att = (cap: number, n: number) => new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage);
const shareGeo = (base: THREE.BufferGeometry) => { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'aA']) g.setAttribute(k, base.getAttribute(k)); g.setIndex(base.index); return g; };

interface Tile { tx: number; tz: number; n: number; cap: number; far: boolean; mx: THREE.InstancedBufferAttribute; at: THREE.InstancedBufferAttribute[]; hi: THREE.InstancedMesh; lo: THREE.InstancedMesh }

export class PanelTiles {
  private tiles = new Map<number, Tile>(); private list: Tile[] = []; private total = 0;
  constructor(private scene: THREE.Scene, private mat: THREE.Material, private order: number, private hiG: THREE.BufferGeometry, private loG: THREE.BufferGeometry) {}

  reset() { for (const t of this.list) t.n = 0; this.total = 0; }

  put(x: number, z: number, m: THREE.Matrix4, face: number, src: Float32Array[], i: number) {
    if (this.total >= PANEL_CAP) return;
    const key = tileKey(x, z); let t = this.tiles.get(key);
    if (!t) { t = this.make(Math.floor(x / TILE), Math.floor(z / TILE)); this.tiles.set(key, t); this.list.push(t); }
    if (t.n >= t.cap) this.grow(t);
    const k = t.n++; this.total++;
    m.toArray(t.mx.array, k * 16);
    for (let a = 0; a < 4; a++) { const s = SIZES[a], dst = t.at[a].array; for (let q = 0; q < s; q++) dst[k * s + q] = src[a][i * s + q]; }
    t.at[4].array[k] = face;
  }

  lod(x: number, z: number, reach: number) {
    for (const t of this.list) {
      const far = Math.hypot((t.tx + 0.5) * TILE - x, (t.tz + 0.5) * TILE - z) > reach;
      if (far !== t.far) { t.far = far; this.apply(t); }
    }
  }

  finish() {
    for (const t of this.list) {
      for (const m of [t.hi, t.lo]) { m.count = t.n; m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }
      t.mx.needsUpdate = true; for (const a of t.at) a.needsUpdate = true;
      this.apply(t);
    }
  }

  private apply(t: Tile) { t.hi.visible = t.n > 0 && !t.far; t.lo.visible = t.n > 0 && t.far; }

  private make(tx: number, tz: number): Tile {
    const hi = new THREE.InstancedMesh(shareGeo(this.hiG), this.mat, 0), lo = new THREE.InstancedMesh(shareGeo(this.loG), this.mat, 0);
    for (const m of [hi, lo]) { m.receiveShadow = true; m.castShadow = false; m.renderOrder = this.order; m.count = 0; this.scene.add(m); }
    const t: Tile = { tx, tz, n: 0, cap: 0, far: false, mx: null!, at: [], hi, lo };
    this.grow(t); return t;
  }

  private grow(t: Tile) {
    const cap = Math.max(16, t.cap * 2), mx = att(cap, 16), at = SIZES.map((s) => att(cap, s));
    if (t.cap) { mx.array.set(t.mx.array); at.forEach((a, k) => a.array.set(t.at[k].array)); }
    t.cap = cap; t.mx = mx; t.at = at;
    for (const m of [t.hi, t.lo]) { m.instanceMatrix = mx; NAMES.forEach((n, k) => m.geometry.setAttribute(n, at[k])); }
  }
}
