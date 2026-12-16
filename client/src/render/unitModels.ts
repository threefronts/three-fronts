import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SHARED } from './materials';
import { E, X } from './models';

// Parts: aPart 0 plain, 1/2 legs, 3/4 arms+rifle, 5 recoiling barrel, 6 track belt, 7 glass, 8 bare metal, 9 red light, 10 green light, 11 head/tail light, 13 crane arm, 14 spinning wheel (aPiv = axle x,y + radius), 15 rotary barrels (aPiv.yz axis), 16 howitzer spade (hinge xy), 17 telescoping outrigger (aPiv = side, hinge y, z)
// aMask: 0 = vertex colour, (0,1) = camo surface tinted toward team by mask, 1 = team colour
export type P = { g: THREE.BufferGeometry; c: number; m?: number; p?: number; v?: [number, number, number] };
export const CAMO = 0x808080, CAMO_D = 0x6c6c6c, TRACK = 0x1d1d1c, WHEEL = 0x2b2d2b, METAL = 0x45484b, DARK = 0x1e2022, TAN = 0x7a6a4a, CANVAS = 0x5f5b40, SKIN = 0xb58a6a, GLASS = 0x0b1620, LIGHT = 0xfff0c8, ORANGE = 0xd9871c;

export function B(w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); g.translate(x, y, z); return g;
}
export function C(r: number, l: number, x = 0, y = 0, z = 0, axis: 'x' | 'y' | 'z' = 'x', seg = 8, r2 = r) {
  const g = new THREE.CylinderGeometry(r2, r, l, seg); if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); g.translate(x, y, z); return g;
}
export function wheel(o: P[], r: number, w: number, x: number, y: number, z: number, seg = 10) {
  const v: [number, number, number] = [x, y, r];
  o.push({ g: C(r, w, x, y, z, 'z', seg), c: WHEEL, p: 14, v }, { g: C(r * 0.45, w + 0.08, x, y, z, 'z', 8), c: 0x6a6d70, p: 14, v });
  for (const a of [0, Math.PI / 3, -Math.PI / 3]) o.push({ g: B(r * 1.5, r * 0.16, w + 0.12, x, y, z, 0, 0, a), c: 0x8a8d90, p: 14, v });
}

export function build(parts: P[], y0: number, y1: number, aoMin = 0.55): THREE.BufferGeometry {
  const col = new THREE.Color();
  const gs = parts.map(({ g, c, m = 0, p = 0, v = [0, 0, 0] }, k) => {
    const ng = g.index ? g.toNonIndexed() : g; ng.deleteAttribute('uv');
    const pos = ng.attributes.position.array as Float32Array, n = pos.length / 3;
    const arr = new Float32Array(n * 3), jit = 0.94 + 0.12 * ((Math.sin(k * 91.7) * 43758.5) % 1 + 1) % 1;
    col.setHex(c);
    for (let i = 0; i < n; i++) {
      const t = Math.min(1, Math.max(0, (pos[i * 3 + 1] - y0) / (y1 - y0))), ao = (aoMin + (1 - aoMin) * t * t * (3 - 2 * t)) * (p >= 7 && p <= 12 ? 1 : jit);
      arr[i * 3] = col.r * ao; arr[i * 3 + 1] = col.g * ao; arr[i * 3 + 2] = col.b * ao;
    }
    ng.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    ng.setAttribute('aMask', new THREE.BufferAttribute(new Float32Array(n).fill(m), 1));
    ng.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(p), 1));
    const pv = new Float32Array(n * 3); for (let i = 0; i < n; i++) pv.set(v, i * 3); ng.setAttribute('aPiv', new THREE.BufferAttribute(pv, 3));
    return ng;
  });
  return mergeGeometries(gs)!;
}

export function tracks(out: P[], L: number, W: number, wheels: number, skirt: boolean) {
  const tw = 0.5, zt = W / 2 - tw / 2;
  for (const s of [1, -1]) {
    const z = zt * s;
    out.push({ g: B(L - 0.75, 0.1, tw, 0, 0.06, z), c: TRACK, p: 6 }, { g: B(L - 0.75, 0.1, tw, 0, 0.86, z), c: TRACK, p: 6 });
    out.push({ g: C(0.41, tw, L / 2 - 0.4, 0.47, z, 'z', 14), c: TRACK, p: 6 }, { g: C(0.38, tw, -L / 2 + 0.4, 0.44, z, 'z', 14), c: TRACK, p: 6 });
    for (const [sx, sy, sr] of [[L / 2 - 0.4, 0.5, 0.24], [-L / 2 + 0.4, 0.44, 0.22]]) { const v: [number, number, number] = [sx, sy, sr]; out.push({ g: C(sr, tw + 0.06, sx, sy, z, 'z', 12), c: METAL, p: 14, v }, { g: B(sr * 1.7, 0.07, tw + 0.1, sx, sy, z), c: DARK, p: 14, v }, { g: B(0.07, sr * 1.7, tw + 0.1, sx, sy, z), c: DARK, p: 14, v }); }
    for (let i = 0; i < wheels; i++) wheel(out, 0.3, tw + 0.04, -L / 2 + 0.95 + (i * (L - 1.9)) / (wheels - 1), 0.34, z);
    for (let i = 0; i < 9; i++) out.push({ g: B(0.14, 0.03, tw + 0.03, -L / 2 + 0.7 + (i * (L - 1.4)) / 8, 0.92, z), c: DARK, p: 6 });
    if (skirt) {
      const n = 4, sl = (L - 0.9) / n;
      for (let i = 0; i < n; i++) out.push({ g: B(sl - 0.05, 0.36, 0.05, -L / 2 + 0.45 + sl * (i + 0.5), 0.76, s * (W / 2 + 0.03)), c: i % 2 ? CAMO : CAMO_D, m: 0.3 });
      out.push({ g: B(L - 0.9, 0.07, 0.06, 0, 0.96, s * (W / 2 + 0.035)), c: CAMO, m: 1 });
    }
  }
}

export function howitzerHull() {
  const L = 4.0, W = 2.4, o: P[] = [];
  tracks(o, L, W, 6, false);
  o.push(
    { g: X([[-1.9, 0.28], [1.75, 0.28], [1.95, 0.62], [1.95, 0.84], [-1.9, 0.84]], W - 1.0), c: CAMO_D, m: 0.25 },
    { g: X([[-1.9, 0.8], [1.9, 0.8], [1.9, 1.04], [-1.9, 1.14]], W - 0.4), c: CAMO, m: 0.3 },
    { g: B(0.9, 0.1, W - 0.2, L / 2 - 0.35, 0.9, 0, 0, 0, -0.5), c: CAMO, m: 0.3 },
    { g: B(1.1, 0.7, 1.0, 1.15, 1.5, 0.62), c: CAMO, m: 0.3 }, { g: B(0.06, 0.28, 0.8, 1.71, 1.62, 0.62), c: GLASS, p: 7 }, { g: B(0.8, 0.04, 0.9, 1.1, 1.87, 0.62), c: CAMO, m: 1 },
    { g: C(0.85, 0.2, -0.2, 1.25, 0, 'y', 16), c: DARK },
    { g: B(1.4, 0.06, W, -1.35, 1.17, 0), c: 0x3a3d33 },
    { g: B(0.07, 0.5, 0.06, -2.0, 1.43, 1.1), c: DARK }, { g: B(0.07, 0.5, 0.06, -2.0, 1.43, -1.1), c: DARK }, { g: B(1.3, 0.05, 0.05, -1.35, 1.68, 1.1), c: DARK }, { g: B(1.3, 0.05, 0.05, -1.35, 1.68, -1.1), c: DARK },
    ...[0.6, -0.6].flatMap((z) => [{ g: B(0.1, 1.04, 0.75, -L / 2 - 0.3, 0.43, z, 0, 0, -0.62), c: DARK, p: 16, v: [-L / 2, 0.85, 0] as [number, number, number] }, { g: B(0.5, 0.06, 0.8, -L / 2 - 0.62, 0.03, z), c: METAL, p: 16, v: [-L / 2, 0.85, 0] as [number, number, number] }]),
    ...[1, -1].flatMap((s) => [{ g: B(0.14, 1.08, 0.14, -0.9, 0.5, s * 1.45, -s * 0.59), c: METAL, p: 17, v: [s, 0.95, s * 1.15] as [number, number, number] }, { g: B(0.42, 0.08, 0.42, -0.9, 0.04, s * 1.75), c: DARK, p: 17, v: [s, 0.95, s * 1.15] as [number, number, number] }]),
    { g: B(0.5, 0.35, 0.7, -1.1, 1.38, -0.75), c: TAN }, { g: B(0.5, 0.35, 0.5, -1.1, 1.38, 0.8), c: 0x3f4a2a },
    { g: B(0.07, 0.1, 0.16, L / 2 - 0.05, 1.0, 0.85), c: LIGHT, p: 11 }, { g: B(0.07, 0.1, 0.16, L / 2 - 0.05, 1.0, -0.85), c: LIGHT, p: 11 },
    { g: B(0.12, 0.12, 0.5, -L / 2 - 0.25, 1.0, 0.82), c: 0x9a8a50 }, { g: C(0.07, 0.9, -L / 2 + 0.3, 0.9, 1.25, 'y', 8), c: DARK }, { g: C(0.07, 0.9, -L / 2 + 0.3, 0.9, -1.25, 'y', 8), c: DARK },
  );
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) o.push({ g: C(0.09, 0.45, -1.55 + i * 0.22, 1.42, s * 0.75, 'y', 8), c: 0x9a8a50 });
  return build(o, 0, 1.4);
}

