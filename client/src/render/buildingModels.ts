import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, cyl, E, finish, type Part, X } from './models';

const tri = (pos: number[], col: number[], p: number[][], r: number) => { for (const v of p) { pos.push(...v); col.push(r, 0, 0); } };

function raw(pos: number[], col: number[], inner?: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (inner) g.setAttribute('aIn', new THREE.Float32BufferAttribute(inner, 1));
  g.computeVertexNormals(); return g;
}

export function roofGable() {
  const pos: number[] = [], col: number[] = [], H = 1, a = -0.5, b = 0.5;
  tri(pos, col, [[a, 0, 0.5], [b, 0, 0.5], [b, H, 0], [a, 0, 0.5], [b, H, 0], [a, H, 0]], 0);
  tri(pos, col, [[b, 0, -0.5], [a, 0, -0.5], [a, H, 0], [b, 0, -0.5], [a, H, 0], [b, H, 0]], 0);
  tri(pos, col, [[b, 0, 0.5], [b, 0, -0.5], [b, H, 0]], 1); tri(pos, col, [[a, 0, -0.5], [a, 0, 0.5], [a, H, 0]], 1);
  tri(pos, col, [[a, 0, 0.5], [b, 0, 0.5], [b, -0.18, 0.5], [a, 0, 0.5], [b, -0.18, 0.5], [a, -0.18, 0.5]], 0.5);
  tri(pos, col, [[b, 0, -0.5], [a, 0, -0.5], [a, -0.18, -0.5], [b, 0, -0.5], [a, -0.18, -0.5], [b, -0.18, -0.5]], 0.5);
  return raw(pos, col);
}

export function roofFlat() {
  const pos: number[] = [], col: number[] = [], inner: number[] = [], S = 0.5, T = 0.26, P = 0.9;
  const quad = (a: number[], b: number[], c: number[], d: number[], ia: number, ib: number, ic: number, id: number) => {
    for (const [v, i] of [[a, ia], [b, ib], [c, ic], [a, ia], [c, ic], [d, id]] as [number[], number][]) { pos.push(...v); col.push(0.5, 0, 0); inner.push(i); }
  };
  quad([-S, T, S], [S, T, S], [S, T, -S], [-S, T, -S], 0, 0, 0, 0);
  quad([-S, 0, -S], [S, 0, -S], [S, 0, S], [-S, 0, S], 0, 0, 0, 0);
  for (const [x0, z0, x1, z1] of [[-S, S, S, S], [S, S, S, -S], [S, -S, -S, -S], [-S, -S, -S, S]]) {
    quad([x0, 0, z0], [x1, 0, z1], [x1, P, z1], [x0, P, z0], 0, 0, 0, 0);
    quad([x0, P, z0], [x1, P, z1], [x1, P, z1], [x0, P, z0], 0, 0, 1, 1);
    quad([x1, T, z1], [x0, T, z0], [x0, P, z0], [x1, P, z1], 1, 1, 1, 1);
  }
  const g = raw(pos, col, inner); return g;
}

export function roofArch() {
  const pos: number[] = [], col: number[] = [], segs = 10, a = -0.5, b = 0.5;
  for (let i = 0; i < segs; i++) {
    const t0 = (i / segs) * Math.PI, t1 = ((i + 1) / segs) * Math.PI;
    const z0 = 0.5 * Math.cos(t0), y0 = Math.sin(t0), z1 = 0.5 * Math.cos(t1), y1 = Math.sin(t1);
    tri(pos, col, [[a, y0, z0], [b, y0, z0], [b, y1, z1], [a, y0, z0], [b, y1, z1], [a, y1, z1]], 0);
    tri(pos, col, [[b, 0, 0], [b, y0, z0], [b, y1, z1]], 1);
    tri(pos, col, [[a, 0, 0], [a, y1, z1], [a, y0, z0]], 1);
  }
  return raw(pos, col);
}

export function roofTiered() {
  const pos: number[] = [], col: number[] = [], a = -0.5, b = 0.5;
  const tier = (y0: number, y1: number, s0: number, s1: number, x0: number, x1: number) => {
    tri(pos, col, [
      [x0, y0, s0], [x1, y0, s0], [x1 * 0.92, y1, s1], [x0, y0, s0], [x1 * 0.92, y1, s1], [x0 * 0.92, y1, s1],
      [x1, y0, -s0], [x0, y0, -s0], [x0 * 0.92, y1, -s1], [x1, y0, -s0], [x0 * 0.92, y1, -s1], [x1 * 0.92, y1, -s1],
      [x1, y0, s0], [x1, y0, -s0], [x1 * 0.92, y1, -s1], [x1, y0, s0], [x1 * 0.92, y1, -s1], [x1 * 0.92, y1, s1],
      [x0, y0, -s0], [x0, y0, s0], [x0 * 0.92, y1, s1], [x0, y0, -s0], [x0 * 0.92, y1, s1], [x0 * 0.92, y1, -s1],
    ], 0);
  };
  tier(0, 0.45, 0.56, 0.34, a * 1.08, b * 1.08);
  tier(0.45, 1.05, 0.38, 0.04, a * 0.88, b * 0.88);
  tri(pos, col, [[a * 0.82, 1.05, 0.04], [b * 0.82, 1.05, 0.04], [b * 0.82, 1.05, -0.04], [a * 0.82, 1.05, 0.04], [b * 0.82, 1.05, -0.04], [a * 0.82, 1.05, -0.04]], 0.5);
  return raw(pos, col);
}

export function roofSawtooth() {
  const pos: number[] = [], col: number[] = [], bays = 3, a = -0.5, b = 0.5;
  for (let i = 0; i < bays; i++) {
    const x0 = a + (i / bays), x1 = a + ((i + 1) / bays), xPeak = x0 + 0.22 / bays;
    tri(pos, col, [[xPeak, 1.0, 0.5], [x1, 0, 0.5], [x1, 0, -0.5], [xPeak, 1.0, 0.5], [x1, 0, -0.5], [xPeak, 1.0, -0.5]], 0);
    tri(pos, col, [[x0, 0, 0.5], [xPeak, 1.0, 0.5], [xPeak, 1.0, -0.5], [x0, 0, 0.5], [xPeak, 1.0, -0.5], [x0, 0, -0.5]], 0.5);
    tri(pos, col, [[x0, 0, 0.5], [x1, 0, 0.5], [xPeak, 1.0, 0.5]], 1);
    tri(pos, col, [[x1, 0, -0.5], [x0, 0, -0.5], [xPeak, 1.0, -0.5]], 1);
  }
  return raw(pos, col);
}

const BRICK = 0x8a4636, CONC = 0x9a9a96, METAL = 0x55606a, DARK = 0x2a2d30;

