import * as THREE from 'three';
import * as BM from './buildingModels';
import type { SimClient } from '../client/client';
import { makeNoise, Rng } from '../sim/rng';
import { vegMaterial } from './materials';
import { withFog } from './fog';
import type { Stage } from './stage';
import { tileKey } from './tiles';
import { flowAt, riversOf } from './flow';
import { getMap } from '../sim/maps';

const FOCUS = { value: new THREE.Vector2() }, REACH = { value: 60 };
const GRASS = [0x7cb043, 0x93c250, 0xaacb5c, 0x86b449], REED = [0x6f8f36, 0x8a9a40, 0x8f6a32], LILY = [0x4f9a3a, 0x6bb044], ROCK = [0xffffff, 0xe6e2da, 0xf2eadc], SAND_ROCK = [0xffd9a8, 0xf0c896], DRY = [0xa8955a, 0xb8a466, 0x9a8650], YARD = [0x58783a, 0x648a40];
const FLOWER = [0xf0d24a, 0xf4f1e6, 0xd9568a, 0x8c6fd6, 0xe07a3a], PEBBLE = [0x7b776f, 0x5f5a52, 0x938b7c, 0x6e625a], SAND_PEBBLE = [0xa3885e, 0x8f7450, 0xb89a6a];

export function openSite(c: SimClient) {
  const hqs = c.buildings.filter((b) => b.type === 'hq'), decks = getMap(c.mapName).causeways ?? [];
  return (x: number, z: number, pad: number) => {
    if (decks.some(([a, b]) => x > a[0] - 2 && x < b[0] + 2 && Math.abs(z - a[1]) < 7)) return true;
    if (hqs.some((h) => Math.hypot(h.cx - x, h.cz - z) < 32)) return true;
    if (c.points.some((p) => Math.hypot(p.x - x, p.z - z) < 15)) return true;
    return c.buildings.some((b) => x > b.gx - pad && x < b.gx + b.w * 2 + pad && z > b.gz - pad && z < b.gz + b.d * 2 + pad);
  };
}

function clutterMaterial() {
  const m = vegMaterial(), prev = m.onBeforeCompile;
  m.side = THREE.DoubleSide; m.customProgramCacheKey = () => 'clutter';
  m.onBeforeCompile = (s, r) => {
    prev.call(m, s, r); s.uniforms.uFocus = FOCUS; s.uniforms.uReach = REACH;
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;');
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uFocus; uniform float uReach;')
      .replace('transformed = vegSway(transformed, instanceMatrix);', 'transformed = vegSway(transformed, instanceMatrix) * (1.0 - smoothstep(uReach*0.6, uReach, distance(instanceMatrix[3].xz, uFocus)));');
  };
  return withFog(m);
}

// Lit material needs a normal attribute: a missing one reads as zero, and normalize(0) is NaN on D3D/Vulkan (issue #1). Up-facing shades the cards like the ground.
function cardGeo(p: number[], col: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); return g;
}

function tuftGeo(): THREE.BufferGeometry {
  const p: number[] = [], col: number[] = [];
  for (const a of [0.3, 2.0]) {
    const ca = Math.cos(a), sa = Math.sin(a), wx = -sa * 0.25, wz = ca * 0.25;
    p.push(-wx, 0, -wz, wx, 0, wz, ca * 0.3, 1.2, sa * 0.3); col.push(0.85, 0.85, 0.85, 0.85, 0.85, 0.85, 1.4, 1.4, 1.4);
  }
  return cardGeo(p, col);
}

function flowerGeo(): THREE.BufferGeometry {
  const p: number[] = [], col: number[] = [], y = 1.6;
  for (let k = 0; k < 5; k++) {
    const a = k * 1.2566, b = a + 0.63;
    p.push(0, y, 0, Math.cos(a) * 0.5, y, Math.sin(a) * 0.5, Math.cos(b) * 0.5, y, Math.sin(b) * 0.5); col.push(1, 1, 1, 1, 1, 1, 1, 1, 1);
  }
  return cardGeo(p, col);
}

function padGeo(): THREE.BufferGeometry {
  const p: number[] = [], col: number[] = [];
  for (let k = 0; k < 7; k++) {
    const a = k * 0.8, b = a + 0.8;
    p.push(0, 0, 0, Math.cos(b), 0, Math.sin(b), Math.cos(a), 0, Math.sin(a)); col.push(1.25, 1.25, 1.25, 1, 1, 1, 1, 1, 1);
  }
  return cardGeo(p, col);
}

interface Inst { x: number; y: number; z: number; s: number; yaw: number; c: number }

export class Clutter {
  private meshes: THREE.InstancedMesh[] = []; private built = false; private mat = clutterMaterial();
  private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private sc = new THREE.Vector3(); private ax = new THREE.Vector3(0, 1, 0); private col = new THREE.Color();

  constructor(private stage: Stage, private client: SimClient) {}

  update() {
    const on = this.stage.quality === 'high' || this.stage.quality === 'ultra';
    if (on && !this.built) this.build();
    FOCUS.value.set(this.stage.target.x, this.stage.target.z); REACH.value = this.stage.zoom * 0.9;
    for (const m of this.meshes) m.visible = on;
  }