export function howitzerGun() {
  const o: P[] = [
    { g: X([[-0.5, -0.2], [0.8, -0.2], [0.8, 0.14], [-0.5, 0.2]], 0.52), c: CAMO_D, m: 0.3 },
    { g: X([[-0.3, -0.4], [0.5, -0.4], [0.5, 0.36], [-0.3, 0.36]], 0.08).translate(0, 0, 0.3), c: CAMO, m: 0.3 },
    { g: X([[-0.3, -0.4], [0.5, -0.4], [0.5, 0.36], [-0.3, 0.36]], 0.08).translate(0, 0, -0.38), c: CAMO, m: 0.3 },
    { g: C(0.13, 4.0, 2.5, 0.0, 0, 'x', 14), c: METAL, p: 5 }, { g: C(0.17, 0.5, 0.75, 0.0, 0, 'x', 12), c: 0x3c4330, p: 5 },
    { g: C(0.16, 0.5, 4.2, 0.0, 0, 'x', 12), c: 0x3c4330, p: 5 },
    { g: C(0.25, 0.34, 4.55, 0, 0, 'x', 12), c: DARK, p: 5 }, { g: C(0.25, 0.1, 4.8, 0, 0, 'x', 12), c: DARK, p: 5 }, { g: C(0.07, 0.02, 4.81, 0, 0, 'x', 10), c: 0x000000, p: 5 },
    { g: B(0.55, 0.42, 0.42, -0.45, 0, 0), c: METAL, p: 5 },
    { g: C(0.065, 1.5, 0.75, 0.22, 0.14, 'x', 8), c: METAL, p: 8 }, { g: C(0.065, 1.5, 0.75, 0.22, -0.14, 'x', 8), c: METAL, p: 8 },
    { g: C(0.08, 0.9, 0.3, -0.25, 0.3, 'x', 8), c: DARK }, { g: C(0.08, 0.9, 0.3, -0.25, -0.3, 'x', 8), c: DARK },
    { g: B(0.07, 0.85, 1.5, 1.05, 0.12, 0, 0, 0, 0.12), c: CAMO, m: 0.3 }, { g: B(0.1, 0.1, 1.2, 1.05, 0.55, 0), c: CAMO, m: 1 },
    { g: B(0.45, 0.14, 0.7, -0.9, -0.55, 0.6), c: METAL, p: 8 }, { g: B(0.45, 0.14, 0.7, -0.9, -0.55, -0.6), c: METAL, p: 8 },
  ];
  return build(o, -0.6, 0.4, 0.75);
}

export function rotorDisc() {
  return new THREE.CircleGeometry(3.9, 40).rotateX(-Math.PI / 2);
}
export function heliRotor() { return rotorDisc(); }

const GOLD = 0xd8a830;

function heroHull(L: number, W: number, ram: boolean) {
  const o: P[] = [];
  tracks(o, L, W, 6, true);
  const h = L / 2;
  o.push(
    { g: X([[-h + 0.3, 0.28], [h - 0.4, 0.28], [h + 0.05, 0.7], [h + 0.05, 0.92], [-h + 0.3, 0.92]], W - 1.0), c: CAMO_D, m: 0.25 },
    { g: X([[-h + 0.35, 0.88], [h - 0.5, 0.88], [h + 0.02, 1.14], [h + 0.02, 1.2], [h - 0.45, 1.42], [-h + 0.35, 1.42]], W - 0.45), c: CAMO, m: 0.3 },
    { g: B(L - 0.9, 0.09, 0.06, -0.2, 1.24, (W - 0.45) / 2 + 0.02), c: GOLD, p: 8 }, { g: B(L - 0.9, 0.09, 0.06, -0.2, 1.24, -(W - 0.45) / 2 - 0.02), c: GOLD, p: 8 },
    { g: B(0.08, 0.1, W - 0.8, h, 1.15, 0), c: GOLD, p: 8 },
    ...[-0.75, -0.25, 0.25, 0.75].map((z) => ({ g: B(1.1, 0.04, 0.12, -h + 0.95, 1.45, z), c: DARK })),
    { g: C(0.12, 0.45, -h + 0.25, 1.55, 0.7, 'y', 10), c: DARK }, { g: C(0.12, 0.45, -h + 0.25, 1.55, -0.7, 'y', 10), c: DARK },
    { g: B(0.07, 0.1, 0.18, h + 0.05, 1.05, 0.95), c: LIGHT, p: 11 }, { g: B(0.07, 0.1, 0.18, h + 0.05, 1.05, -0.95), c: LIGHT, p: 11 },
    { g: B(0.08, 0.08, 0.14, -h + 0.28, 1.1, 1.0), c: 0xff2010, p: 9 }, { g: B(0.08, 0.08, 0.14, -h + 0.28, 1.1, -1.0), c: 0xff2010, p: 9 },
    { g: B(0.7, 0.26, 0.3, -1.3, 1.22, 1.28), c: TAN }, { g: B(0.7, 0.26, 0.3, -1.3, 1.22, -1.28), c: 0x4b5232 },
  );
  if (ram) {
    o.push({ g: X([[h - 0.1, 0.15], [h + 0.65, 0.3], [h + 0.65, 1.0], [h - 0.1, 1.05]], W - 0.2), c: DARK }, { g: B(0.06, 0.12, W - 0.3, h + 0.67, 0.85, 0), c: GOLD, p: 8 });
    for (let i = 0; i < 5; i++) o.push({ g: new THREE.ConeGeometry(0.1, 0.4, 4).translate(-1.2 + i * 0.55, 1.62, 0), c: GOLD, p: 8 });
  }
  return build(o, 0, 1.5);
}
const crown = (o: P[], x: number, y: number, z: number) => {
  o.push({ g: C(0.3, 0.12, x, y, z, 'y', 12), c: GOLD, p: 8 });
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; o.push({ g: new THREE.ConeGeometry(0.07, 0.28, 4).translate(x + Math.cos(a) * 0.25, y + 0.18, z + Math.sin(a) * 0.25), c: GOLD, p: 8 }); }
};
export const titanHull = () => heroHull(4.8, 2.9, false);
export const dragonHull = () => heroHull(4.6, 2.8, true);
export function titanTurret() {
  const o: P[] = [
    { g: C(1.0, 0.16, 0, -0.2, 0, 'y', 18), c: DARK },
    { g: X([[-1.1, -0.22], [0.95, -0.22], [1.1, -0.05], [1.05, 0.2], [0.65, 0.42], [-1.0, 0.42], [-1.15, 0.2]], 2.1), c: CAMO, m: 0.3 },
    { g: B(1.1, 0.5, 1.9, -1.5, 0.08, 0), c: CAMO_D, m: 0.3 }, { g: B(0.45, 0.55, 1.3, 1.2, 0.06, 0), c: CAMO_D, m: 0.25 },
    { g: B(2.1, 0.08, 0.04, -0.1, 0.24, 1.07), c: GOLD, p: 8 }, { g: B(2.1, 0.08, 0.04, -0.1, 0.24, -1.07), c: GOLD, p: 8 },
    { g: B(0.8, 0.03, 0.7, -0.3, 0.44, -0.2), c: CAMO, m: 1 },
    { g: C(0.3, 0.22, -0.35, 0.52, 0.45, 'y', 12), c: CAMO_D, m: 0.3 },
    { g: C(0.018, 2.0, -1.6, 1.3, -0.7, 'y', 5), c: DARK }, { g: B(0.03, 0.26, 0.42, -1.6, 2.15, -0.5), c: CAMO, m: 1 },
  ];
  crown(o, -0.35, 0.68, 0.45);
  for (const z of [-0.32, 0.32]) {
    const v: [number, number, number] = [1.0, 0.06, 1];
    o.push({ g: C(0.09, 3.2, 2.85, 0.06, z, 'x', 12), c: METAL, p: 5, v }, { g: C(0.14, 0.9, 1.75, 0.06, z, 'x', 12), c: 0x3c4330, p: 5, v }, { g: C(0.15, 0.36, 4.35, 0.06, z, 'x', 12), c: DARK, p: 5, v });
  }
  return build(o, -0.3, 0.6, 0.7);
}
export function dragonTurret() {
  const o: P[] = [
    { g: C(1.0, 0.16, 0, -0.2, 0, 'y', 18), c: DARK },
    { g: X([[-1.15, -0.22], [0.7, -0.22], [1.15, 0.0], [0.75, 0.45], [-0.9, 0.45], [-1.25, 0.15]], 2.0), c: CAMO, m: 0.3 },
    { g: B(0.9, 0.45, 1.7, -1.45, 0.05, 0), c: CAMO_D, m: 0.3 },
    { g: X([[-0.9, 0.45], [0.75, 0.45], [0.2, 0.5], [-0.9, 0.5]], 1.4), c: CAMO, m: 1 },
    { g: B(2.0, 0.09, 0.04, -0.2, 0.2, 1.02), c: GOLD, p: 8 }, { g: B(2.0, 0.09, 0.04, -0.2, 0.2, -1.02), c: GOLD, p: 8 },
    { g: B(0.55, 0.6, 0.9, 1.15, 0.05, 0), c: CAMO_D, m: 0.25 },
  ];
  crown(o, -0.45, 0.6, -0.4);
  const v: [number, number, number] = [0, 0.05, 0];
  o.push({ g: C(0.3, 0.5, 1.6, 0.05, 0, 'x', 8), c: DARK, p: 15, v }, { g: C(0.27, 0.12, 3.1, 0.05, 0, 'x', 8), c: METAL, p: 15, v });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; o.push({ g: C(0.065, 2.4, 2.55, 0.05 + Math.cos(a) * 0.16, Math.sin(a) * 0.16, 'x', 8), c: METAL, p: 15, v }); }
  return build(o, -0.3, 0.6, 0.7);
}