export const propChimney = () => finish([{ g: box(0.7, 1.7, 0.7, 0, 0.85, 0), color: BRICK }, { g: box(0.95, 0.18, 0.95, 0, 1.75, 0), color: CONC }, { g: box(0.45, 0.1, 0.45, 0, 1.86, 0), color: DARK }]);
export const propAC = () => finish([{ g: box(1.3, 0.7, 1.0, 0, 0.35, 0), color: 0xb7bcc0 }, { g: cyl(0.36, 0.06, 0.2, 0.72, 0, 'y', 12), color: DARK }, { g: box(1.3, 0.06, 1.0, 0, 0.03, 0), color: METAL }]);
export const propTank = () => {
  const parts: Part[] = [{ g: cyl(0.9, 1.5, 0, 1.9, 0, 'y', 14), color: 0x7a5a3c }, { g: cyl(0.2, 0.3, 0, 2.8, 0, 'y', 8, 0.9), color: 0x5a4430 }];
  for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]]) parts.push({ g: box(0.1, 1.2, 0.1, x, 0.6, z), color: DARK });
  return finish(parts);
};
export const propBulkhead = () => finish([{ g: box(1.8, 1.3, 1.6, 0, 0.65, 0), color: CONC }, { g: box(0.5, 0.9, 0.08, 0, 0.45, 0.83), color: DARK }, { g: box(1.9, 0.1, 1.7, 0, 1.33, 0), color: 0x6a6a66 }]);
export const propMast = () => finish([
  { g: cyl(0.07, 5.5, 0, 2.75, 0, 'y', 6), color: 0xc9ccd0 }, { g: box(1.5, 0.9, 0.05, 0.78, 4.9, 0), color: 0xffffff, mask: 1 }, { g: new THREE.SphereGeometry(0.12, 6, 4).translate(0, 5.55, 0), color: 0xe8e8e8 },
]);
export const propAntenna = () => {
  const parts: Part[] = [{ g: cyl(0.12, 7, 0, 3.5, 0, 'y', 6, 0.2), color: 0xb8bcc2 }, { g: new THREE.SphereGeometry(0.2, 8, 6).translate(0, 7.1, 0), color: 0xff3a2a, mask: 3 }];
  for (const y of [2.5, 4.2, 5.5]) parts.push({ g: box(1.4, 0.06, 0.06, 0, y, 0), color: 0xb8bcc2 }, { g: box(0.06, 0.06, 1.0, 0, y + 0.15, 0), color: 0xb8bcc2 });
  parts.push({ g: box(2.4, 0.5, 2.4, 0, 0.25, 0), color: CONC });
  return finish(parts);
};
export const propStack = () => finish([{ g: cyl(0.7, 7.5, 0, 3.75, 0, 'y', 12, 0.95), color: 0x8a8a84 }, { g: cyl(0.78, 0.5, 0, 6.6, 0, 'y', 12), color: 0xffffff, mask: 1 }, { g: cyl(0.74, 0.3, 0, 7.55, 0, 'y', 12), color: DARK }]);
export const propDish = () => finish([
  { g: box(1.4, 0.8, 1.4, 0, 0.4, 0), color: CONC }, { g: cyl(0.1, 1.4, 0, 1.4, 0, 'y', 6), color: METAL },
  { g: new THREE.SphereGeometry(1.0, 12, 6, 0, Math.PI * 2, 0, 1.0).rotateX(Math.PI + 0.55).translate(0, 2.3, 0.2), color: 0xd8dadc },
]);
export const propVent = () => finish([{ g: box(0.9, 0.5, 0.9, 0, 0.25, 0), color: METAL }, { g: cyl(0.3, 0.5, 0, 0.7, 0, 'y', 10), color: 0x6c7680 }]);
export const propCanopy = () => finish([{ g: box(2.6, 0.12, 1.4, 0, 0.06, 0), color: 0x3a3a3c }, { g: box(0.08, 1.0, 0.08, -1.2, -0.5, 0.6), color: DARK }, { g: box(0.08, 1.0, 0.08, 1.2, -0.5, 0.6), color: DARK }]);
export const propRadarBase = () => finish([{ g: box(1.6, 0.6, 1.6, 0, 0.3, 0), color: CONC }, { g: cyl(0.22, 1.4, 0, 1.3, 0, 'y', 12), color: METAL }, { g: cyl(0.4, 0.25, 0, 2.05, 0, 'y', 14), color: DARK }]);
export const propRadar = () => finish([
  { g: box(0.3, 0.3, 0.5, 0, 0.15, 0), color: METAL }, { g: new THREE.CylinderGeometry(3.0, 3.0, 0.9, 20, 1, true, -0.6, 1.2).translate(0, 0.75, -3.0), color: 0xe2e4e6 }, { g: box(3.6, 0.12, 0.6, 0, 0.3, -0.05), color: 0xc8cacc },
  { g: box(0.08, 0.6, 0.6, 0, 0.55, 0.15), color: DARK }, { g: box(3.62, 0.08, 0.14, 0, 1.2, -0.25), color: 0xffffff, mask: 1 },
]);
export const propDome = () => finish([{ g: cyl(1.45, 0.5, 0, 0.25, 0, 'y', 24), color: 0x8a9096 }, { g: new THREE.SphereGeometry(1.4, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.5, 0), color: 0xeef0f2 }, { g: cyl(1.42, 0.12, 0, 0.55, 0, 'y', 24), color: 0xffffff, mask: 1 }]);
export const propArray = () => {
  const parts: Part[] = [{ g: box(2.2, 0.25, 1.0, 0, 0.12, 0), color: CONC }];
  for (const x of [-0.8, -0.27, 0.27, 0.8]) parts.push({ g: cyl(0.04, 2.6 + Math.abs(x), x, 1.3 + Math.abs(x) * 0.5, 0, 'y', 4), color: 0xb8bcc2 }, { g: box(0.5, 0.04, 0.04, x, 2.2, 0), color: 0xb8bcc2 });
  parts.push({ g: new THREE.SphereGeometry(0.1, 6, 4).translate(0.8, 3.5, 0), color: 0xff3020, mask: 3 });
  return finish(parts);
};
export const propSign = () => finish([
  { g: box(0.1, 1.2, 0.1, -1.3, 0.6, 0), color: DARK }, { g: box(0.1, 1.2, 0.1, 1.3, 0.6, 0), color: DARK },
  { g: box(3.2, 1.1, 0.14, 0, 1.6, 0), color: 0xffffff, mask: 1 }, { g: box(2.6, 0.35, 0.16, 0, 1.6, 0), color: 0xfff2d0, mask: 2 },
]);
export const propBay = () => {
  const parts: Part[] = [{ g: box(7.6, 0.16, 2.6, 0, 2.3, 1.3), color: 0x4a4e52 }, { g: box(7.7, 0.22, 0.12, 0, 2.2, 2.6), color: 0xffffff, mask: 1 }, { g: box(7.8, 0.9, 1.6, 0, 0.45, 0.8), color: 0x8a8a84 }];
  for (const x of [-3.6, 0, 3.6]) parts.push({ g: box(0.14, 2.3, 0.14, x, 1.15, 2.5), color: 0xd0a020 });
  for (const x of [-2.4, 2.4]) parts.push({ g: box(1.0, 0.25, 0.4, x, 2.1, 1.8), color: 0xfff0c8, mask: 2 });
  return finish(parts);
};
export const propCargo = () => {
  const parts: Part[] = [];
  for (const [x, y, z, c] of [[0, 0, 0, 0x8a3020], [0, 2.2, 0, 0x2a5080], [0, 0, 2.3, 0x3a6a3a]] as const) parts.push({ g: box(4.4, 2.1, 2.1, x, y + 1.05, z), color: c }, { g: box(0.06, 2.0, 2.14, x + 2.2, y + 1.05, z), color: DARK });
  for (const [x, z] of [[3.4, -0.4], [3.4, 0.9], [4.6, 0.2]]) parts.push({ g: box(1.1, 1.0, 1.1, x, 0.5, z), color: 0x8a6a3e }, { g: box(0.08, 1.0, 1.15, x, 0.5, z), color: 0x6b5030 });
  return finish(parts);
};
export const propGantry = () => finish([
  { g: box(0.25, 4.4, 0.25, -2.4, 2.2, -1.6), color: 0xd0a020 }, { g: box(0.25, 4.4, 0.25, -2.4, 2.2, 1.6), color: 0xd0a020 },
  { g: box(0.25, 4.4, 0.25, 2.4, 2.2, -1.6), color: 0xd0a020 }, { g: box(0.25, 4.4, 0.25, 2.4, 2.2, 1.6), color: 0xd0a020 },
  { g: box(5.2, 0.35, 0.4, 0, 4.5, -1.6), color: 0xe0b020 }, { g: box(5.2, 0.35, 0.4, 0, 4.5, 1.6), color: 0xe0b020 },
  { g: box(0.9, 0.5, 3.6, 0.8, 4.55, 0), color: 0x3a3d42 }, { g: cyl(0.03, 2.0, 0.8, 3.3, 0, 'y', 4), color: DARK }, { g: box(1.2, 0.15, 0.7, 0.8, 2.25, 0), color: 0x3a3d42 },
]);
export const propBlink = () => finish([{ g: cyl(0.05, 0.8, 0, 0.4, 0, 'y', 4), color: DARK }, { g: new THREE.SphereGeometry(0.14, 6, 4).translate(0, 0.85, 0), color: 0xff2a1a, mask: 3 }]);
export const propLamp = () => finish([
  { g: cyl(0.07, 4.2, 0, 2.1, 0, 'y', 6, 0.05), color: 0x2e3236 }, { g: cyl(0.14, 0.4, 0, 0.2, 0, 'y', 6), color: 0x2e3236 },
  { g: box(0.06, 0.06, 1.0, 0, 4.15, 0.45), color: 0x2e3236 }, { g: box(0.32, 0.12, 0.55, 0, 4.1, 0.95), color: 0x3a3e42 }, { g: box(0.24, 0.04, 0.4, 0, 4.03, 0.95), color: 0xffe2b0, mask: 2 },
]);
export const propBench = () => finish([{ g: box(1.6, 0.08, 0.5, 0, 0.5, 0), color: 0x7a5a3c }, { g: box(1.6, 0.45, 0.08, 0, 0.8, -0.25), color: 0x7a5a3c }, { g: box(0.1, 0.5, 0.45, -0.7, 0.25, 0), color: DARK }, { g: box(0.1, 0.5, 0.45, 0.7, 0.25, 0), color: DARK }]);
export const propBin = () => finish([{ g: cyl(0.3, 0.9, 0, 0.45, 0, 'y', 8, 0.26), color: 0x2f5a3a }, { g: cyl(0.33, 0.1, 0, 0.92, 0, 'y', 8), color: DARK }]);
export const propBusStop = () => finish([
  { g: box(2.6, 0.1, 1.3, 0, 2.3, 0), color: 0x4a5258 }, { g: box(2.5, 0.06, 1.2, 0, 2.38, 0), color: 0x8a9298 }, { g: box(0.08, 2.3, 0.08, -1.2, 1.15, 0.55), color: DARK }, { g: box(0.08, 2.3, 0.08, 1.2, 1.15, 0.55), color: DARK },
  { g: box(2.4, 1.6, 0.04, 0, 1.2, -0.58), color: 0xffffff, mask: 1 }, { g: box(1.6, 0.45, 0.05, 0, 1.9, -0.6), color: 0xffe2b0, mask: 2 }, { g: box(2.2, 0.08, 0.4, 0, 0.5, -0.2), color: 0x7a5a3c },
]);
export const propFence = () => {
  const parts: Part[] = [{ g: box(2.6, 0.07, 0.06, 0, 0.75, 0), color: 0xb8b2a0 }, { g: box(2.6, 0.07, 0.06, 0, 0.35, 0), color: 0xb8b2a0 }];
  for (const x of [-1.2, -0.4, 0.4, 1.2]) parts.push({ g: box(0.09, 1.0, 0.09, x, 0.5, 0), color: 0xa39c8a });
  return finish(parts);
};
export const propWreck = () => {
  const parts: Part[] = [{ g: box(2.4, 0.6, 1.2, 0, 0.5, 0), color: 0x2a2624 }, { g: box(1.3, 0.55, 1.1, -0.2, 1.05, 0), color: 0x1f1b19 }, { g: box(1.35, 0.05, 1.0, -0.2, 1.36, 0), color: 0x111111 }];
  for (const [x, z] of [[-0.8, -0.62], [0.8, -0.62], [-0.8, 0.62], [0.8, 0.62]]) parts.push({ g: cyl(0.3, 0.22, x, 0.3, z, 'z', 8), color: DARK });
  return finish(parts);
};
export const propPadLight =() => finish([{ g: cyl(0.12, 0.5, 0, 0.25, 0, 'y', 6), color: DARK }, { g: new THREE.SphereGeometry(0.16, 6, 4).translate(0, 0.55, 0), color: 0xffb02a, mask: 3 }]);

