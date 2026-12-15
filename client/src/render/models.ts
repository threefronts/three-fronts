import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Part = { g: THREE.BufferGeometry; color: number; mask?: number };
const col = (h: number) => new THREE.Color(h);

export function finish(parts: Part[]): THREE.BufferGeometry {
  const gs = parts.map(({ g, color, mask = 0 }) => {
    const ng = g.index ? g.toNonIndexed() : g.clone();
    ng.deleteAttribute('uv');
    const n = ng.attributes.position.count, c = col(color), arr = new Float32Array(n * 3), m = new Float32Array(n).fill(mask);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    ng.setAttribute('color', new THREE.BufferAttribute(arr, 3)); ng.setAttribute('aMask', new THREE.BufferAttribute(m, 1));
    return ng;
  });
  const g = mergeGeometries(gs)!; return g;
}
export const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); g.translate(x, y, z); return g; };
export const cyl = (r: number, l: number, x = 0, y = 0, z = 0, axis: 'x' | 'y' | 'z' = 'x', seg = 8, r2 = r) => {
  const g = new THREE.CylinderGeometry(r2, r, l, seg); if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); g.translate(x, y, z); return g;
};
export function X(pts: [number, number][], d: number, x = 0, y = 0, z = 0) {
  return new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))), { depth: d, bevelEnabled: false }).translate(x, y, z - d / 2);
}
export function E(r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ws = 10, hs = 6, half = false) {
  return new THREE.SphereGeometry(r, ws, hs, 0, Math.PI * 2, 0, half ? Math.PI / 2 : Math.PI).scale(sx, sy, sz).translate(x, y, z);
}


export { tankHull, tankTurret, howitzerHull, howitzerGun, heliBody, heliRotor, soldier, builderModel, truckModel, jeepModel, aaHull, aaTurret } from './unitModels';

export function bomber() {
  return finish([
    { g: box(9, 1.1, 1.2, 0, 0, 0), color: 0x9aa2a8 }, { g: box(2, 0.15, 14, -0.5, 0, 0), color: 0x7f888e },
    { g: box(1.5, 1.8, 0.15, -4, 0.8, 0), color: 0x7f888e }, { g: box(1.4, 0.1, 4.5, -4, 0.2, 0), color: 0x7f888e },
    { g: box(1.2, 0.5, 0.9, 4.2, 0.35, 0), color: 0x24323c }, { g: box(1.6, 0.5, 0.5, 0.2, -0.1, 3.2), color: 0x3a3f44 }, { g: box(1.6, 0.5, 0.5, 0.2, -0.1, -3.2), color: 0x3a3f44 },
    { g: box(0.6, 0.12, 1.0, 0, 0.6, 0), color: 0xffffff, mask: 1 },
  ]);
}
export function derrick() {
  const parts: Part[] = [{ g: box(5, 0.5, 5, 0, 0.25, 0), color: 0x3a3a3a }, { g: box(3.2, 0.5, 3.2, 0, 0.75, 0), color: 0x555 }];
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.push({ g: box(0.18, 9, 0.18, x * 0.7, 4.5, z * 0.7, 0), color: 0x8a8f95 });
  for (let y = 2; y < 9; y += 2.4) { parts.push({ g: box(1.7, 0.12, 0.12, 0, y, 0.7), color: 0x8a8f95 }); parts.push({ g: box(1.7, 0.12, 0.12, 0, y, -0.7), color: 0x8a8f95 }); }
  for (let y = 0; y < 7; y += 2.4) for (const z of [0.7, -0.7]) for (const s of [1, -1]) parts.push({ g: box(0.1, 2.7, 0.1, 0, y + 1.2, z, s * 0.5), color: 0x8a8f95 });
  parts.push({ g: box(0.7, 0.7, 0.7, 0, 9.3, 0), color: 0xffffff, mask: 1 }, { g: cyl(0.55, 1.6, 2.1, 0.8, 0, 'y', 10), color: 0x2a2d30 });
  return finish(parts);
}
export function pumpArm() {
  return finish([{ g: box(4.6, 0.22, 0.4, 0, 0, 0), color: 0xc08a20 }, { g: box(1.0, 1.0, 0.5, -2.4, -0.2, 0), color: 0x3a3a3a }, { g: box(0.2, 1.8, 0.2, 2.2, -0.9, 0), color: 0x888 }]);
}
export function depotModel() {
  return finish([
    { g: box(7, 2.6, 5, 0, 1.3, 0), color: 0x6b6f72 }, { g: box(7.4, 0.3, 5.4, 0, 2.7, 0), color: 0xffffff, mask: 1 },
    { g: box(2, 1.8, 0.2, 0, 1.0, 2.55), color: 0x2a2d30 }, { g: box(1.8, 1.4, 1.8, -2.5, 3.4, 0), color: 0x555a5e },
  ]);
}

export function powerPlant() {
  const parts: Part[] = [{ g: box(10, 3, 6, 0, 1.5, 0), color: 0x7b8086 }, { g: box(10.4, 0.3, 6.4, 0, 3.1, 0), color: 0xffffff, mask: 1 }, { g: box(2.4, 1.6, 0.2, -2.5, 1.0, 3.05), color: 0x2a2d30 }];
  for (const x of [-3, 3]) { parts.push({ g: cyl(1.5, 7, x, 6.2, 3.4, 'y', 14, 1.9), color: 0xb9bbbd }, { g: cyl(1.6, 0.4, x, 9.5, 3.4, 'y', 14), color: 0x55595d }); }
  parts.push({ g: cyl(0.5, 11, 0, 5.5, -2.2, 'y', 10, 0.7), color: 0x93908a }, { g: box(1.6, 1.2, 1.6, 4, 3.8, -1.4), color: 0x585d62 });
  return finish(parts);
}
