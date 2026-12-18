import * as THREE from 'three';
import type { SimClient } from '../client/client';
import { makeNoise, Rng } from '../sim/rng';
import * as BM from './buildingModels';
import { vegDepthMaterial, vegMaterial } from './materials';
import { withFog } from './fog';
import type { Stage } from './stage';
import { Clutter, openSite } from './clutter';
import { TILE, tileKey } from './tiles';

interface Plant { m: number; x: number; z: number; y: number; s: number; yaw: number; alive: boolean }
interface Tile { key: number; mesh: THREE.InstancedMesh; plants: Plant[] }
const MODELS = ['pine', 'oak', 'birch', 'bush', 'rock', 'cactus', 'palm'] as const;
const GEO: Record<(typeof MODELS)[number], () => THREE.BufferGeometry> = { pine: BM.treePine, oak: BM.treeOak, birch: BM.treeBirch, bush: BM.bush, rock: BM.rock, cactus: BM.cactus, palm: BM.palm };
const SHADOW = new Set(['pine', 'oak', 'birch', 'palm', 'cactus']);
const FOOT = [0.4, 0.4, 0.3, 1.0, 1.2, 0.9, 0.4], CELL = 6;

export class Vegetation {
  private plants: Plant[] = []; private tiles: Tile[] = []; private mat = withFog(vegMaterial()); private depth = vegDepthMaterial((this.mat as any).userData.uTime); private checkAt = 0; private ver = -1; private bCount = 0;
  private plantsByTile = new Map<number, Plant[]>();
  private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private sc = new THREE.Vector3(); private ax = new THREE.Vector3(0, 1, 0);
  private clutter: Clutter;

  constructor(private stage: Stage, private client: SimClient) {
    this.clutter = new Clutter(stage, client);
    this.generate();
    MODELS.forEach((name, m) => {
      const geo = GEO[name](), byTile = new Map<number, Plant[]>();
      for (const p of this.plants) if (p.m === m) {
        const key = tileKey(p.x, p.z), sameTile = byTile.get(key);
        sameTile ? sameTile.push(p) : byTile.set(key, [p]);
      }
      for (const [key, plants] of byTile) {
        const mesh = new THREE.InstancedMesh(geo, this.mat, plants.length);
        mesh.castShadow = SHADOW.has(name); mesh.customDepthMaterial = this.depth; mesh.receiveShadow = true; mesh.count = 0; stage.scene.add(mesh); this.tiles.push({ key, mesh, plants });
      }
    });
    for (const plant of this.plants) {
      const key = tileKey(plant.x, plant.z), plants = this.plantsByTile.get(key);
      plants ? plants.push(plant) : this.plantsByTile.set(key, [plant]);
    }
    this.rebuild(); this.bCount = client.buildings.length;
  }