export function builderModel() {
  const o: P[] = [], YEL = 0xe3a21a, YEL_D = 0xb87e12, PIV: [number, number, number] = [0.3, 0.6, 0];
  tracks(o, 3.4, 2.5, 4, false);
  o.push(
    { g: B(3.0, 0.5, 1.5, 0, 0.78, 0), c: DARK },
    { g: B(0.5, 0.95, 1.7, -1.85, 1.05, 0), c: METAL },
    { g: X([[-0.2, 0.95], [1.78, 0.95], [1.78, 1.28], [1.5, 1.62], [0.95, 1.74], [-0.2, 1.74]], 1.4), c: YEL },
    { g: B(0.55, 0.05, 1.0, 0.55, 1.76, 0), c: CAMO, m: 1 },
    { g: B(0.06, 0.5, 1.1, 1.8, 1.2, 0), c: DARK },
    ...[0, 1, 2, 3].map((i) => ({ g: B(0.05, 0.04, 1.0, 1.83, 0.99 + i * 0.12, 0), c: METAL })),
    { g: C(0.075, 0.8, 1.15, 2.1, 0.4, 'y', 8), c: METAL, p: 8 }, { g: C(0.11, 0.06, 1.15, 2.52, 0.4, 'y', 8), c: DARK },
    { g: C(0.1, 0.5, 0.75, 1.98, -0.45, 'y', 10), c: DARK },
    ...[1, -1].flatMap((s) => [{ g: B(2.9, 0.07, 0.62, -0.05, 1.17, s * 1.0), c: YEL_D }, { g: B(2.9, 0.22, 0.05, -0.05, 1.05, s * 1.3), c: YEL_D }]),
    { g: B(1.5, 0.08, 1.7, -0.95, 1.12, 0), c: DARK },
    ...[[-0.3, 0.66], [-0.3, -0.66], [-1.6, 0.66], [-1.6, -0.66]].map(([x, z]) => ({ g: B(0.09, 1.25, 0.09, x, 1.75, z), c: DARK })),
    { g: B(1.5, 0.08, 1.72, -0.95, 2.4, 0), c: CAMO, m: 1 },
    { g: B(0.04, 0.95, 1.3, -0.3, 1.85, 0, 0, 0, 0.1), c: GLASS, p: 7 }, { g: B(0.04, 0.95, 1.3, -1.6, 1.85, 0), c: GLASS, p: 7 },
    { g: B(1.1, 0.85, 0.03, -0.95, 1.85, 0.68), c: GLASS, p: 7 }, { g: B(1.1, 0.85, 0.03, -0.95, 1.85, -0.68), c: GLASS, p: 7 },
    { g: B(0.45, 0.14, 0.5, -1.1, 1.3, 0), c: DARK }, { g: B(0.08, 0.6, 0.5, -1.32, 1.65, 0), c: DARK },
    { g: B(0.16, 0.16, 0.16, -0.95, 2.52, 0.5), c: 0xffa020, p: 9 },
    { g: B(0.07, 0.1, 0.16, 1.82, 1.5, 0.5), c: LIGHT, p: 11 }, { g: B(0.07, 0.1, 0.16, 1.82, 1.5, -0.5), c: LIGHT, p: 11 },
    { g: B(0.07, 0.1, 0.12, -2.12, 1.4, 0.6), c: 0xff2010, p: 9 }, { g: B(0.07, 0.1, 0.12, -2.12, 1.4, -0.6), c: 0xff2010, p: 9 },
    { g: B(0.2, 0.2, 2.0, -2.2, 0.62, 0), c: METAL },
    ...[-0.7, 0, 0.7].map((z) => ({ g: B(0.14, 0.7, 0.14, -2.3, 0.3, z, 0, 0, 0.35), c: 0x5c5a55 })),
  );
  const arm = (g: THREE.BufferGeometry, c: number): P => ({ g, c, p: 18, v: PIV });
  for (const s of [1, -1]) o.push(
    arm(B(2.1, 0.2, 0.18, 1.35, 0.62, s * 1.38), YEL_D), arm(B(0.45, 0.5, 0.14, 2.25, 0.72, s * 1.52), YEL_D),
    arm(C(0.17, 0.2, 0.3, 0.6, s * 1.34, 'z', 10), METAL),
  );
  o.push(
    arm(B(0.16, 0.5, 3.2, 2.38, 0.38, 0, 0, 0, -0.08), YEL), arm(B(0.16, 0.52, 3.2, 2.42, 0.86, 0, 0, 0, -0.38), YEL),
    arm(B(0.2, 0.1, 3.24, 2.4, 0.07, 0), 0x5c5a55), arm(B(0.28, 0.07, 3.2, 2.5, 1.12, 0), YEL_D),
    arm(B(0.14, 0.12, 3.0, 2.28, 0.64, 0, 0, 0, 0.1), DARK),
  );
  return build(o, 0, 2.5);
}