const YEL = 0xe0b020, STEEL = 0xa9adb0, WOOD = 0x8a6a3e;
const rod = (a: number[], b: number[], r = 0.03) => {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
  return new THREE.BoxGeometry(r * 2, L, r * 2).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
};
export const propRubble = (rebar: boolean, seed: number) => {
  let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const p: Part[] = [{ g: E(1.05, 0, 0, 0, 1, 0.42, 1, 10, 5, true), color: 0x7a7670, mask: 0.35 }];
  for (let n = 0; n < 14; n++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 0.95, w = 0.25 + r() * 0.45;
    const g = new THREE.BoxGeometry(w, 0.12 + r() * 0.3, w * (0.5 + r())).rotateX((r() - 0.5) * 1.2).rotateY(r() * 3.14).rotateZ((r() - 0.5) * 1.2);
    p.push({ g: g.translate(Math.cos(a) * d, (1 - d) * 0.42 + 0.05, Math.sin(a) * d), color: r() < 0.25 ? 0x6c6862 : CONC, mask: 0.5 });
  }
  if (rebar) {
    p.push({ g: box(1.3, 0.14, 0.9, 0.2, 0.4, -0.1, 0.45), color: CONC, mask: 0.5 });
    for (let n = 0; n < 5; n++) { const z = -0.45 + n * 0.22, x = 0.75 + r() * 0.1; p.push({ g: rod([x - 0.1, 0.62, z], [x + 0.35 + r() * 0.3, 0.9 + r() * 0.5, z + (r() - 0.5) * 0.4], 0.022), color: 0x5a3a26 }); }
  }
  return finish(p);
};
export const propScaffold = () => {
  const p: Part[] = [];
  for (const x of [-0.97, 0.97]) for (const z of [0, 0.62]) p.push({ g: box(0.07, 2.2, 0.07, x, 1.1, z), color: STEEL });
  for (const y of [1.1, 2.15]) for (const z of [0, 0.62]) p.push({ g: box(2.0, 0.06, 0.06, 0, y, z), color: STEEL });
  p.push({ g: rod([-0.97, 0.05, 0.64], [0.97, 2.15, 0.64]), color: STEEL }, { g: box(2.0, 0.07, 0.66, 0, 2.18, 0.31), color: WOOD });
  p.push({ g: box(2.0, 0.2, 0.04, 0, 2.31, 0.65), color: YEL }, { g: box(1.94, 0.36, 0.02, 0, 1.55, 0.66), color: 0xd8641c, mask: 1 });
  return finish(p);
};
export const propCraneMast = () => {
  const p: Part[] = [{ g: box(1.7, 0.6, 1.7, 0, 0.3, 0), color: CONC }];
  for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [0.4, 0.4], [-0.4, 0.4]]) p.push({ g: box(0.11, 10, 0.11, x, 5, z), color: YEL });
  for (let y = 1; y < 9.6; y += 1.1) for (const s of [-1, 1]) p.push({ g: box(0.9, 0.06, 0.06, 0, y, s * 0.4), color: YEL }, { g: box(0.06, 0.06, 0.9, s * 0.4, y, 0), color: YEL }, { g: rod([-0.4, y, s * 0.4], [0.4, y + 1.1, s * 0.4]), color: YEL }, { g: rod([s * 0.4, y, -0.4], [s * 0.4, y + 1.1, 0.4]), color: YEL });
  return finish(p);
};
export const propCraneJib = () => finish([
  { g: box(1.0, 0.8, 1.0, 0, 0.4, 0), color: 0x3a3d42 }, { g: box(0.8, 0.75, 0.8, 0.55, 0.4, 0.85), color: 0xe8e4d8 }, { g: box(0.06, 0.4, 0.7, 0.96, 0.5, 0.85), color: 0x18242c },
  { g: box(10, 0.42, 0.5, 5.3, 0.95, 0), color: YEL }, { g: box(4.2, 0.4, 0.6, -2.2, 0.95, 0), color: YEL }, { g: box(1.3, 1.3, 1.0, -3.7, 0.5, 0), color: CONC },
  { g: box(0.3, 2.8, 0.3, 0, 2.4, 0), color: YEL }, { g: rod([0, 3.7, 0], [9.6, 1.15, 0], 0.025), color: DARK }, { g: rod([0, 3.7, 0], [-3.8, 1.15, 0], 0.025), color: DARK },
  { g: box(0.6, 0.3, 0.6, 7, 0.62, 0), color: DARK }, { g: cyl(0.025, 5.0, 7, -1.95, 0, 'y', 4), color: DARK }, { g: box(0.4, 0.45, 0.3, 7, -4.65, 0), color: 0xc03020 },
  { g: box(2.4, 0.22, 0.28, 7, -5.0, 0), color: 0x6a6e72 }, { g: new THREE.SphereGeometry(0.16, 6, 4).translate(0, 3.9, 0), color: 0xff2a1a, mask: 3 },
]);
export const propChute = () => {
  const p: Part[] = [{ g: new THREE.SphereGeometry(2.0, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1).translate(0, 4.5, 0), color: 0xd8d2b8 }, { g: cyl(2.0, 0.22, 0, 4.6, 0, 'y', 14), color: 0xffffff, mask: 1 }];
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) p.push({ g: rod([x * 0.45, 1.1, z * 0.45], [x * 1.4, 4.5, z * 1.4], 0.02), color: 0x2a2a28 });
  return finish(p);
};
export const propDropCrate = () => finish([{ g: box(1.1, 1.1, 1.1, 0, 0.55, 0), color: 0x6a7a4a }, { g: box(1.14, 0.14, 1.14, 0, 0.55, 0), color: 0x2a2e20 }, { g: box(0.14, 1.14, 1.14, 0, 0.55, 0), color: 0x2a2e20 }, { g: box(0.5, 0.3, 0.02, 0.2, 0.8, 0.57), color: 0xe8e0c8 }]);
export const propGear = () => {
  const p: Part[] = [{ g: cyl(0.7, 0.24, 0, 0, 0, 'z', 16), color: 0xffffff, mask: 5 }, { g: cyl(0.3, 0.32, 0, 0, 0, 'z', 10), color: 0x2a2d30 }];
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; p.push({ g: box(0.34, 0.3, 0.24, Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0, a), color: 0xffffff, mask: 5 }); }
  return finish(p);
};
export const propCoin = () => {
  const p: Part[] = [{ g: cyl(0.09, 3.0, 0, 1.5, 0, 'y', 8), color: 0x8a8d90 }, { g: cyl(0.85, 0.16, 0, 3.75, 0, 'z', 24), color: 0xe8b830, mask: 2 }, { g: cyl(0.95, 0.1, 0, 3.75, 0, 'z', 24), color: 0xa87818 }];
  for (const [w, h, x, y] of [[0.12, 1.2, 0, 3.75], [0.5, 0.12, 0, 4.05], [0.5, 0.12, 0, 3.75], [0.5, 0.12, 0, 3.45], [0.12, 0.3, -0.19, 3.9], [0.12, 0.3, 0.19, 3.6]]) p.push({ g: box(w, h, 0.22, x, y, 0), color: 0x6a4208 });
  return finish(p);
};
export const propStall = () => {
  const p: Part[] = [{ g: box(2.6, 0.8, 1.1, 0, 0.4, 0), color: WOOD }, { g: box(2.7, 0.06, 1.2, 0, 0.82, 0), color: 0x6b5030 }];
  for (const [x, z] of [[-1.25, -0.5], [1.25, -0.5], [-1.25, 0.55], [1.25, 0.55]]) p.push({ g: box(0.08, z < 0 ? 2.5 : 2.1, 0.08, x, z < 0 ? 1.25 : 1.05, z), color: 0x4a3524 });
  for (let i = 0; i < 4; i++) p.push({ g: new THREE.BoxGeometry(0.7, 0.06, 1.7).rotateX(0.32).translate(-1.05 + i * 0.7, 2.28, 0.08), color: i % 2 ? 0xf0ece0 : 0xffffff, mask: i % 2 ? 0 : 1 });
  for (const [x, z, c] of [[-0.9, -0.2, 0xe08020], [-0.35, 0.15, 0x6a9a30], [0.25, -0.15, 0xb02a20], [0.85, 0.2, 0xe0c040]] as const) p.push({ g: E(0.28, x, 0.92, z, 1, 0.55, 0.8, 8, 4), color: c });
  for (const [x, y, z] of [[-1.75, 0.25, 0.2], [-1.75, 0.75, 0.2], [1.8, 0.25, -0.1], [-1.75, 0.25, -0.5]]) p.push({ g: box(0.55, 0.48, 0.55, x, y, z), color: 0x9a7444 }, { g: box(0.57, 0.08, 0.57, x, y + 0.12, z), color: 0x6b5030 });
  p.push({ g: E(0.32, 1.75, 0.3, 0.45, 1, 0.9, 1, 8, 5), color: 0xc8b088 });
  return finish(p);
};

