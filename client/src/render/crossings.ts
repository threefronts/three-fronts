import * as THREE from 'three';
import { cityPlan, type MapDef } from '../sim/maps';
import { smooth } from '../sim/rng';
import type { Terrain } from '../sim/terrain';
import { riversOf } from './flow';
import { withFog } from './fog';
import { inkScenery } from './materials';

const segDist = (x: number, z: number, ax: number, az: number, bx: number, bz: number) => {
  const dx = bx - ax, dz = bz - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * k, z - az - dz * k);
};

// Roads that cross water are solid ground in the sim. Only the rendered height is carved and a deck drawn over it, so units keep their footing.
export function buildCrossings(def: MapDef, t: Terrain, scene: THREE.Scene, filter: THREE.MagnificationTextureFilter, surface: (tex: THREE.DataTexture) => THREE.Material): (tex: Float32Array) => void {
  const city = def.biome === 'urban', rivers = riversOf(def), N = t.n, cells = new Map<number, number>(), parts: { m: THREE.Matrix4; c: number }[] = [];
  const roads = city ? cityPlan(def).roads.filter((r) => r.lv === 0).map((r) => ({ a: [r.x0, r.z0], b: [r.x1, r.z1], hw: r.hw, sw: r.sw }))
    : (def.causeways ?? []).map(([a, b]) => ({ a, b, hw: 3, sw: 1.6 }));
  const bed = city ? 0.5 : t.waterLevel - 1.1, [inner, outer] = city ? [3.4, 6.2] : [4, 12], reach = city ? 6.4 : 9;
  const wet = (x: number, z: number) => Math.min(1e9, ...rivers.flatMap((r) => r.slice(1).map((p, i) => segDist(x, z, r[i][0], r[i][1], p[0], p[1]))));
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), spans: { a: number[]; b: number[]; half: number }[] = [];
  for (const { a, b, hw, sw } of roads) {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, half = hw + sw + 0.8;
    let crosses = false;
    q.setFromAxisAngle(up, Math.atan2(ux, uz));
    for (let s = 0; s <= L; s += 1) {
      const x = a[0] + ux * s, z = a[1] + uz * s, y = t.heightAt(x, z);
      const box = (off: number, w: number, top: number, h: number, c: number) => {
        const bx = x - uz * off, bz = z + ux * off; if (wet(bx, bz) > reach) return;
        crosses = true; parts.push({ c, m: new THREE.Matrix4().compose(new THREE.Vector3(bx, y + top - h / 2, bz), q, new THREE.Vector3(w, h, 1.06)) });
      };
      for (let off = 1 - half; off < half; off += 2) box(off, 2, -0.12, 1, 0x6f6456);
      for (const side of [-1, 1]) box(side * half, 0.45, 0.7, 1.5, 0x8f8069);
    }
    if (!crosses) continue;
    spans.push({ a, b, half });
    const pad = half + (city ? 4 : 8);
    for (let j = Math.max(0, Math.floor(Math.min(a[1], b[1]) - pad)); j <= Math.min(N - 1, Math.ceil(Math.max(a[1], b[1]) + pad)); j++)
      for (let i = Math.max(0, Math.floor(Math.min(a[0], b[0]) - pad)); i <= Math.min(N - 1, Math.ceil(Math.max(a[0], b[0]) + pad)); i++) {
        if (segDist(i, j, a[0], a[1], b[0], b[1]) > pad) continue;
        const d = wet(i, j); if (d >= outer) continue;
        const k = j * N + i, h = t.h[k]; cells.set(k, h + (bed - h) * (1 - smooth(inner, outer, d)));
      }
  }
  const data = new Float32Array(N * N * 4), deck = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.FloatType);
  const snapshot = () => { for (let k = 0; k < N * N; k++) data.set([t.h[k], t.scorch[k], t.rubble[k], t.paved[k]], k * 4); deck.needsUpdate = true; };
  if (parts.length) {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.92 }); mat.onBeforeCompile = inkScenery;
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), withFog(mat), parts.length), col = new THREE.Color();
    parts.forEach((p, i) => { mesh.setMatrixAt(i, p.m); mesh.setColorAt(i, col.setHex(p.c)); });
    mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere(); scene.add(mesh);

    const pos: number[] = [], carved = (k: number) => (cells.get(k) ?? Infinity) < t.h[k] - 0.02;
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      const k = j * N + i;
      if (![k, k + 1, k + N, k + N + 1].some(carved) || !spans.some((s) => segDist(i + 0.5, j + 0.5, s.a[0], s.a[1], s.b[0], s.b[1]) <= s.half)) continue;
      pos.push(i, 0, j, i, 0, j + 1, i + 1, 0, j, i + 1, 0, j, i, 0, j + 1, i + 1, 0, j + 1);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    snapshot(); deck.minFilter = deck.magFilter = filter;
    const top = new THREE.Mesh(geo, surface(deck)); top.receiveShadow = true; top.frustumCulled = false; scene.add(top);
  }
  return (tex) => { if (parts.length) snapshot(); for (const [k, h] of cells) if (h < tex[k * 4]) tex[k * 4] = h; };
}