export function truckModel() {
  const o: P[] = [];
  for (const s of [1, -1]) for (const x of [1.35, -0.75, -1.55]) wheel(o, 0.4, 0.36, x, 0.4, s * 0.92, 12);
  o.push(
    { g: B(4.2, 0.25, 0.9, -0.1, 0.62, 0), c: DARK },
    { g: X([[0.45, 0.7], [2.0, 0.7], [2.0, 1.5], [1.55, 2.12], [0.5, 2.12], [0.45, 1.9]], 1.85), c: CAMO, m: 0.3 },
    { g: B(0.06, 0.62, 1.7, 1.78, 1.82, 0, 0, 0, 0.45), c: GLASS, p: 7 },
    { g: B(0.8, 0.35, 0.03, 1.05, 1.88, 0.935), c: GLASS, p: 7 }, { g: B(0.8, 0.35, 0.03, 1.05, 1.88, -0.935), c: GLASS, p: 7 },
    { g: B(1.35, 0.07, 1.85, 1.15, 2.16, 0), c: CAMO, m: 1 },
    { g: B(0.1, 0.45, 1.6, 2.02, 0.9, 0), c: DARK }, { g: B(0.2, 0.2, 2.0, 2.1, 0.7, 0), c: CAMO_D, m: 0.3 },
    { g: B(0.07, 0.12, 0.2, 2.05, 1.1, 0.75), c: LIGHT, p: 11 }, { g: B(0.07, 0.12, 0.2, 2.05, 1.1, -0.75), c: LIGHT, p: 11 },
    { g: C(0.07, 1.3, 0.45, 1.6, 0.85, 'y', 8), c: METAL, p: 8 },
    { g: C(0.42, 0.25, -2.35, 1.1, 0, 'x', 12), c: WHEEL }, { g: C(0.18, 0.27, -2.35, 1.1, 0, 'x', 8), c: METAL, p: 8 },
    { g: B(2.8, 0.12, 2.0, -0.9, 0.98, 0), c: 0x4a4436 },
    { g: B(2.8, 0.35, 0.06, -0.9, 1.2, 0.98), c: CAMO_D, m: 0.3 }, { g: B(2.8, 0.35, 0.06, -0.9, 1.2, -0.98), c: CAMO_D, m: 0.3 }, { g: B(0.06, 0.35, 2.0, -2.28, 1.2, 0), c: CAMO_D, m: 0.3 },
    { g: B(0.75, 0.6, 0.85, -0.05, 1.34, 0.45), c: 0x7a6038 }, { g: B(0.75, 0.6, 0.85, -0.05, 1.34, -0.45), c: 0x6d5634 },
    { g: B(0.75, 0.55, 0.85, -0.9, 1.32, 0.45), c: 0x4b5232 }, { g: B(0.75, 0.6, 0.85, -0.9, 1.34, -0.45), c: 0x7a6038 },
    { g: B(0.7, 0.5, 0.8, -1.75, 1.29, 0.45), c: 0x6d5634 }, { g: B(0.7, 0.4, 0.8, -1.75, 1.24, -0.45), c: 0x4b5232 },
    { g: B(0.6, 0.45, 0.7, -0.5, 1.87, 0.0), c: 0x7a6038 }, { g: B(0.06, 0.05, 1.95, -0.47, 1.65, 0), c: 0x2a2416 },
    { g: B(0.08, 0.08, 0.12, -2.32, 0.95, 0.85), c: 0xff2010, p: 9 }, { g: B(0.08, 0.08, 0.12, -2.32, 0.95, -0.85), c: 0xff2010, p: 9 },
  );
  return build(o, 0, 1.6);
}