const trunk = (h: number, r = 0.18) => ({ g: cyl(r, h, 0, h / 2, 0, 'y', 6, r * 0.65), color: 0x4a3524 } as Part);
const blob = (r: number, x: number, y: number, z: number, sy = 1) => ({ g: new THREE.IcosahedronGeometry(r, 1).scale(1, sy, 1).translate(x, y, z), color: 0xffffff } as Part);

function tint(g: THREE.BufferGeometry, fn: (y: number, i: number) => [number, number, number]) {
  const p = g.attributes.position, c = g.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const [r, gg, b] = fn(p.getY(i), i); c.setXYZ(i, r, gg, b); } return g;
}
const leaf = (g: THREE.BufferGeometry, dark: number, light: number, y0: number, y1: number, trunkCol = 0x4a3524) => {
  const d = new THREE.Color(dark), l = new THREE.Color(light), t = new THREE.Color(), tr = new THREE.Color(trunkCol);
  return tint(g, (y) => { if (y < y0) return [tr.r, tr.g, tr.b]; t.copy(d).lerp(l, Math.min(1, Math.max(0, (y - y0) / (y1 - y0)))); return [t.r, t.g, t.b]; });
};

export const treePine = () => leaf(finish([trunk(1.6, 0.22),
  { g: new THREE.ConeGeometry(2.0, 3.0, 14).translate(0, 2.8, 0), color: 0xffffff }, { g: new THREE.ConeGeometry(1.6, 2.6, 14).translate(0, 4.4, 0), color: 0xffffff }, { g: new THREE.ConeGeometry(1.1, 2.4, 14).translate(0, 6.0, 0), color: 0xffffff }]),
  0x1d3a1c, 0x3f6a30, 1.25, 7);