  private generate() {
    const c = this.client, t = c.terrain, S = c.size, rng = new Rng(38), f = makeNoise(902).fbm, biome = c.biome;
    const area = (S * S) / (256 * 256), blocked = openSite(c);
    const hqs = c.buildings.filter((b) => b.type === 'hq');
    const grid = new Map<number, Plant[]>(), cell = (x: number, z: number) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
    const free = (m: number, x: number, z: number, s: number) => {
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of grid.get(cell(x + i * CELL, z + j * CELL)) ?? [])
        if (Math.hypot(o.x - x, o.z - z) < FOOT[m] * s + FOOT[o.m] * o.s) return false;
      return true;
    };
    const add = (m: number, x: number, z: number, s: number) => {
      if (!free(m, x, z, s)) return;
      const p = { m, x, z, y: t.heightAt(x, z), s, yaw: rng.next() * 6.28, alive: true }, k = cell(x, z);
      this.plants.push(p); grid.get(k)?.push(p) ?? grid.set(k, [p]);
    };
    const tries = Math.round((biome === 'urban' ? 3800 : biome === 'desert' ? 5200 : 7500) * area);
    for (let n = 0; n < tries; n++) {
      const x = rng.range(6, S - 6), z = rng.range(6, S - 6), h = t.heightAt(x, z), k = t.pavedAt(x, z);
      if (h < t.waterLevel + 0.4 || t.slopeAt(x, z, 2) > 0.5 || k > 0.15 || blocked(x, z, 3)) continue;
      const d = f(x / 55 + 3, z / 55 + 8, 3), r = rng.next(), camp = hqs.some((q) => Math.hypot(q.cx - x, q.cz - z) < 52 + (d + 0.5) * 16);
      if (biome === 'temperate') {
        if (d > 0.24 && r < 0.3 + d && !camp) add(h > 15 ? 0 : r < 0.3 ? 1 : r < 0.42 ? 2 : 0, x, z, 0.8 + rng.next() * 0.55);
        else if (r < 0.1) add(3, x, z, 0.7 + rng.next() * 0.6); else if (r < 0.13) add(4, x, z, 0.8 + rng.next() * 1.4);
      } else if (biome === 'desert') {
        const oasis = h < t.waterLevel + 2.6;
        const clump = Math.min(1, Math.max(0, (d + 0.05) / 0.3)), rocks = 0.02 + 0.3 * clump;
        if (oasis && r < 0.5) add(6, x, z, 0.9 + rng.next() * 0.4);
        else if (!oasis && r < rocks) add(4, x, z, 0.7 + rng.next() * 1.8); else if (!oasis && r < rocks + 0.04 + 0.1 * clump) add(5, x, z, 0.7 + rng.next() * 0.7);
      } else if (r < 0.16 && d > -0.1) add(r < 0.07 ? 1 : 3, x, z, 0.8 + rng.next() * 0.5);
    }
  }

  private rebuild(changedTiles?: Set<number>) {
    for (const t of this.tiles) {
      if (changedTiles && !changedTiles.has(t.key)) continue;
      let n = 0;
      for (const p of t.plants) {
        if (!p.alive) continue;
        this.q.setFromAxisAngle(this.ax, p.yaw); this.m4.compose(this.p.set(p.x, p.y - 0.05, p.z), this.q, this.sc.setScalar(p.s)); t.mesh.setMatrixAt(n++, this.m4);
      }
      t.mesh.count = n; t.mesh.instanceMatrix.needsUpdate = true; t.mesh.computeBoundingSphere(); t.mesh.visible = n > 0;
    }
  }

  update(now: number, terrainDirty?: readonly number[]) {
    (this.mat as any).userData.uTime.value = now / 1000; this.clutter.update();
    const c = this.client, t = c.terrain;
    if ((c.terrainVersion === this.ver && c.buildings.length === this.bCount) || now - this.checkAt < 300) return;
    const terrainChanged = c.terrainVersion !== this.ver;
    this.checkAt = now; this.ver = c.terrainVersion;
    const fresh = c.buildings.length > this.bCount ? c.buildings.slice(this.bCount) : []; this.bCount = c.buildings.length;
    const changedTiles = new Set<number>();
    const kill = (plant: Plant) => {
      if (!plant.alive) return;
      plant.alive = false;
      changedTiles.add(tileKey(plant.x, plant.z));
    };
    if (terrainChanged) {
      let plants: Iterable<Plant> = this.plants;
      if (terrainDirty && Number.isFinite(terrainDirty[0]) && Number.isFinite(terrainDirty[1]) && Number.isFinite(terrainDirty[2]) && Number.isFinite(terrainDirty[3])) {
        const affected: Plant[] = [];
        const minX = Math.floor(Math.max(0, terrainDirty[0]) / TILE), maxX = Math.floor(Math.min(t.size, terrainDirty[2]) / TILE);
        const minZ = Math.floor(Math.max(0, terrainDirty[1]) / TILE), maxZ = Math.floor(Math.min(t.size, terrainDirty[3]) / TILE);
        for (let tx = minX; tx <= maxX; tx++) for (let tz = minZ; tz <= maxZ; tz++) {
          affected.push(...(this.plantsByTile.get(tileKey(tx * TILE, tz * TILE)) ?? []));
        }
        plants = affected;
      }
      for (const plant of plants) {
        if (plant.alive && (t.scorchAt(plant.x, plant.z) > 0.3 || Math.abs(t.heightAt(plant.x, plant.z) - plant.y) > 0.8)) kill(plant);
      }
    }
    for (const building of fresh) {
      const minX = Math.floor((building.gx - 3.5) / TILE), maxX = Math.floor((building.gx + building.w * 2 + 3.5) / TILE);
      const minZ = Math.floor((building.gz - 3.5) / TILE), maxZ = Math.floor((building.gz + building.d * 2 + 3.5) / TILE);
      for (let tx = minX; tx <= maxX; tx++) for (let tz = minZ; tz <= maxZ; tz++) {
        for (const plant of this.plantsByTile.get(tileKey(tx * TILE, tz * TILE)) ?? []) {
          if (plant.x > building.gx - 3.5 && plant.x < building.gx + building.w * 2 + 3.5
            && plant.z > building.gz - 3.5 && plant.z < building.gz + building.d * 2 + 3.5) kill(plant);
        }
      }
    }
    if (changedTiles.size) { this.rebuild(changedTiles); this.stage.invalidateShadows(); }
  }
}