export function makeUnitEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene(), L = SHARED.sunDir;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { uSun: { value: L } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uSun; varying vec3 vD;
      void main(){ float y = vD.y; vec3 c = mix(vec3(0.55,0.62,0.68), vec3(0.18,0.34,0.62), smoothstep(0.0,0.7,y));
        c = mix(c, vec3(0.16,0.13,0.09), smoothstep(0.02,-0.25,y)); c += vec3(6.0,5.2,4.0)*pow(max(dot(vD,normalize(uSun)),0.0), 180.0);
        gl_FragColor = vec4(c,1.0); }`,
  }));
  scene.add(sky);
  const pm = new THREE.PMREMGenerator(renderer), tex = pm.fromScene(scene, 0).texture; pm.dispose();
  sky.geometry.dispose(); (sky.material as THREE.Material).dispose();
  return tex;
}

export type UnitShade = { dirtY: number; ghost?: boolean; xray?: boolean; skin?: { glsl: string; uniforms: Record<string, THREE.IUniform> } };
export const UNIT_TIME = { value: 0 };

export function unitMaterial(env: THREE.Texture | null, o: UnitShade) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.15, envMap: env, envMapIntensity: 0.55 });
  m.defines = { SKIN: o.skin ? 1 : 0, GHOST: o.ghost ? 1 : 0, XRAY: o.xray ? 1 : 0 }; if (o.ghost) { m.transparent = true; m.depthWrite = false; }
  if (o.xray) { m.depthFunc = THREE.GreaterDepth; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -6000; }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, o.skin?.uniforms); s.uniforms.uNoise = { value: SHARED.noise }; s.uniforms.uTime = UNIT_TIME; s.uniforms.uDirtY = { value: o.dirtY }; s.uniforms.uNight = SHARED.uNight;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aTeam; attribute vec4 aAnim; attribute float aMask; attribute float aPart; attribute vec3 aPiv; uniform float uTime;
        varying vec4 vTeam; varying vec4 vAnim; varying float vMask; varying float vPart; varying vec3 vObj; varying vec3 vPiv;
        vec2 rot2(vec2 p, vec2 c, float a){ p -= c; float cs = cos(a), sn = sin(a); return c + vec2(p.x*cs - p.y*sn, p.x*sn + p.y*cs); }
        #if SKIN
        ${o.skin?.glsl ?? ''}
        #endif
        #if SKIN
        attribute float aPose;
        #endif`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        #if SKIN
          mat4 sk = skinMatrix(aAnim, aPose); vec3 sPos = (sk * vec4(position, 1.0)).xyz; objectNormal = normalize(mat3(sk) * objectNormal);
        #else
          if (aPart > 13.5 && aPart < 14.5) objectNormal.xy = rot2(objectNormal.xy, vec2(0.0), -aAnim.x / max(aPiv.z, 0.05));
          else if (aPart > 14.5 && aPart < 15.5) objectNormal.yz = rot2(objectNormal.yz, vec2(0.0), aAnim.x);
          else if (aPart > 15.5 && aPart < 16.5) objectNormal.xy = rot2(objectNormal.xy, vec2(0.0), -(1.0 - aAnim.w)*2.2);
          else if (aPart > 17.5) objectNormal.xy = rot2(objectNormal.xy, vec2(0.0), (1.0 - aAnim.w)*0.3);
          else if (aPart > 4.5 && aPart < 5.5 && aTeam.a > 0.5) objectNormal.xy = rot2(objectNormal.xy, vec2(0.0), aAnim.y);
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vObj = position; vPiv = aPiv; vTeam = aTeam; vAnim = aAnim; vMask = aMask; vPart = aPart;
        { float ph = aAnim.x, mv = aAnim.y;
        #if SKIN
          transformed = sPos;
        #else
          if (aPart > 4.5 && aPart < 5.5) { transformed.x -= aAnim.w*0.55; if (aTeam.a > 0.5) transformed.xy = rot2(transformed.xy, aPiv.xy, aAnim.y); }
          else if (aPart > 17.5) transformed.xy = rot2(transformed.xy, aPiv.xy, (1.0 - aAnim.w)*0.3 + aAnim.w*(0.015 + 0.022*sin(uTime*13.0 + aAnim.z*5.0)));
          else if (aPart > 16.5) transformed.zy = aPiv.zy + (transformed.zy - aPiv.zy) * mix(0.22, 1.0, aAnim.w);
          else if (aPart > 15.5) transformed.xy = rot2(transformed.xy, aPiv.xy, -(1.0 - aAnim.w)*2.2);
          else if (aPart > 14.5) { transformed.yz = rot2(transformed.yz, aPiv.yz, aAnim.x); transformed.x -= aAnim.w*0.22; }
          else if (aPart > 13.5) transformed.xy = rot2(transformed.xy, aPiv.xy, -ph / max(aPiv.z, 0.05));
          else if (aPart > 12.5) transformed.xy = rot2(transformed.xy, vec2(-0.6,1.3), 0.18*sin(uTime*1.3 + ph)*(1.0 - mv)*(1.0 - aAnim.w) + aAnim.w*(0.16 + 0.24*sin(uTime*7.0 + ph)));
        #endif
        }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uNoise; uniform float uDirtY, uTime, uNight; varying vec4 vTeam; varying vec4 vAnim; varying float vMask; varying float vPart; varying vec3 vObj; varying vec3 vPiv;
        vec3 gEm = vec3(0.0), gRim = vec3(0.0), gHeat = vec3(0.0); float gRough = -1.0, gMetal = -1.0;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 base = diffuseColor.rgb, n = texture2D(uNoise, vObj.xz*0.21 + vObj.y*0.17 + 0.31).rgb, nf = texture2D(uNoise, vObj.xz*1.7 + vObj.y*1.3).rgb;
          float part = vPart; bool wreck = vTeam.a < 0.5;
          float shade = dot(base, vec3(0.3333)) / 0.2158;
          if (vMask > 0.01 && vMask < 0.99) {
            vec3 c0, c1, c2; float fac = vAnim.z, a, b;
            if (fac < 0.5) {
              c0 = vec3(0.1,0.11,0.05); c1 = vec3(0.035,0.048,0.024); c2 = vec3(0.1,0.07,0.036);
              a = smoothstep(0.49, 0.52, n.r); b = smoothstep(0.55, 0.58, n.g) * (1.0 - a);
            } else if (fac < 1.5) {
              c0 = vec3(0.36,0.27,0.15); c1 = vec3(0.22,0.15,0.075); c2 = vec3(0.46,0.38,0.24);
              vec3 ns = texture2D(uNoise, vec2(vObj.x * 0.14 + vObj.z * 0.24 + vObj.y * 0.18, vObj.z * 0.08 - vObj.x * 0.08) + 0.19).rgb;
              a = smoothstep(0.46, 0.52, ns.r); b = smoothstep(0.58, 0.64, n.g) * (1.0 - a);
            } else {
              c0 = vec3(0.13,0.14,0.14); c1 = vec3(0.055,0.06,0.065); c2 = vec3(0.24,0.24,0.23);
              vec3 dig = texture2D(uNoise, floor(vObj.xz * 3.6 + vObj.y * 2.4) * 0.073 + 0.11).rgb;
              a = step(0.54, dig.r); b = step(0.62, dig.g) * (1.0 - a);
            }
            vec3 camo = mix(mix(c0, c1, a), c2, b);
            float seam = 1.0 - 0.14 * (step(0.95, fract(vObj.x * 1.15)) + step(0.95, fract(vObj.z * 1.15)) + step(0.96, fract(vObj.y * 1.6))) * 0.5;
            base = mix(camo, vTeam.rgb * 0.6, vMask * 0.55) * shade * seam;
          } else if (vMask >= 0.99) base = vTeam.rgb * shade * 0.9;
          if (part > 5.5 && part < 6.5) {
            float sc = vObj.y > 0.45 ? -vAnim.x : vAnim.x; base *= 0.55 + 0.8*step(0.45, fract((vObj.x + sc)*4.5)); gRough = 0.9;
          }
          if (part > 6.5 && part < 7.5) { gRough = 0.05; gMetal = 0.12; base = mix(base, vec3(0.06,0.12,0.17), 0.35); }
          if (part > 7.5 && part < 8.5) { gRough = 0.32; gMetal = 0.82; }
          if (part > 13.5 && part < 14.5) { vec2 wq = vObj.xy - vPiv.xy; float wr = length(wq) / max(vPiv.z, 0.05); base *= mix(1.0, 0.6 + 0.6*step(0.5, fract(atan(wq.y, wq.x)*1.91)), step(0.82, wr)); gRough = 0.85; }
          if (part > 8.5 && part < 11.5) gEm = base * (part > 10.5 ? 0.8 + 6.5*uNight : (1.5 + 3.0*uNight) * step(0.5, fract(uTime*0.9 + vAnim.z*0.37)));
          if (part > 11.5 && part < 12.5) gEm = base * (2.4 + 0.8 * sin(uTime * 28.0 + vObj.z * 7.0));
          float dirt = smoothstep(uDirtY, uDirtY - 0.9, vObj.y) * (0.45 + 0.55*n.b);
          base = mix(base, vec3(0.075,0.058,0.038), dirt*0.75);
          float wear = smoothstep(0.62, 0.7, nf.g) * step(0.01, vMask);
          base = mix(base, base*0.72 + vec3(0.03,0.025,0.02), wear*0.6);
          if (wreck) {
            vec3 ch = mix(vec3(0.012,0.011,0.01), vec3(0.06,0.026,0.012), smoothstep(0.45, 0.75, n.g));
            base = mix(ch, ch*1.6 + vec3(0.02), nf.r*0.5); gRough = 0.95; gMetal = 0.1; gEm = vec3(0.0);
            gHeat = vec3(1.0,0.3,0.05) * vAnim.y * smoothstep(0.6, 0.8, n.g + 0.1*sin(uTime*2.2 + vObj.x*1.3 + vObj.z*0.9)) * 1.7;
          }
          float ta = vTeam.a, hor = step(4.5, ta); ta -= hor*4.0; float frz = step(2.5, ta); ta -= frz*2.0;
          float hit = clamp(ta - 1.0, 0.0, 1.0);
          base = mix(base, vec3(1.0,0.93,0.82), hit*0.6); gEm += vec3(1.0,0.45,0.2)*hit*0.5;
          gRim = vec3(1.0,0.2,0.04)*frz*(0.22 + 0.13*sin(uTime*9.0 + vAnim.z*3.0)) + vec3(1.0,0.72,0.28)*hor*0.18;
          diffuseColor.rgb = base;
          #if GHOST
            diffuseColor.a = 0.3 + 0.12*sin(uTime*5.0 + vObj.y*14.0);
            gEm += vec3(0.35,0.7,1.0) * step(0.82, fract(vObj.y*5.0 - uTime*1.4)) * 0.7;
          #endif
        }`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        #if XRAY
          if (mod(floor(gl_FragCoord.x), 2.0) < 0.5 && mod(floor(gl_FragCoord.y), 2.0) < 0.5) discard;
          gl_FragColor = vec4(min(mix(vTeam.rgb, vec3(1.0), 0.1) * 1.45 + 0.08, vec3(1.0)), 1.0);
        #endif`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (gRough >= 0.0) roughnessFactor = gRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (gMetal >= 0.0) metalnessFactor = gMetal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float fres = pow(1.0 - clamp(abs(normal.z), 0.0, 1.0), 3.4); vec3 baseRim = mix(vec3(0.11, 0.12, 0.14), vec3(0.07, 0.1, 0.16), uNight) * step(0.5, vTeam.a); totalEmissiveRadiance += gEm + (baseRim + gRim) * fres + gHeat * smoothstep(0.35, 0.8, dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz))); }');
  };
  return m;
}