export const treeOak = () => leaf(finish([trunk(2.4, 0.28), blob(2.1, 0, 4.2, 0, 0.85), blob(1.5, 1.2, 3.6, 0.4), blob(1.4, -1.0, 3.8, -0.6), blob(1.2, 0.2, 5.4, 0.3)]), 0x2f4a1c, 0x6c8f34, 2.4, 6.4);
export const treeBirch = () => leaf(finish([{ g: cyl(0.14, 3.4, 0, 1.7, 0, 'y', 6, 0.09), color: 0xd8d6cc }, blob(1.2, 0, 3.8, 0, 1.3), blob(0.9, 0.5, 3.0, 0.2, 1.1)]), 0x4a6a22, 0x9ab43c, 2.6, 5.4, 0xd8d6cc);
export const bush = () => leaf(finish([blob(0.9, 0, 0.6, 0, 0.7), blob(0.7, 0.7, 0.45, 0.2, 0.7), blob(0.6, -0.6, 0.4, -0.3, 0.7)]), 0x2a3d18, 0x5a7a2a, 0.2, 1.2);
export const rock = () => {
  const g = new THREE.IcosahedronGeometry(1, 1).scale(1, 0.62, 0.85), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), s = 0.82 + 0.36 * (Math.abs(Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 43758.5) % 1);
    p.setXYZ(i, x * s, y * s, z * s);
  }
  g.computeVertexNormals();
  return finish([{ g: g.translate(0, 0.45, 0), color: 0x95866c }]);
};
export const cactus = () => finish([
  { g: cyl(0.32, 3.2, 0, 1.6, 0, 'y', 12, 0.3), color: 0x3f6b3a }, { g: new THREE.SphereGeometry(0.32, 12, 7).translate(0, 3.2, 0), color: 0x3f6b3a },
  { g: cyl(0.2, 1.1, 0.7, 1.9, 0, 'y', 10), color: 0x3f6b3a }, { g: box(0.7, 0.4, 0.4, 0.45, 1.45, 0), color: 0x3f6b3a }, { g: cyl(0.2, 0.9, -0.65, 2.3, 0, 'y', 10), color: 0x3f6b3a }, { g: box(0.6, 0.35, 0.35, -0.4, 1.85, 0), color: 0x3f6b3a },
]);
export const palm = () => {
  const parts: Part[] = [{ g: cyl(0.16, 5.5, 0, 2.75, 0, 'y', 8, 0.26), color: 0x6b5238 }, { g: new THREE.SphereGeometry(0.2, 8, 6).translate(0.1, 5.4, 0), color: 0x5a4028 }];
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2, f = new THREE.BoxGeometry(0.5, 0.05, 3.0).translate(0, 0, 1.5).rotateX(0.5 + (i % 2) * 0.2).rotateY(a).translate(0, 5.5, 0);
    parts.push({ g: f, color: 0x4d7a2a });
  }
  return finish(parts);
};
export const merge = mergeGeometries;

type Anch = [number, number];
export function facadePanel(lo = false) {
  const P: number[] = [], Nn: number[] = [], A: number[] = [], I: number[] = [];
  const quad = (vs: number[][], n: number[], mode: number, set: number) => {
    const b = P.length / 3;
    for (const [ax, du, ay, dv, d] of vs) { P.push(du, dv, d); Nn.push(...n); A.push(ax, ay, mode, set); }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const box = (set: number, mode: number, x0: Anch, x1: Anch, y0: Anch, y1: Anch, d0: number, d1: number, faces0: string) => {
    const faces = lo ? 'f' : faces0, v = (x: Anch, y: Anch, d: number) => [x[0], x[1], y[0], y[1], d];
    if (faces.includes('f')) quad([v(x0, y0, d1), v(x1, y0, d1), v(x1, y1, d1), v(x0, y1, d1)], [0, 0, 1], mode, set);
    if (faces.includes('t')) quad([v(x0, y1, d1), v(x1, y1, d1), v(x1, y1, d0), v(x0, y1, d0)], [0, 1, 0], mode, set);
    if (faces.includes('b')) quad([v(x0, y0, d0), v(x1, y0, d0), v(x1, y0, d1), v(x0, y0, d1)], [0, -1, 0], mode, set);
    if (faces.includes('l')) quad([v(x0, y0, d0), v(x0, y0, d1), v(x0, y1, d1), v(x0, y1, d0)], [-1, 0, 0], mode, set);
    if (faces.includes('r')) quad([v(x1, y0, d1), v(x1, y0, d0), v(x1, y1, d0), v(x1, y1, d1)], [1, 0, 0], mode, set);
  };
  box(1, 3, [-1, -0.07], [1, 0.07], [-1, -0.065], [-1, -0.015], 0, 0.06, 'ftblr');
  box(2, 3, [-1, -0.045], [1, 0.045], [1, 0.0], [1, 0.055], 0, 0.035, 'ftblr');
  box(3, 0, [-1, 0], [1, 0], [-1, 0], [-1, 0.035], 0, 0.03, 'ft');
  box(4, 0, [-1, 0], [1, 0], [1, -0.075], [1, 0], 0, 0.065, 'ftb');
  box(4, 0, [-1, 0], [1, 0], [1, -0.115], [1, -0.075], 0, 0.03, 'fb');
  for (const ax of [-1, 0, 1]) box(5, 1, [ax, -0.013], [ax, 0.013], [-1, 0], [1, 0], 0, 0.05, 'flr');
  box(6, 0, [-1, 0], [-1, 0.07], [-1, 0], [1, 0], 0, 0.03, 'fr');
  box(6, 0, [1, -0.07], [1, 0], [-1, 0], [1, 0], 0, 0.03, 'fl');
  box(7, 3, [-1, -0.135], [-1, -0.05], [-1, -0.02], [1, 0.02], 0, 0.022, 'fl');
  box(7, 3, [1, 0.05], [1, 0.135], [-1, -0.02], [1, 0.02], 0, 0.022, 'fr');
  quad([[-1, 0.03, 1, -0.31, 0.27], [1, -0.03, 1, -0.31, 0.27], [1, -0.03, 1, -0.16, 0], [-1, 0.03, 1, -0.16, 0]], [0, 0.87, 0.49], 0, 8);
  box(8, 0, [-1, 0.03], [1, -0.03], [1, -0.37], [1, -0.31], 0.26, 0.27, 'fb');
  box(10, 3, [-1, -0.1], [1, 0.1], [-1, -0.1], [-1, -0.065], 0, 0.2, 'ftblr');
  box(11, 3, [-1, -0.1], [1, 0.1], [-1, -0.065], [-1, 0.11], 0.188, 0.2, 'ftlr');
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
  g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I);
  return g;
}

