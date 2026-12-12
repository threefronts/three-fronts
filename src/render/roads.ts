import * as THREE from 'three';
import { cityPlan, MAPS, riverDist, type CityPlan, type Road } from '../sim/maps';

export interface CityBake { road: THREE.DataTexture; light: THREE.DataTexture; lamps: number[]; dress: number[]; plan: CityPlan }

const K = 4, LK = 2;
const axisH = (r: Road) => r.z0 === r.z1 && r.x0 !== r.x1;
const axisV = (r: Road) => r.x0 === r.x1 && r.z0 !== r.z1;

export function bakeCity(mapName: string, seed: number, nPlayers: number, size: number): CityBake | null {
  const def = MAPS.find((m) => m.name === mapName || m.id === mapName);
  if (!def || def.biome !== 'urban') return null;
  const p = cityPlan(def, seed, nPlayers), R = size * K, D = new Uint8Array(R * R * 4), N = size + 1, rd = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) rd[j * N + i] = riverDist(p, i, j);
  const rdAt = (x: number, z: number) => rd[Math.min(size, Math.round(z)) * N + Math.min(size, Math.round(x))];
  const cov = (half: number, d: number) => Math.min(1, Math.max(0, (half - d) * K + 0.5));
  const put = (o: number, v: number) => { const b = (v * 255) | 0; if (D[o] < b) D[o] = b; };
  const box = (x0: number, z0: number, x1: number, z1: number, fn: (x: number, z: number, o: number) => void) => {
    for (let j = Math.max(0, Math.floor(z0 * K)); j < Math.min(R, Math.ceil(z1 * K)); j++) for (let i = Math.max(0, Math.floor(x0 * K)); i < Math.min(R, Math.ceil(x1 * K)); i++) fn((i + 0.5) / K, (j + 0.5) / K, (j * R + i) * 4);
  };
  const r1 = p.r1;
  box(r1 - 8, r1 - 8, size - r1 + 8, size - r1 + 8, (x, z, o) => { const d = rdAt(x, z); if (d > 5.2 && d < 8.4) { put(o + 1, d < 5.6 ? 0.5 : 1); } });
  for (const l of p.lots) if (l.use === 2) box(l.x0, l.z0, l.x1, l.z1, (_x, _z, o) => put(o + 1, 1));
  for (const [cx, cz] of p.flats) box(cx - 14, cz - 14, cx + 14, cz + 14, (x, z, o) => { const d = Math.hypot(x - cx, z - cz); if (d < 13.2) put(o + 1, d > 12.85 ? 0.5 : 1); });

  const jn = new Map<Road, [number, number][]>();
  for (const A of p.roads) jn.set(A, []);
  for (const A of p.roads) for (const B of p.roads) {
    if (A === B || A.lv > 1 || B.lv > 1) continue;
    const ah = axisH(A), bh = axisH(B);
    if (!(ah || axisV(A)) || !(bh || axisV(B)) || ah === bh) continue;
    const at = ah ? B.x0 : B.z0, cross = ah ? A.z0 : A.x0, bs = ah ? [B.z0, B.z1] : [B.x0, B.x1], as = ah ? [A.x0, A.x1] : [A.z0, A.z1];
    if (cross < Math.min(...bs) - 0.6 || cross > Math.max(...bs) + 0.6 || at < Math.min(...as) - 0.6 || at > Math.max(...as) + 0.6) continue;
    jn.get(A)!.push([at - (ah ? 0 : 0), B.hw + B.sw]);
  }
  for (const r of p.roads) {
    const W = r.hw + r.sw + 1, dx = r.x1 - r.x0, dz = r.z1 - r.z0, L = Math.hypot(dx, dz) || 1e-6, ux = dx / L, uz = dz / L;
    const axis = axisH(r) || axisV(r), js = jn.get(r)!, a0 = axisH(r) ? r.x0 : r.z0, sgn = axisH(r) ? Math.sign(dx) : Math.sign(dz);
    box(Math.min(r.x0, r.x1) - W, Math.min(r.z0, r.z1) - W, Math.max(r.x0, r.x1) + W, Math.max(r.z0, r.z1) + W, (x, z, o) => {
      if (r.lv > 0 && rdAt(x, z) < 7.2) return;
      const a = (x - r.x0) * ux + (z - r.z0) * uz, d = -(x - r.x0) * uz + (z - r.z0) * ux, ac = Math.min(L, Math.max(0, a));
      const dist = Math.hypot(x - r.x0 - ux * ac, z - r.z0 - uz * ac);
      if (dist > r.hw + r.sw + 0.5) return;
      put(o, cov(r.hw, dist));
      put(o + 1, dist < r.hw + 0.32 ? 0.5 * cov(r.hw + 0.32, dist) : cov(r.hw + r.sw, dist));
      if (r.lv > 1 || a < 0 || a > L) return;
      const ad = Math.abs(d), wa = a0 + a * sgn;
      let inJ = false, cw = 0;
      if (axis) for (const [at, half] of js) { const e = Math.abs(wa - at); if (e < half + 0.2) inJ = true; else if (e > half + 0.7 && e < half + 2.9 && ad < r.hw - 0.35) cw = 1; }
      if (inJ) return;
      if (cw) { const s = (((d + 20) * 1.2) % 1 + 1) % 1; put(o + 2, Math.min(cov(0.25, Math.abs(s - 0.5) * 0.85), 0.95)); return; }
      if (r.lv === 0) {
        put(o + 3, cov(0.075, Math.abs(ad - 0.2)));
        if (r.hw >= 5 && axis && ((a % 6) + 6) % 6 < 3) put(o + 2, cov(0.07, Math.abs(ad - 2.5)) * 0.9);
        if (r.hw >= 3.5 && r.hw < 5) put(o + 2, cov(0.06, Math.abs(ad - (r.hw - 0.45))) * 0.85);
      } else if (r.hw >= 2.5 && axis && ((a % 4) + 4) % 4 < 2) put(o + 2, cov(0.065, ad) * 0.85);
    });
  }
  const road = new THREE.DataTexture(D, R, R, THREE.RGBAFormat);
  road.magFilter = THREE.LinearFilter; road.minFilter = THREE.LinearMipmapLinearFilter; road.generateMipmaps = true; road.anisotropy = 8; road.needsUpdate = true;

  const lamps: number[] = [], LR = size * LK, Ld = new Float32Array(LR * LR);
  for (const r of p.roads) {
    if (r.lv > 1) continue;
    const dx = r.x1 - r.x0, dz = r.z1 - r.z0, L = Math.hypot(dx, dz); if (L < 8) continue;
    const ux = dx / L, uz = dz / L, sp = r.lv === 0 ? 13 : 16, off = r.hw + 0.55, js = jn.get(r)!, axis = axisH(r) || axisV(r), a0 = axisH(r) ? r.x0 : r.z0, sgn = axisH(r) ? Math.sign(dx) : Math.sign(dz);
    for (let a = sp * 0.5; a < L - 2; a += sp) for (const side of r.lv === 0 ? [-1, 1] : [((a / sp) | 0) % 2 ? 1 : -1]) {
      const wa = a0 + a * sgn; if (axis && js.some(([at, h]) => Math.abs(wa - at) < h + 2.5)) continue;
      const x = r.x0 + ux * a - uz * off * side, z = r.z0 + uz * a + ux * off * side;
      if (rdAt(x, z) < 7 && r.lv > 0) continue;
      lamps.push(x, z, Math.atan2(uz * side, -ux * side));
    }
  }
  const dress: number[] = [], add = (x: number, z: number, yaw: number, k: number) => { if (rdAt(x, z) > 6) dress.push(x, z, yaw, k); };
  for (let i = 0; i < lamps.length; i += 3) {
    const x = lamps[i], z = lamps[i + 1], yaw = lamps[i + 2], h1 = Math.abs((Math.sin(i * 12.9898 + size) * 43758.5453) % 1);
    const tx = Math.cos(yaw), tz = -Math.sin(yaw), ax = Math.sin(yaw), az = Math.cos(yaw), rk = h1 < 0.1 ? 0 : h1 < 0.17 ? 1 : h1 < 0.2 ? 2 : h1 < 0.3 ? 3 : h1 < 0.31 ? 4 : -1;
    if (rk === 0) add(x + tx * 1.5, z + tz * 1.5, yaw, 0);
    else if (rk === 1) add(x - tx * 1.3, z - tz * 1.3, yaw, 1);
    else if (rk === 2) add(x + tx * 2.2, z + tz * 2.2, yaw, 2);
    else if (rk === 3) add(x - ax * 0.7, z - az * 0.7, yaw, 3);
    else if (rk === 4) add(x + ax * 2.4, z + az * 2.4, yaw, 4);
  }
  for (let i = 0; i < lamps.length; i += 3) {
    const lx = lamps[i], lz = lamps[i + 1], rad = 6.5;
    for (let j = Math.max(0, Math.floor((lz - rad) * LK)); j < Math.min(LR, Math.ceil((lz + rad) * LK)); j++) for (let k = Math.max(0, Math.floor((lx - rad) * LK)); k < Math.min(LR, Math.ceil((lx + rad) * LK)); k++) {
      const d = Math.hypot((k + 0.5) / LK - lx, (j + 0.5) / LK - lz) / rad; if (d < 1) Ld[j * LR + k] += (1 - d * d) ** 2;
    }
  }
  const Lb = new Uint8Array(LR * LR); for (let i = 0; i < Lb.length; i++) Lb[i] = Math.min(255, Ld[i] * 200);
  const light = new THREE.DataTexture(Lb, LR, LR, THREE.RedFormat); light.magFilter = light.minFilter = THREE.LinearFilter; light.needsUpdate = true;
  return { road, light, lamps, dress, plan: p };
}

export function blankTex() { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; return t; }