export function rotorMaterial() {
  const m = new THREE.MeshBasicMaterial({ color: 0x15171a, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = UNIT_TIME; s.uniforms.uNight = SHARED.uNight;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aAnim; varying vec2 vP; varying vec2 vR;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz / 3.9; vR = aAnim.xy;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime, uNight; varying vec2 vP; varying vec2 vR;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float r = length(vP), a = atan(vP.y, vP.x) - vR.x, rpm = clamp(vR.y, 0.0, 1.0);
          float bl = pow(0.5 + 0.5*cos(a*4.0), mix(220.0, 14.0, rpm)), streak = pow(0.5 + 0.5*cos(a*4.0 + 0.5), 4.0);
          float al = (mix(0.0, 0.1, rpm) + mix(0.95, 0.55, rpm)*bl + 0.12*streak*rpm) * smoothstep(1.0, 0.93, r) * smoothstep(0.03, 0.12, r);
          al += 0.2*rpm*smoothstep(0.025, 0.0, abs(r - 0.96));
          diffuseColor.rgb = mix(vec3(0.05,0.055,0.06), vec3(0.3,0.3,0.28), step(0.93, r)*0.6) * (1.0 - 0.75*uNight);
          diffuseColor.a = clamp(al, 0.0, 0.85); }`);
  };
  return m;
}

export function jeepModel() {
  const o: P[] = [];
  for (const s of [1, -1]) for (const x of [0.95, -0.95]) wheel(o, 0.36, 0.3, x, 0.36, s * 0.9, 10);
  o.push(
    { g: B(3.0, 0.3, 1.5, 0, 0.45, 0), c: CAMO_D, m: 0.3 },
    { g: X([[-1.35, 0.6], [0.9, 0.6], [1.5, 0.8], [1.5, 0.9], [-1.35, 0.9]], 1.8), c: CAMO, m: 0.3 },
    { g: B(1.1, 0.4, 1.8, -0.8, 1.06, 0), c: CAMO_D, m: 0.3 },
    { g: B(0.05, 0.72, 1.6, 0.35, 1.2, 0, 0, 0, 0.25), c: GLASS, p: 7 },
    { g: B(0.07, 0.72, 0.07, 0.35, 1.2, 0.8, 0, 0, 0.25), c: DARK }, { g: B(0.07, 0.72, 0.07, 0.35, 1.2, -0.8, 0, 0, 0.25), c: DARK },
    { g: B(0.07, 0.8, 0.07, -0.95, 1.25, 0.8), c: DARK }, { g: B(0.07, 0.8, 0.07, -0.95, 1.25, -0.8), c: DARK },
    { g: B(1.2, 0.05, 1.7, -0.4, 1.66, 0), c: CAMO, m: 1 },
    { g: B(0.5, 0.04, 0.3, 0.9, 1.0, 0), c: METAL, p: 8 },
    { g: B(0.3, 0.3, 0.02, -0.3, 1.2, 0.92), c: GLASS, p: 7 }, { g: B(0.3, 0.3, 0.02, -0.3, 1.2, -0.92), c: GLASS, p: 7 },
    { g: C(0.1, 0.2, -0.3, 1.75, 0, 'y', 8), c: METAL, p: 8 }, { g: C(0.03, 0.9, 0.2, 1.82, 0, 'x', 6), c: DARK },
    { g: B(0.3, 0.14, 0.14, -0.05, 1.8, 0), c: DARK }, { g: B(0.3, 0.2, 0.2, -0.5, 1.8, -0.2), c: 0x2e3024 },
    { g: B(0.06, 0.1, 0.22, 1.52, 0.8, 0.6), c: LIGHT, p: 11 }, { g: B(0.06, 0.1, 0.22, 1.52, 0.8, -0.6), c: LIGHT, p: 11 },
    { g: B(0.06, 0.25, 0.9, 1.52, 0.7, 0), c: DARK }, { g: B(0.2, 0.12, 1.9, 1.6, 0.42, 0), c: METAL, p: 8 },
    { g: B(0.06, 0.1, 0.2, -1.52, 1.0, 0.7), c: 0xff2010, p: 9 }, { g: B(0.06, 0.1, 0.2, -1.52, 1.0, -0.7), c: 0xff2010, p: 9 },
    { g: B(0.3, 0.4, 0.2, -1.0, 0.95, -0.97), c: 0x6a7a3a },
    { g: C(0.36, 0.22, -1.6, 0.8, 0, 'x', 10), c: WHEEL }, { g: C(0.16, 0.24, -1.6, 0.8, 0, 'x', 8), c: METAL, p: 8 },
  );
  return build(o, 0, 1.9);
}

export function aaHull() {
  const L = 3.6, W = 2.3, o: P[] = [];
  tracks(o, L, W, 4, true);
  o.push(
    { g: X([[-1.7, 0.28], [1.5, 0.28], [1.8, 0.6], [1.8, 0.78], [-1.7, 0.78]], W - 1.0), c: CAMO_D, m: 0.25 },
    { g: X([[-1.75, 0.76], [1.75, 0.76], [1.75, 1.0], [-1.75, 1.0]], W - 0.4), c: CAMO, m: 0.3 },
    ...[-0.5, -0.2, 0.1, 0.4].map((z) => ({ g: B(0.8, 0.04, 0.12, -1.2, 1.02, z), c: DARK })),
    { g: C(0.08, 0.4, -1.6, 1.2, 0.6, 'y', 10), c: DARK }, { g: C(0.08, 0.4, -1.6, 1.2, -0.6, 'y', 10), c: DARK },
    { g: B(0.6, 0.3, 0.6, 0.6, 1.15, -0.4), c: TAN }, { g: B(0.6, 0.24, 0.6, -0.2, 1.12, 0.45), c: CANVAS },
    { g: B(0.07, 0.1, 0.16, L / 2 - 0.1, 0.9, 0.6), c: LIGHT, p: 11 }, { g: B(0.07, 0.1, 0.16, L / 2 - 0.1, 0.9, -0.6), c: LIGHT, p: 11 },
    { g: B(0.08, 0.08, 0.12, -L / 2 - 0.02, 0.92, 0.7), c: 0xff2010, p: 9 }, { g: B(0.08, 0.08, 0.12, -L / 2 - 0.02, 0.92, -0.7), c: 0xff2010, p: 9 },
  );
  return build(o, 0, 1.2);
}

export function aaTurret() {
  const o: P[] = [
    { g: C(0.78, 0.14, 0, -0.2, 0, 'y', 16), c: DARK },
    { g: X([[-0.6, -0.2], [0.6, -0.2], [0.6, 0.2], [0.2, 0.36], [-0.6, 0.36]], 1.2), c: CAMO, m: 0.3 },
    { g: B(0.9, 0.5, 1.3, -1.0, 0.0, 0), c: CAMO_D, m: 0.3 },
    { g: B(0.6, 0.5, 0.7, 0.75, 0.12, 0), c: CAMO, m: 0.3 },
    { g: B(0.3, 0.16, 0.2, -0.3, 0.5, 0.5), c: GLASS, p: 7 },
    { g: C(0.05, 0.3, -0.3, 0.4, -0.5, 'y', 6), c: DARK }, { g: B(0.5, 0.2, 0.2, -0.5, 0.2, 0.7), c: 0x2e3024 },
    { g: B(0.5, 0.2, 0.2, -0.5, 0.2, -0.7), c: 0x2e3024 },
  ];
  for (const z of [-0.22, 0.22]) for (const y of [0.06, 0.26]) {
    o.push({ g: C(0.05, 3.0, 1.9, y, z, 'x', 8), c: METAL, p: 5, v: [0.5, 0.16, 1] }, { g: C(0.07, 0.14, 3.35, y, z, 'x', 8), c: DARK, p: 5, v: [0.5, 0.16, 1] });
  }
  return build(o, -0.3, 0.5, 0.7);
}

export function apcHull() {
  const o: P[] = [];
  for (const s of [1, -1]) for (const x of [1.35, 0.45, -0.45, -1.35]) wheel(o, 0.42, 0.34, x, 0.42, s * 1.05, 12);
  o.push(
    { g: X([[-2.05, 0.45], [1.6, 0.45], [2.15, 0.85], [2.15, 1.0], [1.55, 1.45], [-2.05, 1.45]], 1.85), c: CAMO, m: 0.3 },
    { g: X([[-1.95, 1.4], [1.45, 1.4], [1.15, 1.62], [-1.95, 1.62]], 1.6), c: CAMO_D, m: 0.3 },
    { g: B(3.9, 0.16, 0.08, -0.1, 1.05, 1.0), c: CAMO_D, m: 0.25 }, { g: B(3.9, 0.16, 0.08, -0.1, 1.05, -1.0), c: CAMO_D, m: 0.25 },
    { g: B(0.08, 0.9, 1.1, -2.08, 0.95, 0), c: CAMO_D, m: 0.3 }, { g: B(0.05, 0.08, 0.5, -2.13, 1.0, 0), c: DARK },
    { g: B(0.5, 0.05, 0.5, -1.1, 1.65, 0.45), c: CAMO, m: 1 }, { g: B(0.5, 0.05, 0.5, -1.1, 1.65, -0.45), c: CAMO, m: 1 },
    { g: B(0.32, 0.12, 0.6, 1.62, 1.28, 0.45, 0, 0, 0.6), c: GLASS, p: 7 }, { g: B(0.32, 0.12, 0.6, 1.62, 1.28, -0.45, 0, 0, 0.6), c: GLASS, p: 7 },
    { g: B(0.06, 0.1, 0.18, 2.16, 0.95, 0.72), c: LIGHT, p: 11 }, { g: B(0.06, 0.1, 0.18, 2.16, 0.95, -0.72), c: LIGHT, p: 11 },
    { g: B(0.07, 0.08, 0.14, -2.1, 1.3, 0.75), c: 0xff2010, p: 9 }, { g: B(0.07, 0.08, 0.14, -2.1, 1.3, -0.75), c: 0xff2010, p: 9 },
    { g: C(0.018, 1.6, -1.8, 2.4, -0.7, 'y', 5), c: DARK }, { g: B(0.6, 0.28, 0.3, -0.4, 1.12, 1.1), c: TAN }, { g: B(0.7, 0.26, 0.28, 0.5, 1.1, -1.1), c: 0x4b5232 },
  );
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) o.push({ g: B(0.14, 0.14, 0.04, -1.2 + i * 0.75, 1.25, s * 0.94), c: DARK });
  return build(o, 0, 1.6);
}

export function apcTurret() {
  const o: P[] = [
    { g: C(0.42, 0.12, 0, -0.05, 0, 'y', 14), c: DARK },
    { g: C(0.36, 0.32, -0.05, 0.14, 0, 'y', 12, 0.3), c: CAMO, m: 0.3 },
    { g: B(0.06, 0.38, 0.7, 0.32, 0.36, 0, 0, 0, -0.2), c: CAMO_D, m: 0.3 },
    { g: B(0.42, 0.18, 0.18, 0.3, 0.42, 0), c: DARK, p: 5 }, { g: C(0.04, 1.0, 0.9, 0.44, 0, 'x', 6), c: METAL, p: 5 }, { g: C(0.06, 0.16, 1.4, 0.44, 0, 'x', 6), c: DARK, p: 5 },
    { g: B(0.2, 0.18, 0.22, 0.1, 0.42, 0.22), c: 0x3a2a1c, p: 5 },
  ];
  return build(o, -0.1, 0.5, 0.7);
}

export function ironsideHull() {
  const L = 4.3, W = 2.75, o: P[] = [];
  tracks(o, L, W, 6, true);
  o.push(
    { g: X([[-1.9, 0.28], [1.75, 0.28], [2.15, 0.68], [2.15, 0.9], [-1.9, 0.9]], W - 0.95), c: CAMO_D, m: 0.25 },
    { g: X([[-1.85, 0.86], [1.6, 0.86], [2.12, 1.12], [2.12, 1.18], [1.7, 1.38], [-1.85, 1.38]], W - 0.42), c: CAMO, m: 0.3 },
    { g: X([[2.05, 0.24], [2.52, 0.34], [2.46, 0.86], [2.02, 0.95]], W - 0.35), c: DARK },
    { g: B(0.08, 0.14, W - 0.45, 2.52, 0.62, 0), c: METAL, p: 8 },
    ...[-0.7, -0.25, 0.25, 0.7].map((z) => ({ g: B(1.05, 0.05, 0.12, -1.25, 1.41, z), c: DARK })),
    { g: C(0.11, 0.42, -1.95, 1.5, 0.68, 'y', 10), c: DARK }, { g: C(0.11, 0.42, -1.95, 1.5, -0.68, 'y', 10), c: DARK },
    { g: B(0.07, 0.1, 0.18, 2.16, 1.08, 0.96), c: LIGHT, p: 11 }, { g: B(0.07, 0.1, 0.18, 2.16, 1.08, -0.96), c: LIGHT, p: 11 },
    { g: B(0.08, 0.08, 0.14, -2.1, 1.1, 1.0), c: 0xff2010, p: 9 }, { g: B(0.08, 0.08, 0.14, -2.1, 1.1, -1.0), c: 0xff2010, p: 9 },
  );
  for (const s of [1, -1]) for (let i = 0; i < 5; i++) o.push({ g: B(0.5, 0.36, 0.16, -1.25 + i * 0.62, 0.98, s * (W / 2 - 0.04)), c: i % 2 ? CAMO : CAMO_D, m: 0.32 });
  return build(o, 0, 1.45);
}

export function ironsideTurret() {
  const o: P[] = [
    { g: C(0.95, 0.15, 0, -0.2, 0, 'y', 16), c: DARK },
    { g: X([[-1.0, -0.2], [0.92, -0.2], [1.05, -0.02], [1.0, 0.22], [0.58, 0.4], [-0.95, 0.4], [-1.08, 0.18]], 2.02), c: CAMO, m: 0.3 },
    { g: B(1.05, 0.48, 1.82, -1.38, 0.08, 0), c: CAMO_D, m: 0.3 },
    { g: B(0.42, 0.5, 1.18, 1.16, 0.05, 0), c: CAMO_D, m: 0.22 },
    { g: B(0.85, 0.04, 0.72, -0.25, 0.42, 0), c: CAMO, m: 1 },
    { g: B(1.25, 0.11, 0.04, -0.15, 0.16, 1.03), c: CAMO, m: 1 }, { g: B(1.25, 0.11, 0.04, -0.15, 0.16, -1.03), c: CAMO, m: 1 },
    { g: C(0.28, 0.2, -0.35, 0.48, 0.48, 'y', 12), c: CAMO_D, m: 0.3 },
    { g: B(0.36, 0.28, 0.32, 0.48, 0.5, -0.52), c: DARK }, { g: B(0.04, 0.15, 0.24, 0.67, 0.52, -0.52), c: GLASS, p: 7 },
    { g: C(0.018, 2.0, -1.5, 1.25, -0.7, 'y', 5), c: DARK },
  ];
  for (const z of [-0.28, 0.28]) {
    o.push(
      { g: C(0.088, 3.0, 2.75, 0.05, z, 'x', 12), c: METAL, p: 5 },
      { g: C(0.125, 1.0, 1.78, 0.05, z, 'x', 12), c: 0x3c4330, p: 5 },
      { g: C(0.145, 0.34, 4.18, 0.05, z, 'x', 12), c: DARK, p: 5 },
    );
  }
  return build(o, -0.3, 0.6, 0.7);
}

export function hunterHull() {
  const o: P[] = [];
  for (const s of [1, -1]) for (const x of [1.3, 0.0, -1.3]) wheel(o, 0.42, 0.34, x, 0.42, s * 1.02, 12);
  o.push(
    { g: X([[-1.95, 0.45], [1.6, 0.45], [2.1, 0.82], [2.1, 0.96], [1.5, 1.36], [-1.95, 1.36]], 1.82), c: CAMO, m: 0.3 },
    { g: X([[-1.85, 1.32], [1.3, 1.32], [1.0, 1.5], [-1.85, 1.5]], 1.52), c: CAMO_D, m: 0.3 },
    { g: B(0.32, 0.14, 1.25, 1.58, 1.2, 0, 0, 0, 0.62), c: GLASS, p: 7 },
    { g: B(0.75, 0.05, 0.85, 0.55, 1.53, 0), c: CAMO, m: 1 },
    { g: B(0.07, 0.1, 0.18, 2.12, 0.9, 0.68), c: LIGHT, p: 11 }, { g: B(0.07, 0.1, 0.18, 2.12, 0.9, -0.68), c: LIGHT, p: 11 },
    { g: B(0.08, 0.08, 0.14, -1.98, 1.15, 0.72), c: 0xff2010, p: 9 }, { g: B(0.08, 0.08, 0.14, -1.98, 1.15, -0.72), c: 0xff2010, p: 9 },
    { g: B(0.55, 0.25, 0.28, -0.75, 1.05, 1.04), c: TAN }, { g: B(0.55, 0.25, 0.28, -0.75, 1.05, -1.04), c: 0x4b5232 },
  );
  return build(o, 0, 1.55);
}

export function hunterTurret() {
  const o: P[] = [
    { g: C(0.55, 0.14, -0.25, -0.05, 0, 'y', 14), c: DARK },
    { g: B(0.75, 0.42, 0.78, -0.25, 0.2, 0), c: CAMO_D, m: 0.3 },
    { g: B(0.32, 0.32, 0.36, 0.12, 0.54, 0), c: DARK },
    { g: B(0.04, 0.18, 0.24, 0.29, 0.56, 0), c: GLASS, p: 7 },
    { g: B(0.55, 0.04, 0.55, -0.25, 0.43, 0), c: CAMO, m: 1 },
  ];
  for (const s of [1, -1]) {
    o.push({ g: B(0.28, 0.62, 0.14, -0.22, 0.48, s * 0.48), c: METAL, p: 8 });
    for (const y of [0.42, 0.76]) {
      const tube = C(0.14, 1.85, 0, 0, 0, 'x', 10);
      tube.rotateZ(0.24); tube.translate(0.12, y, s * 0.74);
      const cap = C(0.12, 0.14, 0, 0, 0, 'x', 10);
      cap.rotateZ(0.24); cap.translate(1.04, y + 0.22, s * 0.74);
      o.push({ g: tube, c: CAMO, m: 0.25, p: 5 }, { g: cap, c: 0xc03224, p: 5 });
    }
  }
  return build(o, -0.1, 0.95, 0.7);
}

export function vbiedModel() {
  const o: P[] = [];
  for (const s of [1, -1]) for (const x of [1.05, -1.05]) wheel(o, 0.38, 0.32, x, 0.38, s * 0.92, 10);
  o.push(
    { g: B(3.4, 0.26, 1.56, 0, 0.46, 0), c: DARK },
    { g: X([[-1.65, 0.58], [1.15, 0.58], [1.72, 0.84], [1.72, 1.02], [-1.65, 1.02]], 1.82), c: 0x8a7d68 },
    { g: X([[0.05, 1.0], [1.05, 1.0], [0.78, 1.72], [0.05, 1.72]], 1.74), c: 0x7b705d },
    { g: B(0.75, 0.06, 1.66, 0.42, 1.75, 0), c: CAMO, m: 1 },
    { g: B(0.05, 0.55, 1.5, 0.92, 1.38, 0, 0, 0, 0.36), c: GLASS, p: 7 },
    ...[0, 1, 2].map((i) => ({ g: B(0.06, 0.06, 1.58, 0.98 - i * 0.05, 1.2 + i * 0.17, 0, 0, 0, 0.36), c: METAL, p: 8 })),
    { g: B(0.24, 0.38, 1.98, 1.82, 0.68, 0), c: DARK },
    { g: B(0.07, 0.1, 0.22, 1.74, 0.9, 0.64), c: LIGHT, p: 11 }, { g: B(0.07, 0.1, 0.22, 1.74, 0.9, -0.64), c: LIGHT, p: 11 },
    { g: B(0.06, 0.1, 0.2, -1.68, 0.92, 0.7), c: 0xff2010, p: 9 }, { g: B(0.06, 0.1, 0.2, -1.68, 0.92, -0.7), c: 0xff2010, p: 9 },
    { g: B(1.65, 0.42, 0.08, -0.82, 1.22, 0.88), c: 0x6a604e }, { g: B(1.65, 0.42, 0.08, -0.82, 1.22, -0.88), c: 0x6a604e },
    { g: B(0.08, 0.42, 1.82, -1.64, 1.22, 0), c: 0x6a604e },
    { g: C(0.28, 0.78, -0.45, 1.38, 0.4, 'y', 10), c: 0xb82c1c }, { g: C(0.28, 0.78, -0.45, 1.38, -0.4, 'y', 10), c: 0xa82818 },
    { g: C(0.28, 0.78, -1.12, 1.38, 0.35, 'y', 10), c: 0xc44820 }, { g: B(0.55, 0.48, 0.62, -1.12, 1.26, -0.35), c: ORANGE },
    { g: B(0.62, 0.34, 0.7, -0.78, 1.72, 0), c: 0xd9a224 },
    { g: B(0.22, 0.22, 0.22, -0.78, 1.98, 0), c: 0xff2210, p: 9 },
  );
  return build(o, 0, 2.0);
}

// Origin sits 1.58 above the wheel bottoms; the rear ramp is a separate mesh hinged at CHINOOK_HINGE.
export const CHINOOK_GEAR = 1.58, CHINOOK_HINGE: [number, number] = [-4.0, -0.8], CHINOOK_ROTORS: [number, number][] = [[3.9, 1.88], [-4.0, 2.6]], CHINOOK_RAMP_OPEN = 1.25;
export function chinookBody() {
  const S = [1, -1];
  const o: P[] = [
    { g: B(8.6, 1.6, 1.7, 0.3, 0, 0), c: CAMO, m: 0.32 },
    { g: B(8.4, 0.3, 1.42, 0.3, 0.92, 0), c: CAMO_D, m: 0.32 }, { g: B(8.4, 0.26, 1.45, 0.3, -0.88, 0), c: CAMO_D, m: 0.32 },
    { g: X([[4.55, -0.94], [5.05, -0.85], [5.5, -0.35], [5.45, 0.15], [5.0, 0.78], [4.55, 0.92]], 1.62), c: CAMO, m: 0.32 },
    { g: X([[4.85, 0.12], [5.36, 0.2], [4.98, 0.7], [4.62, 0.74]], 1.66), c: GLASS, p: 7 },
    { g: X([[4.6, -0.22], [5.1, -0.28], [5.36, -0.06], [4.6, 0.04]], 1.64), c: GLASS, p: 7 },
    { g: B(0.03, 1.45, 1.5, -4.02, -0.05, 0), c: DARK },
    { g: B(1.22, 0.46, 1.7, -4.6, 0.58, 0), c: CAMO, m: 0.32 },
    { g: X([[3.0, 0.9], [4.6, 0.9], [4.55, 1.3], [3.5, 1.5], [3.0, 1.2]], 0.75), c: CAMO_D, m: 0.32 },
    { g: C(0.13, 0.36, 3.9, 1.66, 0, 'y', 10), c: METAL, p: 8 }, { g: C(0.28, 0.12, 3.9, 1.82, 0, 'y', 12), c: DARK },
    { g: X([[-2.6, 0.8], [-5.2, 0.8], [-5.2, 1.5], [-4.7, 2.25], [-3.3, 2.2], [-2.6, 1.2]], 0.9), c: CAMO, m: 0.32 },
    { g: C(0.13, 0.36, -4.0, 2.38, 0, 'y', 10), c: METAL, p: 8 }, { g: C(0.28, 0.12, -4.0, 2.54, 0, 'y', 12), c: DARK },
    { g: B(7.6, 0.14, 1.72, -0.2, 0.55, 0), c: CAMO, m: 1 },
    ...[2.8, 1.7, 0.6, -0.5, -1.6, -2.7].map((x) => ({ g: B(0.3, 0.3, 1.74, x, 0.22, 0), c: GLASS, p: 7 })),
    { g: B(0.75, 1.15, 0.04, 3.55, -0.22, 0.86), c: CAMO_D, m: 0.32 },
    { g: B(0.3, 0.06, 0.05, 3.75, -0.22, 0.89), c: METAL, p: 8 },
    { g: B(0.06, 0.06, 0.06, -5.22, 1.7, 0), c: 0xffffff, p: 11 }, { g: B(0.12, 0.06, 0.12, 0.3, -1.04, 0), c: 0xff2010, p: 9 },
    { g: C(0.03, 0.9, 5.2, -0.55, 0.45, 'x', 6), c: METAL, p: 8 },
  ];
  for (const s of S) o.push(
    { g: C(0.3, 1.7, -3.6, 1.55, s * 0.7, 'x', 12), c: CAMO_D, m: 0.32 },
    { g: C(0.21, 0.08, -2.72, 1.55, s * 0.7, 'x', 10), c: DARK }, { g: C(0.23, 0.26, -4.55, 1.55, s * 0.7, 'x', 10, 0.18), c: METAL, p: 8 },
    { g: B(0.5, 0.12, 0.3, -3.2, 1.25, s * 0.52), c: CAMO_D, m: 0.32 },
    { g: B(4.6, 0.55, 0.34, -0.4, -0.58, s * 1.0), c: CAMO_D, m: 0.32 }, { g: E(0.28, 1.9, -0.58, s * 1.0, 1.2, 0.98, 0.62, 8, 6), c: CAMO_D, m: 0.32 },
    { g: B(0.1, 0.48, 0.1, 3.3, -1.04, s * 0.58), c: DARK }, { g: C(0.26, 0.2, 3.3, -1.32, s * 0.64, 'z', 10), c: WHEEL },
    { g: B(0.12, 0.42, 0.12, -2.8, -1.04, s * 1.0), c: DARK }, { g: C(0.28, 0.24, -2.8, -1.3, s * 1.08, 'z', 10), c: WHEEL },
    { g: B(0.1, 0.1, 0.06, -0.4, -0.58, s * 1.19), c: s > 0 ? 0xff2010 : 0x20ff40, p: s > 0 ? 9 : 10 },
  );
  return build(o, -1.6, 2.6, 0.7);
}
export function chinookRamp() {
  const plate = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).rotateZ(0.81);
  const o: P[] = [
    { g: plate(0.1, 1.66, 1.6, 0, 0.83, 0), c: CAMO_D, m: 0.32 },
    { g: plate(0.03, 1.6, 1.3, 0.06, 0.83, 0), c: 0x5a5e5c },
    { g: plate(0.12, 1.66, 0.08, 0.04, 0.83, 0.76), c: METAL, p: 8 }, { g: plate(0.12, 1.66, 0.08, 0.04, 0.83, -0.76), c: METAL, p: 8 },
  ];
  return build(o, -1, 1.2, 0.7);
}