const cloth = () => {
  const g = new THREE.PlaneGeometry(2.2, 1.3, 10, 4), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = (p.getX(i) + 1.1) / 2.2; p.setZ(i, Math.sin(u * 5) * 0.14 * u); }
  g.computeVertexNormals();
  return g.translate(1.15, 5.45, 0);
};
export const propFlag = () => finish([
  { g: cyl(0.07, 6.2, 0, 3.1, 0, 'y', 8), color: 0xd0d3d6 }, { g: new THREE.SphereGeometry(0.13, 8, 6).translate(0, 6.25, 0), color: 0xe8c04a },
  { g: cloth(), color: 0xffffff, mask: 6 },
]);

export const propSolar = () => finish([
  { g: box(0.12, 0.7, 0.12, -0.7, 0.35, 0), color: METAL }, { g: box(0.12, 0.7, 0.12, 0.7, 0.35, 0), color: METAL },
  { g: box(2.1, 0.08, 1.35, 0, 0.78, 0, 0.38), color: 0x162c4a },
  { g: box(2.16, 0.05, 1.4, 0, 0.75, 0, 0.38), color: 0xc8ccd0 },
]);

export const propBlastWall = () => finish([
  { g: box(2.6, 0.35, 1.0, 0, 0.18, 0), color: CONC },
  { g: box(2.6, 1.65, 0.32, 0, 1.0, 0), color: 0xa8a7a0 },
  { g: box(2.62, 0.14, 0.36, 0, 1.82, 0), color: 0xffffff, mask: 1 },
]);

export const propBanner = () => finish([
  { g: cyl(0.08, 5.2, 0, 2.6, 0, 'y', 8), color: DARK },
  { g: box(1.2, 0.1, 0.1, 0.65, 4.95, 0), color: 0xd8a830 },
  { g: box(0.95, 2.8, 0.06, 0.65, 3.45, 0), color: 0xffffff, mask: 1 },
  { g: box(0.75, 0.18, 0.08, 0.65, 4.5, 0), color: 0xd8a830 },
  { g: box(0.75, 0.18, 0.08, 0.65, 2.35, 0), color: 0xd8a830 },
]);

export const propStarArch = () => finish([
  { g: box(0.45, 3.2, 0.45, -1.7, 1.6, 0), color: 0x98362a },
  { g: box(0.45, 3.2, 0.45, 1.7, 1.6, 0), color: 0x98362a },
  { g: box(4.2, 0.55, 0.65, 0, 3.35, 0), color: 0x7a2a22 },
  { g: box(4.5, 0.18, 0.9, 0, 3.7, 0), color: 0xd8a830 },
  { g: cyl(0.42, 0.14, 0, 4.15, 0, 'z', 5), color: 0xe8bc38 },
]);

export const propAwning = () => finish([
  { g: cyl(0.06, 2.4, -1.3, 1.2, 0.8, 'y', 6), color: 0x6b5038 }, { g: cyl(0.06, 2.4, 1.3, 1.2, 0.8, 'y', 6), color: 0x6b5038 },
  { g: cyl(0.06, 2.7, -1.3, 1.35, -0.8, 'y', 6), color: 0x6b5038 }, { g: cyl(0.06, 2.7, 1.3, 1.35, -0.8, 'y', 6), color: 0x6b5038 },
  { g: box(3.0, 0.08, 2.0, 0, 2.55, 0, 0.18), color: 0xb8844c },
  { g: box(0.9, 0.1, 2.02, 0, 2.56, 0, 0.18), color: 0xffffff, mask: 1 },
]);

export const propMudArch = () => finish([
  { g: cyl(1.25, 0.9, 0, 0.45, 0, 'y', 12), color: 0xcab084 },
  { g: E(1.2, 0, 0.9, 0, 1, 0.95, 1, 12, 8, true), color: 0xd6bf94 },
  { g: cyl(0.06, 0.9, 0, 2.25, 0, 'y', 6), color: 0xd8a830 },
  { g: new THREE.SphereGeometry(0.14, 8, 6).translate(0, 2.45, 0), color: 0xd8a830 },
]);
export const propSandbags = () => {
  const parts: Part[] = [];
  for (let r = 0; r < 2; r++) for (let i = 0; i < 6 - r; i++) parts.push({ g: E(1, -1.6 + i * 0.64 + r * 0.32, 0.17 + r * 0.31, (i % 2) * 0.04, 0.31, 0.16, 0.25, 6, 4), color: r ? 0xa08e68 : 0x8f7f5c });
  return finish(parts);
};
export const propGunHead = () => finish([
  { g: cyl(1.25, 0.35, 0, 0.18, 0, 'y', 18), color: 0x50585e }, { g: X([[-1.2, 0.35], [0.9, 0.35], [1.1, 0.8], [0.8, 1.35], [-1.2, 1.35]], 1.7), color: 0x6e7a70 },
  { g: box(2.3, 0.12, 1.8, -0.1, 1.38, 0), color: 0xffffff, mask: 1 }, { g: cyl(0.16, 3.0, 2.3, 0.9, 0, 'x', 14), color: DARK },
  { g: cyl(0.24, 0.5, 3.7, 0.9, 0, 'x', 14), color: 0x3a3e40 }, { g: cyl(0.3, 0.12, 0.95, 0.9, 0, 'x', 14), color: 0x3a3e40 },
  { g: box(0.5, 0.35, 0.5, -0.6, 1.55, 0.4), color: 0x3a3e40 }, { g: cyl(0.2, 0.9, 0.2, 1.1, 0.95, 'z', 10), color: 0x3a3e40 },
]);
export const propMgHead = () => finish([
  { g: box(1.4, 0.7, 1.4, 0, 0.35, 0), color: 0x6a6a5c }, { g: box(1.5, 0.1, 1.5, 0, 0.72, 0), color: 0xffffff, mask: 1 },
  { g: cyl(0.06, 1.7, 1.2, 0.55, 0, 'x', 6), color: DARK }, { g: box(0.5, 0.25, 0.3, 0.4, 0.55, 0), color: 0x2e3032 },
  { g: box(0.08, 0.6, 1.0, 0.75, 0.55, 0), color: 0x55584e },
]);
export const propRocketHead = () => {
  const parts: Part[] = [{ g: cyl(0.9, 0.4, 0, 0.2, 0, 'y', 10), color: 0x5a5448 }, { g: box(1.9, 1.0, 1.6, 0.1, 1.1, 0, 0.35), color: 0x7a6a4a }, { g: box(1.95, 0.08, 1.65, 0.1, 1.64, 0, 0.35), color: 0xffffff, mask: 1 }];
  for (const y of [0.85, 1.3]) for (const z of [-0.45, 0, 0.45]) parts.push({ g: cyl(0.17, 0.2, 1.05, y + 0.32, z, 'x', 8).rotateZ(0), color: 0x1e1e1e });
  return finish(parts);
};
export const propTube = () => finish([{ g: cyl(0.085, 1.35, 0.05, 1.24, 0.14, 'x', 8), color: 0x4a5236 }, { g: new THREE.ConeGeometry(0.15, 0.35, 8).rotateZ(-Math.PI / 2).translate(0.85, 1.24, 0.14), color: 0x2f3a24 }]);
export const propSniperRifle = () => finish([
  { g: box(0.36, 0.09, 0.06, 0.08, 0.94, 0.1), color: 0x2d3228 },
  { g: cyl(0.028, 1.35, 0.88, 0.96, 0.1, 'x', 8), color: 0x1a1c1e },
  { g: box(0.12, 0.06, 0.07, 1.54, 0.96, 0.1), color: 0x2d3034 },
  { g: cyl(0.04, 0.42, 0.36, 1.05, 0.1, 'x', 8), color: 0x141618 },
  { g: box(0.04, 0.18, 0.04, 1.08, 0.85, 0.16), color: 0x222426 },
  { g: box(0.04, 0.18, 0.04, 1.08, 0.85, 0.04), color: 0x222426 },
]);
export const propCamoNet = () => finish([{ g: box(3.4, 0.08, 2.6, 0, 1.6, 0), color: 0x5b5a3a }, ...[[-1.6, -1.2], [1.6, -1.2], [1.6, 1.2], [-1.6, 1.2]].map(([x, z]) => ({ g: box(0.08, 1.6, 0.08, x, 0.8, z), color: DARK }))]);
const tierRoof = (r: number, h: number, y: number) => new THREE.ConeGeometry(r, h, 4, 1).rotateY(Math.PI / 4).translate(0, y, 0);
export const propPagoda = () => finish([
  { g: box(3.2, 1.6, 3.2, 0, 0.8, 0), color: 0xa02a1c }, { g: tierRoof(3.6, 1.7, 2.45), color: 0x1f5a48 }, { g: box(3.3, 0.16, 3.3, 0, 1.62, 0), color: 0xffffff, mask: 1 },
  { g: box(2.0, 1.3, 2.0, 0, 3.6, 0), color: 0xa02a1c }, { g: tierRoof(2.6, 1.5, 4.95), color: 0x1f5a48 },
  { g: cyl(0.09, 1.4, 0, 6.2, 0, 'y', 6), color: 0xd8a830 }, { g: new THREE.SphereGeometry(0.22, 8, 6).translate(0, 6.95, 0), color: 0xe8c040 },
]);
export const propWatchtower = () => {
  const parts: Part[] = [{ g: box(1.9, 5.0, 1.9, 0, 2.5, 0), color: 0xc8a878 }, { g: box(2.5, 0.3, 2.5, 0, 5.1, 0), color: 0xa88a5c }, { g: box(0.5, 0.7, 0.08, 0, 3.6, 0.96), color: 0x2a2420 }];
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.push({ g: box(0.5, 0.6, 0.5, x * 1.0, 5.55, z * 1.0), color: 0xc8a878 });
  parts.push({ g: box(0.06, 1.6, 1.4, 0.97, 2.0, 0), color: 0xffffff, mask: 1 }, { g: cyl(0.05, 2.2, 0.6, 6.2, 0.6, 'y', 5), color: 0x3a3028 });
  return finish(parts);
};