  private build() {
    this.built = true;
    const c = this.client, t = c.terrain, S = c.size, rng = new Rng(20), f = makeNoise(734).fbm, biome = c.biome, open = openSite(c);
    const G: Inst[] = [], F: Inst[] = [], P: Inst[] = [], R: Inst[] = [];
    const push = (L: Inst[], x: number, z: number, s: number, cols: number[]) => L.push({ x, y: t.heightAt(x, z), z, s, yaw: rng.next() * 6.28, c: cols[Math.floor(rng.next() * cols.length)] });
    for (let z = 2; z < S - 2; z += 1.5) for (let x = 2; x < S - 2; x += 1.5) {
      const jx = x + rng.range(-0.6, 0.6), jz = z + rng.range(-0.6, 0.6), h = t.heightAt(jx, jz), sl = t.slopeAt(jx, jz, 2), k = t.pavedAt(jx, jz);
      if (h < t.waterLevel + 0.6 || k > 0.1 || sl > 0.6) continue;
      const d = f(jx / 40 + 5, jz / 40 + 2, 3) * 0.5 + 0.5, r = rng.next(), r2 = rng.next(), r3 = rng.next(), s = 0.45 + rng.next() * 0.35;
      if (open(jx, jz, 2)) continue;
      if (biome === 'temperate') {
        if (sl < 0.35 && h < 18 && r < 0.12 + 0.6 * d * (1 - sl * 2)) push(G, jx, jz, s, GRASS);
        if (sl < 0.3 && r2 < 0.05 * d * d * 2) push(F, jx, jz, s * 0.5, FLOWER);
      } else if (biome === 'desert') {
        const oasis = h < t.waterLevel + 2.6;
        if (oasis && r < 0.3) push(G, jx, jz, s, GRASS); else if (!oasis && sl < 0.3 && r < 0.05) push(G, jx, jz, s, DRY);
      } else if (sl < 0.3 && r < 0.14 * (0.5 + d)) push(G, jx, jz, s, YARD);
      if (r3 < 0.02 + sl * 0.12 + (biome === 'desert' ? 0.03 : 0)) push(P, jx, jz, 0.35 + r2 * 0.5 + sl * 0.6, biome === 'desert' ? SAND_PEBBLE : PEBBLE);
    }
    const W: Inst[] = [], L: Inst[] = [], rivers = riversOf(getMap(c.mapName)), wet = new Rng(41);
    if (biome !== 'urban') for (let z = 2; z < S - 2; z += 1.1) for (let x = 2; x < S - 2; x += 1.1) {
      const jx = x + wet.range(-0.5, 0.5), jz = z + wet.range(-0.5, 0.5), over = t.heightAt(jx, jz) - t.waterLevel;
      if (over < -0.7 || open(jx, jz, 3)) continue;
      const stone = wet.next(), tone = biome === 'desert' ? SAND_PEBBLE : PEBBLE, tint = biome === 'desert' ? SAND_ROCK : ROCK;
      if (over > -0.3 && over < 0.4 && stone < 0.012) push(R, jx, jz, 0.35 + stone * 40, tint);
      else if (over >= 0 && over < 1.1 && stone > 0.955) push(P, jx, jz, 0.22 + (stone - 0.955) * 7, tone);
      if (over > 0.3) {
        if (over > 1.3 && stone > 0.93 && stone < 0.95 && f(jx / 9 + 3, jz / 9 + 11, 2) > 0 && t.slopeAt(jx, jz, 2) > 0.42) push(R, jx, jz, 0.5 + (stone - 0.93) * 55, tint);
        continue;
      }
      if (flowAt(rivers, jx, jz)[2] > 0) continue;
      const stand = f(jx / 14 + 31, jz / 14 + 7, 2), r = wet.next(), col = Math.floor(wet.next() * 6);
      if (over > -0.3 && stand > 0.08 && r < 0.55) W.push({ x: jx, y: t.heightAt(jx, jz), z: jz, s: 0.6 + wet.next() * 0.5, yaw: wet.next() * 6.28, c: REED[col % REED.length] });
      else if (over < -0.2 && stand < -0.06 && r < 0.22) L.push({ x: jx, y: t.waterLevel + 0.09, z: jz, s: 0.3 + wet.next() * 0.35, yaw: wet.next() * 6.28, c: LILY[col % LILY.length] });
    }
    this.mk(tuftGeo(), W, false); this.mk(padGeo(), L, false);
    this.mk(BM.rock(), R, false, withFog(vegMaterial())); this.stage.invalidateShadows();
    const rock = new THREE.IcosahedronGeometry(0.5, 0); rock.setAttribute('color', new THREE.Float32BufferAttribute(new Array(rock.attributes.position.count * 3).fill(1), 3));
    this.mk(tuftGeo(), G, false); this.mk(flowerGeo(), F, false); this.mk(rock, P, true);
  }

  private mk(geo: THREE.BufferGeometry, L: Inst[], flat: boolean, mat: THREE.Material = this.mat) {
    const byTile = new Map<number, Inst[]>();
    for (const o of L) { const k = tileKey(o.x, o.z), T = byTile.get(k); T ? T.push(o) : byTile.set(k, [o]); }
    for (const T of byTile.values()) {
      const mesh = new THREE.InstancedMesh(geo, mat, T.length);
      mesh.castShadow = mesh.receiveShadow = mat !== this.mat;
      T.forEach((o, i) => {
        this.q.setFromAxisAngle(this.ax, o.yaw); this.m4.compose(this.p.set(o.x, o.y - 0.05 + (flat ? 0.1 : 0), o.z), this.q, this.sc.set(o.s, flat ? o.s * 0.6 : o.s, o.s));
        mesh.setMatrixAt(i, this.m4); mesh.setColorAt(i, this.col.setHex(o.c));
      });
      mesh.count = T.length; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; mesh.computeBoundingSphere();
      this.stage.scene.add(mesh); this.meshes.push(mesh);
    }
  }
}
