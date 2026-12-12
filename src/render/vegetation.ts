import * as THREE from 'three';
import type { SimClient } from '../client/client';
import { makeNoise, Rng } from '../sim/rng';
import * as BM from './buildingModels';
import { vegDepthMaterial, vegMaterial } from './materials';
import { withFog } from './fog';
import type { Stage } from './stage';
import { Clutter, openSite } from './clutter';
import { tileKey } from './tiles';

interface Plant { m: number; x: number; z: number; y: number; s: number; yaw: number; alive: boolean }
interface Tile { mesh: THREE.InstancedMesh; plants: Plant[] }
const MODELS = ['pine', 'oak', 'birch', 'bush', 'rock', 'cactus', 'palm'] as const;
const GEO: Record<(typeof MODELS)[number], () => THREE.BufferGeometry> = { pine: BM.treePine, oak: BM.treeOak, birch: BM.treeBirch, bush: BM.bush, rock: BM.rock, cactus: BM.cactus, palm: BM.palm };
const SHADOW = new Set(['pine', 'oak', 'birch', 'palm', 'cactus']);

export class Vegetation {
  private plants: Plant[] = []; private tiles: Tile[] = []; private mat = withFog(vegMaterial()); private depth = vegDepthMaterial((this.mat as any).userData.uTime); private checkAt = 0; private ver = -1; private bCount = 0;
  private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private sc = new THREE.Vector3(); private ax = new THREE.Vector3(0, 1, 0);
  private clutter: Clutter;

  constructor(private stage: Stage, private client: SimClient) {
    this.clutter = new Clutter(stage, client);
    this.generate();
    MODELS.forEach((name, m) => {
      const geo = GEO[name](), byTile = new Map<number, Plant[]>();
      for (const p of this.plants) if (p.m === m) { const k = tileKey(p.x, p.z), L = byTile.get(k); L ? L.push(p) : byTile.set(k, [p]); }
      for (const plants of byTile.values()) {
        const mesh = new THREE.InstancedMesh(geo, this.mat, plants.length);
        mesh.castShadow = SHADOW.has(name); mesh.customDepthMaterial = this.depth; mesh.receiveShadow = true; mesh.count = 0; stage.scene.add(mesh); this.tiles.push({ mesh, plants });
      }
    });
    this.rebuild(); this.bCount = client.buildings.length;
  }

  private generate() {
    const c = this.client, t = c.terrain, S = c.size, rng = new Rng(c.seed * 31 + 7), f = makeNoise(c.seed + 901).fbm, biome = c.biome;
    const area = (S * S) / (256 * 256), blocked = openSite(c);
    const add = (m: number, x: number, z: number, s: number) => this.plants.push({ m, x, z, y: t.heightAt(x, z), s, yaw: rng.next() * 6.28, alive: true });
    const tries = Math.round((biome === 'urban' ? 3800 : biome === 'desert' ? 5200 : 7500) * area);
    for (let n = 0; n < tries; n++) {
      const x = rng.range(6, S - 6), z = rng.range(6, S - 6), h = t.heightAt(x, z), k = t.pavedAt(x, z);
      if (h < t.waterLevel + 0.4 || t.slopeAt(x, z, 2) > 0.5 || k > 0.15 || blocked(x, z, 3)) continue;
      const d = f(x / 55 + 3, z / 55 + 8, 3), r = rng.next();
      if (biome === 'temperate') {
        if (d > 0.02 && r < 0.55 + d) add(h > 15 ? 0 : r < 0.3 ? 1 : r < 0.42 ? 2 : 0, x, z, 0.8 + rng.next() * 0.55);
        else if (r < 0.1) add(3, x, z, 0.7 + rng.next() * 0.6); else if (r < 0.13) add(4, x, z, 0.8 + rng.next() * 1.4);
      } else if (biome === 'desert') {
        const oasis = h < t.waterLevel + 2.6;
        if (oasis && r < 0.5) add(6, x, z, 0.9 + rng.next() * 0.4);
        else if (!oasis && r < 0.09) add(5, x, z, 0.7 + rng.next() * 0.7); else if (!oasis && r < 0.2) add(4, x, z, 0.7 + rng.next() * 1.8);
      } else if (r < 0.16 && d > -0.1) add(r < 0.07 ? 1 : 3, x, z, 0.8 + rng.next() * 0.5);
    }
  }

  private rebuild() {
    for (const t of this.tiles) {
      let n = 0;
      for (const p of t.plants) {
        if (!p.alive) continue;
        this.q.setFromAxisAngle(this.ax, p.yaw); this.m4.compose(this.p.set(p.x, p.y - 0.05, p.z), this.q, this.sc.setScalar(p.s)); t.mesh.setMatrixAt(n++, this.m4);
      }
      t.mesh.count = n; t.mesh.instanceMatrix.needsUpdate = true; t.mesh.computeBoundingSphere(); t.mesh.visible = n > 0;
    }
  }

  update(now: number) {
    (this.mat as any).userData.uTime.value = now / 1000; this.clutter.update();
    const c = this.client, t = c.terrain;
    if ((c.terrainVersion === this.ver && c.buildings.length === this.bCount) || now - this.checkAt < 300) return;
    this.checkAt = now; this.ver = c.terrainVersion; let changed = false;
    const fresh = c.buildings.length !== this.bCount ? c.buildings.slice(this.bCount) : []; this.bCount = c.buildings.length;
    for (const p of this.plants) {
      if (!p.alive) continue;
      const hit = t.scorchAt(p.x, p.z) > 0.3 || Math.abs(t.heightAt(p.x, p.z) - p.y) > 0.8 || fresh.some((b) => p.x > b.gx - 3.5 && p.x < b.gx + b.w * 2 + 3.5 && p.z > b.gz - 3.5 && p.z < b.gz + b.d * 2 + 3.5);
      if (hit) { p.alive = false; changed = true; }
    }
    if (changed) this.rebuild();
  }
}