export const propFlakHead = () => {
  const parts: Part[] = [
    { g: cyl(1.4, 0.3, 0, 0.15, 0, 'y', 18), color: 0x50585e }, { g: X([[-0.9, 0.3], [0.8, 0.3], [0.8, 0.9], [-0.9, 1.2]], 1.5), color: 0x6e7a70 },
    { g: cyl(0.55, 0.3, 0, 1.2, 0, 'y', 14), color: 0x3a3e40 }, { g: box(1.5, 0.1, 1.4, -0.05, 1.3, 0), color: 0xffffff, mask: 1 },
  ];
  for (const z of [-0.38, 0.38]) {
    parts.push({ g: cyl(0.1, 3.0, 1.5, 0, 0, 'x', 12).rotateZ(0.5).translate(0, 1.2, z), color: 0x3e4448 }, { g: cyl(0.14, 0.4, 3.2, 0, 0, 'x', 12).rotateZ(0.5).translate(0, 1.2, z), color: 0x2a2e30 });
  }
  return finish(parts);
};
export const propHeavyGun = () => finish([
  { g: cyl(1.5, 0.4, 0, 0.2, 0, 'y', 18), color: 0x4a5056 }, { g: X([[-1.0, 0.4], [1.0, 0.4], [1.1, 1.0], [0.6, 1.85], [-0.9, 1.85]], 2.0), color: 0x5e6a60 },
  { g: box(2.0, 0.1, 2.0, -0.1, 1.9, 0), color: 0xffffff, mask: 1 }, { g: cyl(0.42, 1.2, 0.5, 1.2, 0, 'x', 14), color: DARK },
  { g: cyl(0.3, 5.0, 3.0, 1.2, 0, 'x', 14), color: 0x3a3e40 }, { g: cyl(0.45, 0.8, 5.9, 1.2, 0, 'x', 14), color: 0x2a2e30 },
  { g: box(1.0, 0.6, 0.8, -1.2, 0.7, -1.3), color: 0x6a6a4a },
]);
export const propPatriotHead = () => {
  const L = (g: THREE.BufferGeometry) => g.rotateZ(0.62).translate(0.1, 1.55, 0), parts: Part[] = [
    { g: cyl(1.3, 0.3, 0, 0.15, 0, 'y', 18), color: 0x50585e }, { g: box(2.8, 0.4, 1.7, 0, 0.5, 0), color: 0x5c6650 },
    { g: box(0.22, 1.2, 0.22, -0.7, 1.0, 0.6), color: 0x3a3e40 }, { g: box(0.22, 1.2, 0.22, -0.7, 1.0, -0.6), color: 0x3a3e40 },
    { g: L(box(3.3, 1.25, 1.5)), color: 0x6a7460 }, { g: L(box(3.32, 0.12, 1.52, 0, 0.3, 0)), color: 0xffffff, mask: 1 },
  ];
  for (const y of [-0.3, 0.3]) for (const z of [-0.36, 0.36]) parts.push({ g: L(cyl(0.24, 0.06, 1.66, y, z, 'x', 10)), color: 0x2a2d30 });
  return finish(parts);
};
export const propZuHead = () => {
  const R = (g: THREE.BufferGeometry) => g.rotateZ(0.38).translate(0, 0.8, 0), parts: Part[] = [
    { g: cyl(0.95, 0.25, 0, 0.12, 0, 'y', 12), color: 0x5a5448 }, { g: box(1.3, 0.5, 1.1, 0, 0.5, 0), color: 0x6a6a4a },
    { g: box(1.32, 0.1, 1.12, 0, 0.78, 0), color: 0xffffff, mask: 1 }, { g: box(0.55, 0.08, 0.5, -0.6, 0.9, 0.55), color: 0x3a3a30 },
    { g: box(0.5, 0.35, 0.22, 0.1, 0.95, 0.5), color: 0x4a5236 }, { g: box(0.5, 0.35, 0.22, 0.1, 0.95, -0.5), color: 0x4a5236 },
  ];
  for (const z of [-0.2, 0.2]) parts.push({ g: R(cyl(0.06, 2.9, 1.5, 0, z, 'x', 8)), color: 0x2a2d30 }, { g: R(cyl(0.1, 0.32, 3.0, 0, z, 'x', 8)), color: 0x1e1e1e });
  return finish(parts);
};
export const propHowitzerHead = () => {
  const R = (g: THREE.BufferGeometry) => g.rotateZ(0.3).translate(0, 1.15, 0), parts: Part[] = [
    { g: cyl(1.4, 0.3, 0, 0.15, 0, 'y', 18), color: 0x4a5056 }, { g: box(1.6, 0.7, 1.5, 0, 0.65, 0), color: 0x6a7058 },
    { g: box(1.62, 0.1, 1.52, 0, 1.02, 0), color: 0xffffff, mask: 1 },
    { g: R(cyl(0.17, 6.2, 3.0, 0, 0, 'x', 12)), color: 0x3a3e40 }, { g: R(cyl(0.28, 0.55, 6.1, 0, 0, 'x', 10)), color: 0x2a2e30 },
    { g: R(cyl(0.34, 1.4, 0.2, 0, 0, 'x', 12)), color: 0x4a5048 },
  ];
  for (const s of [-1, 1]) parts.push({ g: box(3.4, 0.22, 0.3).rotateY(s * 0.32).translate(-1.8, 0.35, s * 0.62), color: 0x5e6450 }, { g: box(0.2, 0.6, 0.9, -3.4, 0.3, s * 1.2), color: 0x3a3e40 }, { g: R(cyl(0.1, 1.9, 1.0, 0.25, s * 0.22, 'x', 8)), color: 0x6a6e66 });
  return finish(parts);
};
export const propMortarHead = () => {
  const R = (g: THREE.BufferGeometry) => g.rotateZ(-0.62).translate(-0.5, 0.25, 0);
  return finish([
    { g: cyl(1.15, 0.22, -0.5, 0.11, 0, 'y', 14), color: 0x5a5448 },
    { g: R(cyl(0.34, 3.6, 0, 1.8, 0, 'y', 14)), color: 0x4a5236 }, { g: R(cyl(0.42, 0.3, 0, 3.55, 0, 'y', 14)), color: 0x2f3a24 },
    { g: R(cyl(0.37, 0.22, 0, 2.5, 0, 'y', 14)), color: 0xffffff, mask: 1 },
    { g: box(0.09, 2.1, 0.09).rotateX(0.3).translate(1.05, 1.0, 0.4), color: 0x2a2d30 }, { g: box(0.09, 2.1, 0.09).rotateX(-0.3).translate(1.05, 1.0, -0.4), color: 0x2a2d30 },
    { g: box(0.8, 0.45, 0.55, -1.5, 0.23, 1.0), color: 0x6a7a4a }, { g: box(0.8, 0.45, 0.55, -1.6, 0.23, -1.0), color: 0x6a7a4a },
  ]);
};
export const propHesco = () => {
  const parts: Part[] = [];
  for (const x of [-1.05, 0, 1.05]) {
    parts.push({ g: box(1.0, 1.15, 1.0, x, 0.58, 0), color: 0xb09870 }, { g: box(1.02, 0.06, 1.02, x, 1.15, 0), color: 0x7a7a70 });
    for (const [dx, dz] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [0, 0.5], [0, -0.5]]) parts.push({ g: box(0.05, 1.17, 0.05, x + dx, 0.58, dz), color: 0x5a5a50 });
  }
  return finish(parts);
};
export const propHedgehog = () => {
  const parts: Part[] = [];
  for (const [x, z, r] of [[-0.9, 0, 0], [1.0, 0.3, 0.7]]) for (const [ax, az] of [[0.95, 0], [-0.95, 0], [0, 0.95]]) parts.push({ g: box(0.14, 1.9, 0.14).rotateX(az).rotateZ(ax).rotateY(r).translate(x, 0.62, z), color: 0x45403a });
  return finish(parts);
};
export const propTunnelMouth = () => finish([
  { g: box(2.0, 0.05, 2.6, 0, 0.03, 0.3), color: 0x120e0a }, { g: box(1.8, 1.5, 0.06, 0, 0.75, -0.95), color: 0x0a0806 },
  { g: box(0.22, 1.7, 0.22, -1.0, 0.85, -0.85), color: 0x5a4028 }, { g: box(0.22, 1.7, 0.22, 1.0, 0.85, -0.85), color: 0x5a4028 },
  { g: box(2.5, 0.28, 0.32, 0, 1.72, -0.85), color: 0x4a3420 }, { g: box(2.6, 0.7, 0.9, 0, 2.15, -1.2), color: 0x9a7a52 },
  { g: box(0.7, 0.75, 2.8, -1.4, 0.38, 0.3, 0.2), color: 0x9a7a52 }, { g: box(0.7, 0.75, 2.8, 1.4, 0.38, 0.3, -0.2), color: 0x9a7a52 },
  { g: box(0.6, 0.45, 0.04, 0.55, 1.35, -0.7), color: 0xffffff, mask: 1 },
]);
export const propDropPad = () => {
  const parts: Part[] = [{ g: box(7.0, 0.04, 7.0, 0, 0.02, 0), color: 0x3d4248 }];
  for (const [x, z, w, d] of [[0, -3.3, 7.0, 0.3], [0, 3.3, 7.0, 0.3], [-3.3, 0, 0.3, 7.0], [3.3, 0, 0.3, 7.0], [-1, 0, 0.4, 4.0], [1, 0, 0.4, 4.0], [0, 0, 2.0, 0.4]] as const) parts.push({ g: box(w, 0.05, d, x, 0.045, z), color: 0xf2f2ea });
  for (const [x, z] of [[-2.2, -2.0], [-2.0, 2.2], [2.3, 2.0]] as const) {
    parts.push({ g: box(1.2, 0.12, 1.2, x, 0.06, z), color: 0x8a6a3e }, { g: box(1.0, 0.9, 1.0, x, 0.57, z), color: 0x6a7a4a }, { g: box(1.02, 0.92, 0.14, x, 0.57, z), color: 0x2a2e20 });
  }
  parts.push({ g: box(0.5, 0.2, 0.5, 3.0, 0.1, -3.0), color: DARK }, { g: cyl(0.06, 1.8, 3.0, 1.0, -3.0, 'y', 8), color: DARK }, { g: new THREE.SphereGeometry(0.18, 10, 8).translate(3.0, 1.95, -3.0), color: 0xffb02a, mask: 3 });
  return finish(parts);
};

