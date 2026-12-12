import * as THREE from 'three';
import { Rng } from '../sim/rng';

export function makeNoiseTexture(size = 256): THREE.DataTexture {
  const rng = new Rng(1234), data = new Uint8Array(size * size * 4);
  const lat = (p: number) => { const a = new Float32Array(p * p); for (let i = 0; i < a.length; i++) a[i] = rng.next(); return a; };
  const sample = (a: Float32Array, p: number, x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const s = (u: number) => u * u * (3 - 2 * u), u = s(fx), v = s(fy);
    const g = (i: number, j: number) => a[(((j % p) + p) % p) * p + (((i % p) + p) % p)];
    return (g(xi, yi) * (1 - u) + g(xi + 1, yi) * u) * (1 - v) + (g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u) * v;
  };
  const chans = [[4, 3], [8, 3], [16, 3], [32, 2]].map(([p, o]) => ({ p, o, l: Array.from({ length: o }, (_, k) => lat(p * 2 ** k)) }));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let c = 0; c < 4; c++) {
    const { p, o, l } = chans[c]; let v = 0, amp = 1, tot = 0;
    for (let k = 0; k < o; k++) { const pk = p * 2 ** k; v += amp * sample(l[k], pk, x / size * pk, y / size * pk); tot += amp; amp *= 0.5; }
    data[(y * size + x) * 4 + c] = Math.min(255, Math.max(0, ((v / tot - 0.5) * 1.8 + 0.5) * 255));
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export function makePuffTexture(size = 128): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d')!, img = g.createImageData(size, size), rng = new Rng(99);
  const lat = new Float32Array(17 * 17).map(() => rng.next());
  const n = (x: number, y: number) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi; const a = lat[yi * 17 + xi], b = lat[yi * 17 + xi + 1], cc = lat[(yi + 1) * 17 + xi], d = lat[(yi + 1) * 17 + xi + 1]; return (a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + d * fx) * fy; };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x / size - 0.5) * 2, dy = (y / size - 0.5) * 2, r = Math.hypot(dx, dy);
    const noise = n(x / size * 6, y / size * 6) * 0.6 + n(x / size * 12, y / size * 12) * 0.4;
    const a = Math.max(0, 1 - r) ** 2.2 * (0.6 + noise * 0.7);
    const i = (y * size + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.min(255, a * 255);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}