export const propTent = () => finish([
  { g: X([[-1.15, 0], [1.15, 0], [0, 1.55]], 2.6), color: 0x6b7050 }, { g: X([[-0.2, 0.05], [0.2, 0.05], [0, 0.9]], 2.64, 0, 0, 0), color: 0x24261c },
  { g: box(0.08, 0.06, 2.7, 0, 1.55, 0), color: 0xffffff, mask: 1 }, { g: cyl(0.03, 1.9, 0, 0.95, 1.4, 'y', 5), color: DARK }, { g: cyl(0.03, 1.9, 0, 0.95, -1.4, 'y', 5), color: DARK },
]);
export const propBarrels = () => finish([
  { g: cyl(0.32, 0.9, 0, 0.45, 0, 'y', 10), color: 0x3a5a7a }, { g: cyl(0.34, 0.08, 0, 0.7, 0, 'y', 10), color: 0x2a4258 },
  { g: cyl(0.32, 0.9, 0.7, 0.45, 0.15, 'y', 10), color: 0x7a3a2a }, { g: cyl(0.34, 0.08, 0.7, 0.7, 0.15, 'y', 10), color: 0x582a1e },
  { g: cyl(0.32, 0.9, 0.3, 0.45, -0.7, 'y', 10), color: 0x5a6a3a }, { g: cyl(0.32, 0.9, 0.55, 0.32, 0.8, 'y', 10).rotateX(0), color: 0x6a6a64 },
]);
export const propCrates = () => finish([
  { g: box(1.1, 0.9, 1.1, 0, 0.45, 0), color: 0x8a6a3e }, { g: box(1.14, 0.1, 1.14, 0, 0.9, 0), color: 0x6a4e2a },
  { g: box(0.9, 0.8, 0.9, 1.05, 0.4, 0.2, 0), color: 0x6a7a4a }, { g: box(0.84, 0.7, 0.84, 0.25, 1.25, 0.1), color: 0x7a5a30 },
  { g: box(0.08, 0.5, 0.92, 1.05, 0.5, 0.66), color: 0xffffff, mask: 1 },
]);
