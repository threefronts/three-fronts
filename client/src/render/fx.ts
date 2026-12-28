import * as THREE from 'three';
import { FX_LAYER, occluded, SOFT, type Stage } from './stage';
import type { SimClient, ViewUnit } from '../client/client';
import { P_STRIDE } from '../host/protocol';
import { makePuffTexture, makeSmokeTexture } from './textures';
import { type FactionKey } from './factionModels';
import { vehicles } from './vehicles';
import { SHARED } from './materials';
import { CLOUD, FLASH, FLASH_GLSL, FOG, LIGHTS } from './fog';
import { Bolts, Flames } from './volumetrics';
import { Lasers } from './lasers';
import type { GameEvent } from '../sim/world';
import { floorH } from '../sim/config';
import { INF } from './worldView';
import { turretAt, turretFlying } from './turretToss';

const SCUD_TAIL = 3, SMOKING = 0.6, BURNING = 0.3;
const HERO_BARREL: Record<string, number> = { titan: 5.6, dragon: 4.7, ironside: 5 };
const WASH_RATE: Record<string, number> = { low: 0.35, medium: 0.65, high: 1, ultra: 1.3 };
const SAND = [0.7, 0.58, 0.4], GRIT = [0.5, 0.49, 0.46], ASH = [0.2, 0.19, 0.18], SPRAY = [0.86, 0.9, 0.95], LEAF = [0.32, 0.42, 0.18];
const HEAD0 = [1, 0.85, 0.5, 1], HEAD1 = [1, 0.4, 0.1, 0];
type Mat = [color: number, chunkX: number, chunkY: number, chunkZ: number, burnChance: number, glintsPerChunk: number];
const WOOD: Mat = [0x7a5a3a, 2.4, 0.12, 0.3, 0.35, 0.5], BRICK: Mat = [0x8a4636, 0.7, 0.45, 0.4, 0, 0.6], GLASS: Mat = [0x9a9a96, 1, 0.3, 1, 0, 2], METAL: Mat = [0x6a7078, 1.6, 0.06, 1.2, 0, 0];
const MATS: Record<string, Mat> = { house: WOOD, farm: WOOD, apartment: BRICK, hall: BRICK, market: BRICK, tower: GLASS, shop: GLASS, factory: METAL, warehouse: METAL };
const DUST = { sp: 1.4, up: 0.5, life: [0.8, 1.6] as [number, number], s0: 0.6, s1: 1.8, c0: [0.5, 0.44, 0.36, 0.4], c1: [0.5, 0.44, 0.36, 0], flat: true };

class Particles {
  mesh: THREE.Mesh; n: number; private live = 0; private replace = 0; private dirtyLo = -1; private dirtyHi = -1;
  px: Float32Array; py: Float32Array; pz: Float32Array; vx: Float32Array; vy: Float32Array; vz: Float32Array;
  age: Float32Array; life: Float32Array; s0: Float32Array; s1: Float32Array; c0: Float32Array; c1: Float32Array; drag: Float32Array; grav: Float32Array; rot: Float32Array; rv: Float32Array;
  aPos: THREE.InstancedBufferAttribute; aCol: THREE.InstancedBufferAttribute; aRot: THREE.InstancedBufferAttribute; aVel: THREE.InstancedBufferAttribute;
  constructor(cap: number, tex: THREE.Texture, additive: boolean, scene: THREE.Scene, stretch: number, light: { value: THREE.Color }, private wind = 0) {
    this.n = cap;
    const mk = () => new Float32Array(cap);
    this.px = mk(); this.py = mk(); this.pz = mk(); this.vx = mk(); this.vy = mk(); this.vz = mk(); this.age = mk(); this.life = mk().fill(0); this.s0 = mk(); this.s1 = mk();
    this.drag = mk(); this.grav = mk(); this.rot = mk(); this.rv = mk(); this.c0 = new Float32Array(cap * 4); this.c1 = new Float32Array(cap * 4);
    const g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aRot = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2).setUsage(THREE.DynamicDrawUsage);
    this.aVel = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.aPos); g.setAttribute('iCol', this.aCol); g.setAttribute('iRot', this.aRot); g.setAttribute('iVel', this.aVel); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uTex: { value: tex }, uStretch: { value: stretch }, uLight: light, uNight: SHARED.uNight, uSun: { value: SHARED.sunDir }, ...LIGHTS, uFogInv: FOG.uFogInv, ...SOFT },
      vertexShader: `attribute vec4 iPos; attribute vec4 iCol; attribute vec2 iRot; attribute vec3 iVel; uniform float uStretch; varying vec2 vUv; varying vec4 vCol; varying float vSz; varying vec2 vQ; varying vec3 vW; varying vec2 vRot;
        void main(){ vRot = iRot; vUv = uv; vCol = iCol; vSz = iPos.w;
          vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec2 sv = vec2(dot(iVel, r), dot(iVel, u)); float sl = length(sv) * uStretch; vec2 p = position.xy * iPos.w;
          if (sl > 0.05) { vec2 ax = sv / length(sv); p.x *= 1.0 + sl; p.y /= 1.0 + sl*0.25; p = vec2(ax.x*p.x - ax.y*p.y, ax.y*p.x + ax.x*p.y); }
          else { float c = cos(iRot.x), s = sin(iRot.x); p = vec2(p.x*c - p.y*s, p.x*s + p.y*c); }
          vQ = p / iPos.w * 2.0; vec3 w = iPos.xyz + r*p.x + u*p.y; vW = w; gl_Position = projectionMatrix*viewMatrix*vec4(w,1.0); }`,
      fragmentShader: `uniform sampler2D uTex, tDepth; uniform vec3 uLight, uSun; uniform vec2 uSoftRes; uniform float uDepthR, uNight; varying vec2 vUv; varying vec4 vCol; varying float vSz; varying vec2 vQ; varying vec3 vW; varying vec2 vRot;
        ${additive ? '' : `uniform float uFogInv;\n${FLASH_GLSL}`}
        void main(){ vec4 tx = texture2D(uTex, vUv); float soft = clamp((texture2D(tDepth, gl_FragCoord.xy / uSoftRes).r - gl_FragCoord.z) * uDepthR / clamp(vSz*0.1, 0.25, 0.8), 0.0, 1.0); ${additive ? 'float a = smoothstep(0.12, 0.45, tx.a) * vCol.a * soft; vec3 cc = mix(vec3(dot(vCol.rgb, vec3(0.333))), vCol.rgb, 1.0 + 0.8*uNight) * (1.0 - 0.3*uNight); gl_FragColor = vec4(max(cc, 0.0) * a, a);' : `float age = vRot.y, c = cos(vRot.x), s = sin(vRot.x), d = tx.b + (texture2D(uTex, vUv*1.9 + vRot.x).b - 0.5)*0.45, cut = 0.04 + 0.55*age*age;
          float a = smoothstep(cut, cut + 0.2, d) * tx.a * min(1.0, vCol.a*1.5) * soft;
          if (a < 0.004) discard;
          vec2 t = tx.rg*2.0 - 1.0; t = vec2(t.x*c - t.y*s, t.x*s + t.y*c);
          vec3 n = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0])*t.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1])*t.y + vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])*sqrt(max(0.05, 1.0 - dot(t, t))));
          float l = (dot(n, uSun)*0.5 + 0.5) * mix(0.65, 1.0, d), band = smoothstep(0.4, 0.46, l)*0.55 + smoothstep(0.66, 0.72, l)*0.45;
          vec3 fl = flashAt(vW), lit = vCol.rgb * mix(vec3(0.58, 0.6, 0.69), vec3(1.22, 1.17, 1.09), band) + vec3(0.07, 0.062, 0.052)*band*band;
          gl_FragColor = vec4((lit * uLight + fl / max(1.0, max(fl.r, max(fl.g, fl.b))) * (0.06 + vCol.rgb * 1.3) * (0.6 + 0.4 * dot(n, normalize(fl + 1e-4)))) * mix(0.74, 1.0, smoothstep(cut + 0.04, cut + 0.24, d)), a);`} }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 12 : 10; this.mesh.layers.set(FX_LAYER); scene.add(this.mesh);
  }
  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, c0: number[], c1: number[], drag = 1, grav = 0) {
    if (FOG.sample(x, z) < 0.99) return;
    const i = this.live < this.n ? this.live++ : this.replace++ % this.n;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz; this.age[i] = 0; this.life[i] = life;
    this.s0[i] = s0; this.s1[i] = s1; this.drag[i] = drag; this.grav[i] = grav; this.rot[i] = Math.random() * 6.28; this.rv[i] = (Math.random() - 0.5) * 1.2;
    this.c0.set(c0, i * 4); this.c1.set(c1, i * 4);
    this.write(i, 0);
    if (this.dirtyLo < 0 || i < this.dirtyLo) this.dirtyLo = i;
    if (i > this.dirtyHi) this.dirtyHi = i;
  }
  blast(x: number, y: number, z: number, r: number) {
    const reach = r * 3;
    for (let i = 0; i < this.live; i++) {
      const dx = this.px[i] - x, dz = this.pz[i] - z, d = Math.hypot(dx, this.py[i] - y, dz);
      if (d >= reach) continue;
      const f = 1 - d / reach, h = Math.hypot(dx, dz) || 1, k = r * 5 * f;
      this.vx[i] += (dx / h) * k; this.vz[i] += (dz / h) * k; this.vy[i] += k * 0.2;
      this.drag[i] = Math.min(this.drag[i], 0.96); this.age[i] += (this.life[i] - this.age[i]) * 0.35 * f;
    }
  }
  private write(i: number, t: number) {
    const p = this.aPos.array as Float32Array, c = this.aCol.array as Float32Array, r = this.aRot.array as Float32Array, v = this.aVel.array as Float32Array;
    const po = i * 4, co = i * 4, vo = i * 3;
    v[vo] = this.vx[i]; v[vo + 1] = this.vy[i]; v[vo + 2] = this.vz[i];
    p[po] = this.px[i]; p[po + 1] = this.py[i]; p[po + 2] = this.pz[i]; p[po + 3] = this.s0[i] + (this.s1[i] - this.s0[i]) * Math.sqrt(t);
    const fi = Math.min(1, t * 12);
    for (let k = 0; k < 3; k++) c[co + k] = this.c0[co + k] + (this.c1[co + k] - this.c0[co + k]) * t;
    c[co + 3] = (this.c0[co + 3] + (this.c1[co + 3] - this.c0[co + 3]) * t) * fi; r[i * 2] = this.rot[i]; r[i * 2 + 1] = t;
  }
  private remove(i: number) {
    const last = --this.live;
    if (i === last) return;
    this.px[i] = this.px[last]; this.py[i] = this.py[last]; this.pz[i] = this.pz[last];
    this.vx[i] = this.vx[last]; this.vy[i] = this.vy[last]; this.vz[i] = this.vz[last];
    this.age[i] = this.age[last]; this.life[i] = this.life[last]; this.s0[i] = this.s0[last]; this.s1[i] = this.s1[last];
    this.drag[i] = this.drag[last]; this.grav[i] = this.grav[last]; this.rot[i] = this.rot[last]; this.rv[i] = this.rv[last];
    this.c0.copyWithin(i * 4, last * 4, last * 4 + 4); this.c1.copyWithin(i * 4, last * 4, last * 4 + 4);
  }
  update(dt: number) {
    if (dt > 0) for (let i = 0; i < this.live;) {
      this.age[i] += dt; const t = this.age[i] / this.life[i];
      if (t >= 1) { this.remove(i); continue; }
      const dr = Math.pow(this.drag[i], dt * 60);
      this.vx[i] *= dr; this.vy[i] = this.vy[i] * dr - this.grav[i] * dt; this.vz[i] *= dr;
      if (this.wind > 0) {
        this.vx[i] += SHARED.uWind.value.x * this.wind * dt;
        this.vz[i] += SHARED.uWind.value.z * this.wind * dt;
      }
      this.px[i] += this.vx[i] * dt; this.py[i] += this.vy[i] * dt; this.pz[i] += this.vz[i] * dt; this.rot[i] += this.rv[i] * dt;
      this.write(i, t); i++;
    }
    if (dt > 0 && this.live > 0) { this.dirtyLo = 0; this.dirtyHi = this.live - 1; }
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.live;
    if (this.dirtyLo >= 0 && this.live > this.dirtyLo) {
      const lo = this.dirtyLo, n = Math.min(this.dirtyHi, this.live - 1) - lo + 1;
      for (const a of [this.aPos, this.aCol, this.aRot, this.aVel]) { a.clearUpdateRanges(); a.addUpdateRange(lo * a.itemSize, n * a.itemSize); a.needsUpdate = true; }
    }
    this.dirtyLo = this.dirtyHi = -1;
  }
  get alive() { return this.live; }
}

const TR_CAP = 600;
const DECO = (() => {
  const vc = (g: THREE.BufferGeometry, f: (x: number, y: number) => number) => { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.fill(f(p.getX(i), p.getY(i)), i * 3, i * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
  const plus = new THREE.Shape([[-0.18, -0.5], [0.18, -0.5], [0.18, -0.18], [0.5, -0.18], [0.5, 0.18], [0.18, 0.18], [0.18, 0.5], [-0.18, 0.5], [-0.18, 0.18], [-0.5, 0.18], [-0.5, -0.18], [-0.18, -0.18]].map(([x, y]) => new THREE.Vector2(x, y)));
  return {
    disc: vc(new THREE.RingGeometry(0, 1, 48, 6), (x, y) => 0.2 + 0.8 * Math.hypot(x, y) ** 4).rotateX(-Math.PI / 2),
    wedge: vc(new THREE.RingGeometry(0, 1, 16, 6, 0, 1.1), (x, y) => (Math.max(0, Math.atan2(y, x)) / 1.1) ** 2).rotateX(-Math.PI / 2),
    shock: vc(new THREE.RingGeometry(0.55, 1, 48, 2), (x, y) => ((Math.hypot(x, y) - 0.55) / 0.45) ** 2).rotateX(-Math.PI / 2),
    pillar: vc(new THREE.CylinderGeometry(1, 1, 1, 24, 4, true), (_x, y) => (0.5 - y) ** 1.5).translate(0, 0.5, 0),
    plus: new THREE.ShapeGeometry(plus),
  };
})();

export class Fx {
  smoke: Particles; glow: Particles; flames: Flames; bolts: Bolts; lasers: Lasers; private bFires: number[] = []; debris: THREE.InstancedMesh; tracers: THREE.Mesh; private trA = new Float32Array(TR_CAP * 4); private trB = new Float32Array(TR_CAP * 4); private trN = 0;
  private decos: { m: THREE.Mesh; t: number; life: number; op: number; mode: number; v: number; s: number; base: ArrayLike<number> | null }[] = [];
  private dN = 3500; private dAlloc = 0; private dState = new Uint8Array(this.dN); private dPos = new Float32Array(this.dN * 3); private dVel = new Float32Array(this.dN * 3);
  private dSlots = new Int32Array(this.dN); private dUsed = 0; private dFree = new Int32Array(this.dN); private dFreeN = 0; private dReplace = 0; private dSpawn = new Uint8Array(this.dN); private dColorLo = -1; private dColorHi = -1;
  private dRot = new Float32Array(this.dN * 3); private dRv = new Float32Array(this.dN * 3); private dSc = new Float32Array(this.dN * 3); private dRest = new Float32Array(this.dN);
  private tr: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t: number; b: number }[] = []; private trDirty = false;
  private bombers: { mesh: THREE.Mesh; x0: number; z0: number; dx: number; dz: number; speed: number; t: number; t0: number; len: number }[] = [];
  private bomberGeos: Record<FactionKey, THREE.BufferGeometry> = { aegis: vehicles().geo('bomber_aegis'), dominion: vehicles().geo('bomber'), militia: vehicles().geo('bomber') };
  private bomberMats = new Map<number, THREE.MeshStandardMaterial>();
  private cargoGeo = vehicles().geo('cargo'); private droneGeo = vehicles().geo('drone');
  private drones: { mesh: THREE.Mesh; x: number; z: number; t0: number; d: number; ph: number }[] = [];
  private m = new THREE.Matrix4(); private e = new THREE.Euler(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private s = new THREE.Vector3(); private col = new THREE.Color();
  private wreckT = new Map<number, number>(); private projT = 0; private bT = 0; private siteC = new Map<number, number>(); private siteW = new Map<number, number>();
  private rings: { m: THREE.Mesh; t: number; life: number; r: number; op: number }[] = []; private ringGeo = new THREE.RingGeometry(0.92, 1, 48).rotateX(-Math.PI / 2);
  particleCount = 0;
  private light = { value: new THREE.Color(1, 1, 1) }; private uPrev = new Map<number, { x: number; z: number; t: number; e: number }>(); private dBurn = new Uint8Array(3500); private dustC = [0.5, 0.44, 0.36, 0.4]; private dustHex = 0x6e5a3e;

  constructor(private stage: Stage, private client: SimClient) {
    const scene = stage.scene;
    this.smoke = new Particles(6000, makeSmokeTexture(), false, scene, 0, this.light, 0.18); this.glow = new Particles(4000, makePuffTexture(), true, scene, 0.06, this.light);
    this.flames = new Flames(scene, this.light); this.bolts = new Bolts(scene); this.lasers = new Lasers(scene);
    const dg = new THREE.BoxGeometry(1, 1, 1), dm = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    this.debris = new THREE.InstancedMesh(dg, dm, this.dN); this.debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.debris.castShadow = false; this.debris.receiveShadow = true; this.debris.frustumCulled = false; this.debris.count = 0;
    this.dustC = client.biome === 'desert' ? [0.62, 0.5, 0.34, 0.4] : client.biome === 'urban' ? [0.46, 0.45, 0.43, 0.4] : [0.46, 0.4, 0.3, 0.4];
    this.dustHex = this.col.setRGB(this.dustC[0] * 0.55, this.dustC[1] * 0.52, this.dustC[2] * 0.5).getHex();
    this.debris.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.dN * 3), 3);
    scene.add(this.debris);
    const tg = new THREE.InstancedBufferGeometry(), tq = new THREE.PlaneGeometry(1, 1); tg.index = tq.index; tg.setAttribute('position', tq.attributes.position);
    tg.setAttribute('aA', new THREE.InstancedBufferAttribute(this.trA, 4).setUsage(THREE.DynamicDrawUsage)); tg.setAttribute('aB', new THREE.InstancedBufferAttribute(this.trB, 4).setUsage(THREE.DynamicDrawUsage)); tg.instanceCount = 0;
    this.tracers = new THREE.Mesh(tg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uNight: SHARED.uNight, ...SOFT },
      vertexShader: `attribute vec4 aA, aB; varying vec2 vQ; varying float vF, vB;
        void main(){ vQ = position.xy + 0.5; vF = aA.w; vB = aB.w; vec3 d = aB.xyz - aA.xyz, cz = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), sd = normalize(cross(d, cz) + 1e-5);
          gl_Position = projectionMatrix * viewMatrix * vec4(aA.xyz + d * vQ.x + sd * position.y * 0.16, 1.0); }`,
      fragmentShader: occluded(`uniform float uNight; varying vec2 vQ; varying float vF, vB;
        void main(){ float t = clamp(vF, 0.0, 1.0), fade = smoothstep(0.0, 0.15, t) * (1.0 - smoothstep(0.65, 1.0, t));
          float glow = exp(-abs(vQ.y*2.0 - 1.0) * 12.0);
          vec3 color = mix(mix(vec3(1.0, 0.25, 0.03), vec3(1.0, 0.95, 0.45), glow), vec3(1.0, 0.97, 0.88), smoothstep(0.7, 1.0, vQ.x) * glow * 0.7);
          gl_FragColor = vec4(color * glow * fade * smoothstep(0.0, 0.8, vQ.x) * (1.6 - 0.5*uNight) * vB, 1.0); }`),
    }));
    this.tracers.frustumCulled = false; this.tracers.renderOrder = 13; this.tracers.layers.set(FX_LAYER); scene.add(this.tracers);
  }

  private getBomberMat(owner: number): THREE.MeshStandardMaterial {
    let mat = this.bomberMats.get(owner);
    if (mat) return mat;
    const teamColor = new THREE.Color(this.client.players[owner]?.color ?? 0x99aabb);
    mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.35 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uTeam = { value: teamColor };
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aMask; attribute float aPart; varying float vMask; varying float vPart;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMask = aMask; vPart = aPart;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uTeam; varying float vMask; varying float vPart; vec3 bEm = vec3(0.0);')
        .replace('#include <color_fragment>', `#include <color_fragment>
          if (vMask >= 0.99) diffuseColor.rgb = uTeam * 0.95;
          else if (vMask > 0.01) diffuseColor.rgb = mix(diffuseColor.rgb, uTeam * 0.6, vMask * 0.45);
          if (vPart > 6.5 && vPart < 7.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.14, 0.22), 0.55);
          if (vPart > 8.5 && vPart < 11.5) bEm = diffuseColor.rgb * 2.2;
          if (vPart > 11.5 && vPart < 12.5) bEm = diffuseColor.rgb * 3.2;`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += bEm;');
    };
    this.bomberMats.set(owner, mat);
    return mat;
  }

  private addRing(x: number, y: number, z: number, r: number, color = 0xffd9a0, life = 0.5, op = 0.12) {
    if (FOG.sample(x, z) < 0.99) return;
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.set(x, y + 0.25, z); m.renderOrder = 11; this.stage.scene.add(m);
    this.rings.push({ m, t: 0, life, r: r * 2.4, op });
  }

  private deco(g: THREE.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, color: number, life: number, op: number, mode: number, v = 0, delay = 0) {
    if (FOG.sample(x, z) < 0.99) return;
    const ground = mode !== 2 && mode !== 3, m = new THREE.Mesh(ground ? g.clone() : g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, vertexColors: g !== DECO.plus }));
    m.position.set(x, y, z); m.scale.set(sx, sy, sx); m.renderOrder = 11; m.visible = m.frustumCulled = false; this.stage.scene.add(m);
    this.decos.push({ m, t: -delay, life, op, mode, v, s: sx, base: ground ? g.attributes.position.array : null });
  }

  private updateDecos(dt: number) {
    const nf = 1 - 0.45 * SHARED.uNight.value;
    for (let i = this.decos.length - 1; i >= 0; i--) {
      const d = this.decos[i], m = d.m, k = (d.t += dt) / d.life;
      if (k >= 1) { this.stage.scene.remove(m); (m.material as THREE.Material).dispose(); if (d.base) m.geometry.dispose(); this.decos.splice(i, 1); continue; }
      m.visible = k >= 0; if (k < 0) continue;
      let a = Math.min(1, k * 8) * (1 - k) ** 1.5;
      if (d.mode === 1) m.rotation.y = k * d.v;
      else if (d.mode === 2) { a = Math.min(1, k * 6) * (1 - k) ** 2; m.scale.x = m.scale.z = d.s * (0.6 + 0.4 * Math.min(1, k * 4)); }
      else if (d.mode === 3) { m.position.y += d.v * dt; m.quaternion.copy(this.stage.camera.quaternion); a = Math.min(1, k * 6) * (1 - k * k); }
      else if (d.mode === 4) { const sc = d.s * (0.12 + 0.88 * (1 - (1 - k) ** 3)); m.scale.set(sc, 1, sc); a = (1 - k) ** 2; }
      (m.material as THREE.MeshBasicMaterial).opacity = d.op * a * nf;
      if (d.base) {
        const b = d.base, pa = m.geometry.attributes.position as THREE.BufferAttribute, cr = Math.cos(m.rotation.y), sr = Math.sin(m.rotation.y), sx = m.scale.x, t = this.client.terrain;
        for (let j = 0; j < pa.count; j++) { const lx = b[j * 3] * sx, lz = b[j * 3 + 2] * sx; pa.setY(j, t.heightAt(m.position.x + lx * cr + lz * sr, m.position.z - lx * sr + lz * cr) - m.position.y + 0.3); }
        pa.needsUpdate = true;
      }
    }
  }

  private updateRings(dt: number) {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const g = this.rings[i], k = (g.t += dt) / g.life;
      if (k >= 1) { this.stage.scene.remove(g.m); (g.m.material as THREE.Material).dispose(); this.rings.splice(i, 1); continue; }
      g.m.scale.setScalar(g.r * (0.25 + 0.75 * Math.sqrt(k)));
      (g.m.material as THREE.MeshBasicMaterial).opacity = g.op * (1 - k) * (1 - 0.6 * SHARED.uNight.value);
    }
  }

  private addDebris(x: number, y: number, z: number, n: number, color: number, spread = 1, up = 1, burn = 0, dx = 0, dz = 0, m?: Mat) {
    if (FOG.sample(x, z) < 0.99) return;
    for (let k = 0; k < n; k++) {
      let i: number;
      if (this.dFreeN) i = this.dFree[--this.dFreeN], this.dSlots[this.dUsed++] = i;
      else if (this.dAlloc < this.dN) { i = this.dAlloc++; this.dSlots[this.dUsed++] = i; this.debris.count = this.dAlloc; }
      else i = this.dSlots[this.dReplace++ % this.dUsed];
      const a = Math.random() * 6.283, sp = (2 + Math.random() * 7) * spread;
      this.dPos.set([x + (Math.random() - 0.5) * 1.4, y + Math.random(), z + (Math.random() - 0.5) * 1.4], i * 3);
      const ds = dx || dz ? 1 : 0, ob = (4 + Math.random() * 6) * ds; this.dVel.set([Math.cos(a) * sp * (1 - 0.6 * ds) + dx * ob, (3 + Math.random() * 9) * up, Math.sin(a) * sp * (1 - 0.6 * ds) + dz * ob], i * 3);
      this.dRot.set([Math.random() * 6, Math.random() * 6, Math.random() * 6], i * 3); this.dRv.set([(Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12], i * 3);
      const sc = 0.12 + Math.random() * Math.random() * 0.6; if (m) this.dSc.set([sc * m[1] * (0.7 + Math.random() * 0.6), sc * m[2] * (0.7 + Math.random() * 0.6), sc * m[3] * (0.7 + Math.random() * 0.6)], i * 3); else this.dSc.set([sc * (0.7 + Math.random()), sc * (0.15 + Math.random() * 0.25), sc * (0.7 + Math.random())], i * 3);
      this.dState[i] = 1; this.dRest[i] = 0; this.dBurn[i] = Math.random() < burn ? 1 : 0; this.dSpawn[i] = 1;
      this.col.setHex(color).multiplyScalar(0.85 + Math.random() * 0.4); this.debris.setColorAt(i, this.col);
      if (this.dColorLo < 0 || i < this.dColorLo) this.dColorLo = i;
      if (i > this.dColorHi) this.dColorHi = i;
    }
  }

  private glints(x: number, y: number, z: number, n: number, dx = 0, dz = 0) {
    if (FOG.sample(x, z) < 0.99) return;
    for (let k = 0; k < n; k++) { const a = Math.random() * 6.283, sp = 1 + Math.random() * 3, ob = 2 + Math.random() * 4; this.glow.spawn(x + (Math.random() - 0.5) * 1.6, y + Math.random(), z + (Math.random() - 0.5) * 1.6, Math.cos(a) * sp + dx * ob, 1 + Math.random() * 4, Math.sin(a) * sp + dz * ob, 0.5 + Math.random() * 0.6, 0.14, 0.08, [0.85, 0.95, 1, 1], [0.5, 0.7, 0.9, 0], 0.98, 16); }
  }

  private puffs(sys: Particles, n: number, x: number, y: number, z: number, o: { sp: number; up: number; life: [number, number]; s0: number; s1: number; c0: number[]; c1: number[]; drag?: number; grav?: number; flat?: boolean; jit?: number }) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.283, sp = Math.random() * o.sp, j = o.jit ?? 0.5;
      sys.spawn(x + (Math.random() - 0.5) * j, y + (Math.random() - 0.3) * j, z + (Math.random() - 0.5) * j, Math.cos(a) * sp, o.flat ? 0.3 : (Math.random() * o.up + o.up * 0.3), Math.sin(a) * sp,
        o.life[0] + Math.random() * (o.life[1] - o.life[0]), o.s0 * (0.7 + Math.random() * 0.6), o.s1 * (0.7 + Math.random() * 0.6), o.c0, o.c1, o.drag ?? 0.97, o.grav ?? 0);
    }
  }

  handle(ev: GameEvent) {
    const cam = this.stage.target;
    switch (ev.t) {
      case 'expl': { this.stage.addHeat(ev.x, ev.y + 1.5, ev.z, Math.max(5, ev.r * 2.2), 1.2); { const big = ev.w === 'shell' || ev.w === 'bomb'; FLASH.push(ev.x, ev.y + 1.5, ev.z, Math.max(6, ev.r * (big ? 3.2 : 2.4)), [1, 0.62, 0.28], big ? 2.4 : 1.4); }
        const r = Math.max(1.5, ev.r), big = r >= 5, heavy = ev.w === 'shell' || ev.w === 'bomb', dc = this.dustC, tr = this.client.terrain;
        if (tr.heightAt(ev.x, ev.z) < tr.waterLevel && ev.y < tr.waterLevel + 1.5) { this.splash(ev.x, tr.waterLevel + 0.1, ev.z, r); break; }
        this.smoke.blast(ev.x, ev.y, ev.z, r); this.flames.blast(ev.x, ev.z, r);
        if (heavy && r >= 10) { this.bigBlast(ev.x, ev.y, ev.z, r); this.stage.shake = Math.max(this.stage.shake, 2.4 / (1 + Math.hypot(ev.x - cam.x, ev.z - cam.z) / 60)); break; }
        this.glow.spawn(ev.x, ev.y + 0.6, ev.z, 0, 0, 0, 0.08, r * 1.6, r * 2.4, [1, 0.9, 0.7, 0.85], [1, 0.6, 0.2, 0]);
        for (let k = 0, n = big ? 12 : 8, a0 = Math.random(); k < n; k++) { const a = (k + a0) / n * 6.283, sp = r * (k % 2 ? 9 : 14); this.glow.spawn(ev.x, ev.y + 0.8, ev.z, Math.cos(a) * sp, r * 2, Math.sin(a) * sp, 0.17, r * 0.55, r * 0.25, [1, 0.95, 0.55, 1], [1, 0.45, 0.05, 0], 0.82); }
        this.glow.spawn(ev.x, ev.y + 0.5, ev.z, 0, 0, 0, 0.2, r * 1.2, r * 2.0, [1, 0.7, 0.3, 0.6], [1, 0.35, 0.05, 0]);
        this.puffs(this.glow, 4 + Math.round(r * 1.6), ev.x, ev.y + 0.6, ev.z, { sp: r * 0.8, up: r * 1.4, life: [0.45, 1.0], s0: r * 0.7, s1: r * 1.7, c0: [1, 0.42, 0.06, 0.45], c1: [0.3, 0.04, 0, 0], drag: 0.93, jit: r * 0.6 });
        this.puffs(this.smoke, 4 + Math.round(r * 1.8), ev.x, ev.y + 1, ev.z, { sp: r * 0.5, up: r * 1.0, life: [big ? 2.4 : 1.5, big ? 4.5 : 3], s0: r * 0.7, s1: r * 2.1, c0: [0.05, 0.045, 0.04, 0.55], c1: [0.24, 0.23, 0.22, 0], drag: 0.985, jit: r * 0.6 });
        this.puffs(this.smoke, 5 + Math.round(r * 2.5), ev.x, ev.y + 0.3, ev.z, { sp: r * 2.4, up: 0, life: [0.8, 1.7], s0: r * 0.7, s1: r * 2.4, c0: [dc[0] * 0.85, dc[1] * 0.85, dc[2] * 0.85, 0.4], c1: [dc[0], dc[1], dc[2], 0], drag: 0.92, flat: true, jit: r * 0.5 });
        if (heavy) this.puffs(this.smoke, 4 + Math.round(r), ev.x, ev.y + 0.5, ev.z, { sp: r * 0.5, up: r * 4.5, life: [1.2, 2.4], s0: r * 0.5, s1: r * 1.6, c0: [dc[0] * 0.7, dc[1] * 0.7, dc[2] * 0.7, 0.75], c1: [dc[0], dc[1], dc[2], 0], drag: 0.9, grav: 6, jit: r * 0.3 });
        this.puffs(this.glow, 6 + Math.round(r * 3), ev.x, ev.y + 0.5, ev.z, { sp: r * 4.5, up: r * 4, life: [0.35, 0.9], s0: 0.28, s1: 0.08, c0: [1, 0.85, 0.5, 1], c1: [1, 0.3, 0.05, 0], drag: 0.975, grav: 26 });
        this.addDebris(ev.x, ev.y, ev.z, 3 + Math.round(r * 1.5), this.dustHex, 0.6 + r * 0.12, 1, 0.3);
        if (r >= 2.5) this.addDebris(ev.x, ev.y, ev.z, 1 + Math.round(r * 0.4), 0x55524c, 0.5 + r * 0.1, 1.2, 0.6);
        if (r >= 2.5) this.addRing(ev.x, ev.y, ev.z, r);
        if ((r >= 2.5 || heavy) && FOG.sample(ev.x, ev.z) >= 0.99) this.flames.ball(ev.x, ev.y + r * 0.5, ev.z, r * (heavy ? 1.5 : 1.2), heavy ? 1.6 : 1.1);
        const d = Math.hypot(ev.x - cam.x, ev.z - cam.z);
        this.stage.shake = Math.max(this.stage.shake, (r * 0.13) / (1 + d / 35));
        break;
      }
      case 'debris': { const m = MATS[ev.b]; this.addDebris(ev.x, ev.y, ev.z, ev.n, m ? m[0] : ev.color, 0.5, 0.5, m ? m[4] : 0, ev.dx, ev.dz, m); if (m?.[5]) this.glints(ev.x, ev.y, ev.z, Math.round(ev.n * m[5] * 3), ev.dx, ev.dz); } this.puffs(this.smoke, 1, ev.x, ev.y, ev.z, { sp: 1.5, up: 1.5, life: [1.5, 3], s0: 1.4, s1: 3.2, c0: [0.42, 0.38, 0.33, 0.45], c1: [0.45, 0.4, 0.35, 0] }); break;
      case 'collapse': {
        const r = ev.r;
        this.puffs(this.smoke, 26, ev.x, ev.y + 1, ev.z, { sp: r * 1.6, up: 2, life: [2.5, 6], s0: r * 0.5, s1: r * 1.9, c0: [0.45, 0.4, 0.34, 0.55], c1: [0.5, 0.46, 0.4, 0], drag: 0.95, jit: r });
        this.puffs(this.smoke, 10, ev.x, ev.y + 2, ev.z, { sp: 2, up: 5, life: [4, 9], s0: r * 0.6, s1: r * 2.0, c0: [0.09, 0.09, 0.09, 0.5], c1: [0.25, 0.24, 0.23, 0], jit: r });
        const d = Math.hypot(ev.x - cam.x, ev.z - cam.z); this.stage.shake = Math.max(this.stage.shake, 0.9 / (1 + d / 40)); break;
      }
      case 'tracer': this.glow.spawn(ev.x0, ev.y0, ev.z0, 0, 0, 0, 0.035, 0.4, 0.1, [1, 0.88, 0.55, 0.5], [1, 0.45, 0.1, 0]); { const heavy = !!ev.k && !INF.has(ev.k), b = this.trN++ % (heavy ? 2 : 4) === 0 ? (heavy ? 1.5 : 1) : 0.18; this.bulletImpact(ev.x1, ev.y1, ev.z1, b); this.tr.push({ x0: ev.x0, y0: ev.y0, z0: ev.z0, x1: ev.x1, y1: ev.y1, z1: ev.z1, t: 0, b }); } if (this.tr.length > 590) this.tr.shift(); this.trDirty = true; break;
      case 'muzzle': {
        if (ev.w === 'cannon' || ev.w === 'shell') this.stage.addHeat(ev.x, ev.y, ev.z, 4, 0.5);
        if (ev.w === 'cannon' || ev.w === 'shell') FLASH.push(ev.x, ev.y, ev.z, ev.w === 'shell' ? 9 : 7, [1, 0.75, 0.4], 1.1);
        const w = ev.w, ch = Math.cos(ev.h), sh = Math.sin(ev.h), L = ev.k && HERO_BARREL[ev.k] ? HERO_BARREL[ev.k] : w === 'shell' ? 4.6 : w === 'cannon' ? 4.2 : w === 'rocket' ? 1.4 : 0.9;
        const x = ev.x + ch * L, z = ev.z + sh * L, y = ev.y;
        if (w === 'rifle') { this.rifleFlash(ev.x, ev.y, ev.z, x, y, z, ch, sh); break; }
        if (w === 'rocket' && ev.k === 'rpg') { this.launch(ev.x, ev.z, x, y, z, ch, sh, this.client.setup[ev.owner]?.faction === 'aegis'); break; }
        const k = w === 'shell' ? 1.5 : w === 'cannon' ? 1 : 0.6;
        this.glow.spawn(x, y, z, 0, 0, 0, 0.07, 2.8 * k, 1.2 * k, [1, 0.95, 0.75, 1], [1, 0.5, 0.15, 0]);
        for (let i = 1; i <= 3; i++) this.glow.spawn(x + ch * i * 0.5 * k, y, z + sh * i * 0.5 * k, ch * 6 * k, 0, sh * 6 * k, 0.1, (1.6 - i * 0.3) * k, 0.3, [1, 0.7, 0.3, 0.9], [1, 0.3, 0.05, 0]);
        if (w !== 'rocket') for (const sd of [1, -1]) this.smoke.spawn(x, y, z, (ch * 2 - sh * sd * 4) * k, 0.6, (sh * 2 + ch * sd * 4) * k, 1.4 + Math.random(), 0.7 * k, 2.6 * k, [0.55, 0.53, 0.5, 0.45], [0.6, 0.58, 0.55, 0], 0.93);
        this.puffs(this.smoke, w === 'rocket' ? 3 : 2, x, y, z, { sp: 1.5, up: 0.8, life: [1.2, 2.4], s0: 0.8 * k, s1: 2.6 * k, c0: [0.5, 0.49, 0.47, 0.4], c1: [0.55, 0.53, 0.5, 0] });
        if (w !== 'rocket') {
          const gy = this.client.terrain.heightAt(x, z), dc = this.dustC;
          if (y - gy < 4) {
            for (let i = 0, n = Math.round(10 * k), a0 = Math.random(); i < n; i++) { const a = (i + a0) / n * 6.283, sp = (5 + Math.random() * 2) * k; this.smoke.spawn(x, gy + 0.3, z, Math.cos(a) * sp, 0.3, Math.sin(a) * sp, 0.8 + Math.random() * 0.8, 1, 3 * k, [dc[0], dc[1], dc[2], 0.4], [dc[0], dc[1], dc[2], 0], 0.9); }
            this.addRing(x, gy, z, 2 * k, 0xffe2b0, 0.35, 0.16);
          }
        }
        break;
      }
      case 'death':
        if (INF.has(ev.k)) { const dc = this.dustC; this.puffs(this.smoke, 2, ev.x, this.client.terrain.heightAt(ev.x, ev.z) + 0.2, ev.z, { sp: 1, up: 0.3, life: [0.5, 1], s0: 0.4, s1: 1.2, c0: [dc[0], dc[1], dc[2], 0.3], c1: [dc[0], dc[1], dc[2], 0], flat: true }); break; }
        this.glow.spawn(ev.x, ev.y + 1, ev.z, 0, 1, 0, 0.5, 3, 7, [1, 0.6, 0.2, 0.9], [0.3, 0.05, 0, 0]); this.puffs(this.smoke, 8, ev.x, ev.y + 1, ev.z, { sp: 3, up: 4, life: [2, 5], s0: 1.4, s1: 4, c0: [0.05, 0.05, 0.05, 0.7], c1: [0.2, 0.2, 0.2, 0] }); break;
      case 'bomber': {
        const f = this.client.setup[ev.owner]?.faction;
        const fk: FactionKey = f === 'dominion' || f === 'militia' ? f : 'aegis';
        const m = new THREE.Mesh(ev.plane === 'cargo' ? this.cargoGeo : this.bomberGeos[fk], this.getBomberMat(ev.owner)); m.castShadow = true; this.stage.scene.add(m);
        const dx = ev.x1 - ev.x0, dz = ev.z1 - ev.z0, len = Math.hypot(dx, dz);
        this.bombers.push({ mesh: m, x0: ev.x0, z0: ev.z0, dx: dx / len, dz: dz / len, speed: ev.speed, t: -ev.delay, t0: this.client.time + ev.delay, len }); m.visible = false; break;
      }
      case 'drone': {
        const m = new THREE.Mesh(this.droneGeo, this.getBomberMat(ev.owner)); m.castShadow = true; this.stage.scene.add(m);
        this.drones.push({ mesh: m, x: ev.x, z: ev.z, t0: this.client.time, d: ev.d, ph: Math.random() * 6.28 }); break;
      }
      case 'construct': case 'built': {
        const gy = this.client.terrain.heightAt(ev.x, ev.z);
        this.puffs(this.smoke, ev.t === 'built' ? 22 : 8, ev.x, gy + 0.5, ev.z, { sp: ev.t === 'built' ? 7 : 3, up: 1, life: [1.2, 2.6], s0: 1.8, s1: 5.5, c0: [0.5, 0.44, 0.34, 0.5], c1: [0.5, 0.44, 0.34, 0], flat: true, jit: 3 });
        if (ev.t === 'built') {
          const b = this.client.buildings.find((x) => Math.abs(x.cx - ev.x) < 0.5 && Math.abs(x.cz - ev.z) < 0.5), top = b ? b.baseY + b.floors * floorH(b.type) : gy + 4, r = b ? Math.max(b.w, b.d) * 1.6 : 4;
          FLASH.push(ev.x, top + 2, ev.z, r * 3, [1, 0.9, 0.6], 1.6); this.addRing(ev.x, gy, ev.z, r); this.addRing(ev.x, top - 0.2, ev.z, r * 0.7);
          this.glow.spawn(ev.x, top + 1, ev.z, 0, 0, 0, 0.25, r * 1.2, r * 2.4, [1, 0.95, 0.75, 0.7], [1, 0.7, 0.3, 0]);
          this.puffs(this.glow, 26, ev.x, top + 0.5, ev.z, { sp: r * 2.2, up: 9, life: [0.5, 1.1], s0: 0.35, s1: 0.1, c0: [1, 0.92, 0.6, 1], c1: [1, 0.5, 0.1, 0], drag: 0.97, grav: 18, jit: r });
          this.puffs(this.smoke, 10, ev.x, top, ev.z, { sp: r * 0.8, up: 2.5, life: [1.5, 3], s0: 1.5, s1: 4.5, c0: [0.62, 0.6, 0.56, 0.45], c1: [0.62, 0.6, 0.56, 0], jit: r });
        }
        break;
      }
      case 'upgrade': case 'heroReady': {
        const gy = this.client.terrain.heightAt(ev.x, ev.z), hero = ev.t === 'heroReady', r = hero ? 3 : 4;
        this.addRing(ev.x, gy, ev.z, r, 0xffc84a, 0.9, 0.22); this.addRing(ev.x, gy + 0.1, ev.z, r * 0.6, 0xffe08a, 0.6, 0.2);
        this.deco(DECO.pillar, ev.x, gy, ev.z, hero ? 2.4 : 1.6, hero ? 44 : 18, 0xffd070, hero ? 2.2 : 1.4, 0.55, 2); this.deco(DECO.pillar, ev.x, gy, ev.z, hero ? 0.9 : 0.6, hero ? 60 : 24, 0xfff0c0, hero ? 1.8 : 1.1, 0.8, 2);
        this.deco(DECO.disc, ev.x, gy + 0.15, ev.z, r * 1.4, 1, 0xffb040, 1.6, 0.35, 0);
        this.glow.spawn(ev.x, gy + 3, ev.z, 0, 4, 0, 0.6, hero ? 5 : 4, 1, [1, 0.85, 0.35, 0.8], [1, 0.6, 0.1, 0]);
        this.puffs(this.glow, hero ? 30 : 20, ev.x, gy + 1, ev.z, { sp: 2.5, up: 10, life: [0.7, 1.4], s0: 0.45, s1: 0.1, c0: [1, 0.9, 0.45, 1], c1: [1, 0.6, 0.1, 0], drag: 0.97, grav: 4, jit: r });
        FLASH.push(ev.x, gy + 3, ev.z, 14, [1, 0.8, 0.4], 1.2); break;
      }
      case 'heroLost': {
        const gy = this.client.terrain.heightAt(ev.x, ev.z);
        this.addRing(ev.x, gy, ev.z, 6, 0xffb040, 0.8, 0.25); FLASH.push(ev.x, gy + 2, ev.z, 18, [1, 0.6, 0.25], 2.4);
        this.puffs(this.glow, 24, ev.x, gy + 1, ev.z, { sp: 9, up: 9, life: [0.4, 1.0], s0: 0.5, s1: 0.1, c0: [1, 0.85, 0.4, 1], c1: [1, 0.3, 0.05, 0], grav: 18, jit: 1 });
        this.puffs(this.smoke, 14, ev.x, gy + 1.5, ev.z, { sp: 2, up: 5, life: [4, 9], s0: 2, s1: 6, c0: [0.04, 0.04, 0.04, 0.7], c1: [0.22, 0.22, 0.22, 0], jit: 2 });
        this.addDebris(ev.x, gy, ev.z, 10, 0xb08a30, 1.2, 1.3, 0.6); break;
      }
      case 'repair': case 'frenzy': case 'reveal': {
        const gy = this.client.terrain.heightAt(ev.x, ev.z), R = ev.r ?? 15, col = ev.t === 'repair' ? 0x60ff90 : ev.t === 'frenzy' ? 0xff4a28 : 0x60b8ff;
        const c0 = ev.t === 'repair' ? [0.4, 1, 0.55, 1] : ev.t === 'frenzy' ? [1, 0.35, 0.15, 1] : [0.45, 0.75, 1, 1], c1 = [c0[0] * 0.6, c0[1] * 0.6, c0[2] * 0.6, 0];
        this.addRing(ev.x, gy, ev.z, R / 2.4, col, 1.3, 0.3);
        FLASH.push(ev.x, gy + 3, ev.z, R, c0 as [number, number, number], 1.0);
        if (ev.t === 'repair') {
          this.deco(DECO.disc, ev.x, gy + 0.2, ev.z, R, 1, col, 3, 0.3, 0);
          for (let i = 0; i < 12; i++) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * R * 0.85, x = ev.x + Math.cos(a) * d, z = ev.z + Math.sin(a) * d, s = 1.1 + Math.random() * 0.8; this.deco(DECO.plus, x, this.client.terrain.heightAt(x, z) + 1.2, z, s, s, 0x70ff98, 1.5 + Math.random() * 0.6, 0.9, 3, 2.4, i * 0.12); }
        } else if (ev.t === 'frenzy') {
          this.deco(DECO.shock, ev.x, gy + 0.25, ev.z, R * 1.05, 1, 0xff3a18, 0.75, 0.85, 4); this.deco(DECO.shock, ev.x, gy + 0.3, ev.z, R * 0.7, 1, 0xff8a30, 1.1, 0.6, 4, 0, 0.15);
          this.deco(DECO.disc, ev.x, gy + 0.2, ev.z, R, 1, 0xff2a10, 1.4, 0.25, 0);
          this.puffs(this.glow, 36, ev.x, gy + 0.6, ev.z, { sp: R * 0.9, up: 5, life: [0.9, 1.8], s0: 0.32, s1: 0.08, c0: [1, 0.55, 0.15, 1], c1: [1, 0.15, 0.02, 0], drag: 0.96, grav: -1.5, jit: R * 0.8 });
        } else {
          this.deco(DECO.wedge, ev.x, gy + 0.25, ev.z, R, 1, col, 2.6, 0.55, 1, 9.4); this.deco(DECO.disc, ev.x, gy + 0.2, ev.z, R, 1, col, 2.6, 0.18, 0);
          this.addRing(ev.x, gy + 0.1, ev.z, R / 3.6, col, 0.9, 0.22);
        }
        if (ev.t !== 'reveal') for (let i = 0; i < 40; i++) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * R, x = ev.x + Math.cos(a) * d, z = ev.z + Math.sin(a) * d; this.glow.spawn(x, this.client.terrain.heightAt(x, z) + 0.5, z, 0, 2.5 + Math.random() * 3, 0, 0.8 + Math.random() * 0.8, 0.5, 0.15, c0, c1, 0.98); }
        break;
      }
      case 'captured': {
        const pl = this.client.players.find((q) => q.team === ev.team), col = pl ? pl.color : 0xffffff, cr = (col >> 16 & 255) / 255, cg = (col >> 8 & 255) / 255, cb = (col & 255) / 255, y = this.client.terrain.heightAt(ev.x, ev.z);
        this.glow.spawn(ev.x, y + 1.5, ev.z, 0, 0, 0, 1.1, 4, 26, [cr, cg, cb, 0.75], [cr, cg, cb, 0]);
        this.glow.spawn(ev.x, y + 0.4, ev.z, 0, 0, 0, 0.7, 2, 14, [1, 1, 1, 0.6], [cr, cg, cb, 0]);
        for (let k = 0, a0 = Math.random(); k < 14; k++) { const a = (k + a0) / 14 * 6.283; this.glow.spawn(ev.x, y + 1, ev.z, Math.cos(a) * 9, 7 + (k % 3) * 2, Math.sin(a) * 9, 0.9, 1.1, 0.3, [cr, cg, cb, 1], [cr, cg, cb, 0]); }
        break;
      }
      case 'tunnel': this.puffs(this.smoke, 10, ev.x, this.client.terrain.heightAt(ev.x, ev.z) + 0.4, ev.z, { sp: 5, up: 1, life: [1, 2.2], s0: 1.4, s1: 4, c0: [0.55, 0.46, 0.32, 0.5], c1: [0.55, 0.46, 0.32, 0], flat: true }); break;
      case 'heal': {
        const t = this.client.terrain, y0 = t.heightAt(ev.x, ev.z) + 0.9, y1 = t.heightAt(ev.x1, ev.z1) + 0.9;
        for (let i = 0; i < 5; i++) { const k = Math.random(); this.glow.spawn(ev.x + (ev.x1 - ev.x) * k, y0 + (y1 - y0) * k + Math.sin(k * 3.14) * 0.6, ev.z + (ev.z1 - ev.z) * k, 0, 0.6, 0, 0.5, 0.6, 0.2, [0.55, 1, 0.65, 1], [0.9, 1, 0.9, 0]); }
        this.glow.spawn(ev.x1, y1 + 0.3, ev.z1, 0, 1.4, 0, 0.8, 1.1, 0.3, [0.5, 1, 0.6, 1], [1, 1, 1, 0]); break;
      }
      case 'board': case 'unload': this.puffs(this.smoke, 4, ev.x, this.client.terrain.heightAt(ev.x, ev.z) + 0.3, ev.z, { sp: 2.5, up: 0.3, life: [0.6, 1.2], s0: 0.8, s1: 2, c0: [0.5, 0.44, 0.34, 0.4], c1: [0.5, 0.44, 0.34, 0], flat: true }); break;
      case 'promote': { const y = this.client.terrain.heightAt(ev.x, ev.z) + 2; this.glow.spawn(ev.x, y, ev.z, 0, 2, 0, 0.6, 2.5, 5, [1, 0.85, 0.3, 0.9], [1, 0.6, 0.1, 0]); break; }
      case 'storm': case 'smoke': {
        const gy = this.client.terrain.heightAt(ev.x, ev.z), R = ev.r ?? 30, c = ev.t === 'smoke' ? [0.62, 0.64, 0.66] : [0.7, 0.58, 0.38];
        this.addRing(ev.x, gy, ev.z, R / 2.4, ev.t === 'smoke' ? 0xa8adb2 : 0xd6aa60, 1.6, 0.3);
        this.puffs(this.smoke, 40, ev.x, gy + 1, ev.z, { sp: R * 0.6, up: 2, life: [2.5, 5], s0: 3, s1: 9, c0: [c[0], c[1], c[2], 0.55], c1: [c[0], c[1], c[2], 0], drag: 0.97, jit: R * 0.8 });
        break;
      }
      case 'ambush': { const gy = this.client.terrain.heightAt(ev.x, ev.z); this.puffs(this.smoke, 18, ev.x, gy + 0.5, ev.z, { sp: 7, up: 2, life: [1, 2.4], s0: 1.5, s1: 4.5, c0: [0.55, 0.46, 0.32, 0.6], c1: [0.55, 0.46, 0.32, 0], flat: true, jit: 3 }); FLASH.push(ev.x, gy + 2, ev.z, 10, [1, 0.6, 0.25], 1.2); break; }
      case 'recovered': case 'surge': case 'salvaged': {
        const gy = this.client.terrain.heightAt(ev.x, ev.z), c0 = ev.t === 'surge' ? [1, 0.3, 0.2, 1] : ev.t === 'recovered' ? [0.5, 1, 0.6, 1] : [1, 0.8, 0.4, 1];
        this.addRing(ev.x, gy, ev.z, ev.t === 'surge' ? 8 : 2.5, ev.t === 'surge' ? 0xff4a30 : 0x7dff9a, 0.8, 0.3);
        for (let i = 0; i < 14; i++) { const a = Math.random() * 6.283; this.glow.spawn(ev.x + Math.cos(a) * 2, gy + 0.6, ev.z + Math.sin(a) * 2, Math.cos(a) * 2, 3 + Math.random() * 3, Math.sin(a) * 2, 0.9, 0.6, 0.15, c0, [c0[0], c0[1], c0[2], 0], 0.97); }
        break;
      }
      case 'bolt':
        this.puffs(this.smoke, ev.t === 'bolt' ? 4 : 16, ev.x, this.client.terrain.heightAt(ev.x, ev.z) + 0.4, ev.z, { sp: ev.t === 'bolt' ? 2 : 6, up: 0.6, life: [0.8, 2], s0: 1.2, s1: 3.6, c0: [0.5, 0.44, 0.34, 0.45], c1: [0.5, 0.44, 0.34, 0], flat: true, jit: 2 });
        if (ev.t === 'bolt') for (let i = 0; i < 8; i++) this.glow.spawn(ev.x, this.client.terrain.heightAt(ev.x, ev.z) + 1.2, ev.z, (Math.random() - 0.5) * 6, 3 + Math.random() * 3, (Math.random() - 0.5) * 6, 0.4, 0.25, 0.05, [1, 0.85, 0.4, 1], [1, 0.4, 0.05, 0], 0.97, 14);
        break;
      case 'spawn': this.puffs(this.smoke, 3, ev.x, this.client.terrain.heightAt(ev.x, ev.z) + 0.3, ev.z, { sp: 2, up: 0, life: [0.8, 1.4], s0: 1, s1: 2.5, c0: [0.4, 0.34, 0.26, 0.35], c1: [0.4, 0.34, 0.26, 0], flat: true }); break;
    }
  }

  update(dt: number) {
    const c = this.client;
    FLASH.decay(dt);
    for (const e of c.events) this.handle(e); c.events.length = 0;
    for (let i = this.later.length - 1; i >= 0; i--) if ((this.later[i].t -= dt) <= 0) { this.later[i].f(); this.later.splice(i, 1); }
    this.projT += dt;
    const now = performance.now();
    for (const z of c.zones) {
      if (z.until <= c.time) continue;
      const sm = z.kind === 'smoke';
      for (let i = 0, n = Math.random() < dt * (sm ? 60 : 20) ? (sm ? 3 : 1) : 0; i < n; i++) {
        const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * z.r, x = z.x + Math.cos(a) * d, zz = z.z + Math.sin(a) * d;
        if (sm) this.smoke.spawn(x, c.terrain.heightAt(x, zz) + 0.5 + Math.random() * 2.5, zz, (Math.random() - 0.5) * 1.2, 0.25, (Math.random() - 0.5) * 1.2, 3.5, 4, 9, [0.66, 0.68, 0.7, 0.7], [0.6, 0.62, 0.64, 0], 0.99);
        else this.smoke.spawn(x, c.terrain.heightAt(x, zz) + 0.8 + Math.random() * 3, zz, 7 + Math.random() * 3, 0.3, 2 + Math.random() * 2, 2.4, 3, 8, [0.72, 0.6, 0.4, 0.4], [0.72, 0.6, 0.4, 0], 0.99);
      }
      if (z.kind === 'storm' && Math.random() < dt * 0.4) this.strike(z.x, z.z, z.r);
    }
    for (const b of c.buildings) {
      if (b.construct >= 1 || b.state) continue;
      const pc = this.siteC.get(b.id); this.siteC.set(b.id, b.construct); if (pc !== undefined && b.construct > pc) this.siteW.set(b.id, now);
      if (now - (this.siteW.get(b.id) ?? -1e9) > 1500) continue;
      const k = (this.wreckT.get(-b.id) ?? 0) + dt; if (k < 0.09) { this.wreckT.set(-b.id, k); continue; } this.wreckT.set(-b.id, 0);
      const a = Math.random() * 6.28, r = Math.max(b.w, b.d), q = Math.max(0.15, Math.min(1, (b.construct - 0.05) / 0.95)), y = b.baseY + q * b.floors * floorH(b.type) + 0.1;
      if (Math.random() < 0.3) this.smoke.spawn(b.cx + Math.cos(a) * r, b.baseY + 0.4, b.cz + Math.sin(a) * r, Math.cos(a) * 0.8, 0.5, Math.sin(a) * 0.8, 1.6, 1.2, 3.4, [0.5, 0.44, 0.34, 0.32], [0.5, 0.44, 0.34, 0], 0.97);
      const sx = b.gx + 0.5 + Math.random() * (b.w * 2 - 1), ez = b.gz + 0.5 + Math.random() * (b.d * 2 - 1);
      this.glow.spawn(sx, y + 0.3, ez, 0, 0, 0, 0.14, 3.4, 1.0, [0.8, 0.9, 1, 1], [0.3, 0.5, 1, 0]);
      for (let i = 0; i < 8; i++) { const sa = Math.random() * 6.28, sp = 1.5 + Math.random() * 3.5; this.glow.spawn(sx, y + 0.3, ez, Math.cos(sa) * sp, 3 + Math.random() * 4, Math.sin(sa) * sp, 0.5 + Math.random() * 0.4, 0.62, 0.16, [1, 0.8, 0.35, 1], [1, 0.35, 0.02, 0], 0.97, 14); }
      if (Math.random() < 0.15) FLASH.push(sx, y + 0.5, ez, 5, [0.6, 0.75, 1], 0.6);
    }
    const pr = c.projs, tn = c.paused ? 0 : ((performance.now() - c.projAt) / 1000) * c.speed;
    for (let i = 0; i < pr.length; i += P_STRIDE) {
      // a Scud missile burns at its tail, half a missile behind the projectile point
      const ms = pr[i + 7] === 1, hv = pr[i + 7] === 3, back = ms ? SCUD_TAIL / (Math.hypot(pr[i + 3], pr[i + 4], pr[i + 5]) || 1) : 0, sz = ms ? 2 : hv ? 1.6 : 1;
      const x = pr[i] + pr[i + 3] * (tn - back), y = pr[i + 1] + pr[i + 4] * (tn - back), z = pr[i + 2] + pr[i + 5] * (tn - back), w = pr[i + 6];
      if (w === 4) { this.glow.spawn(x, y, z, 0, 0, 0, 0.07, 0.8, 0.5, [1, 0.8, 0.5, 0.6], [1, 0.4, 0.1, 0]); continue; }
      this.glow.spawn(x, y, z, 0, 0, 0, 0.06, ms ? 2.4 : hv ? 1.9 : w === 3 ? 1.3 : 0.8, 0.5, hv ? [1, 0.55, 0.2, 1] : [1, 0.85, 0.5, 0.9], [1, 0.4, 0.1, 0]);
      if (w !== 0) { const vx = pr[i + 3], vy = pr[i + 4], vz = pr[i + 5], rk = w === 2 || ms, n = Math.min(10, Math.ceil(Math.hypot(vx, vy, vz) * dt / (rk ? 0.45 : 0.3))); for (let k = 0; k < n; k++) { const f = ((k + Math.random()) / n) * dt; this.smoke.spawn(x - vx * f, y - vy * f, z - vz * f, 0, rk ? 0.35 : 0.2, 0, (rk ? 2.2 + Math.random() * 0.8 : 1.2 + Math.random() * 0.3) * (ms ? 1.6 : 1), 0.6 * sz * (rk ? 1 : 0.75), (rk ? 2.4 : 1.4) * sz, rk ? [0.78, 0.77, 0.75, 0.42] : [0.62, 0.62, 0.62, 0.2], rk ? [0.7, 0.7, 0.7, 0] : [0.62, 0.62, 0.62, 0], 0.98); } }
    }
    for (const wr of c.wrecks) {
      if (wr.t > 70) continue;
      if (turretFlying(wr) && FOG.sample(wr.x, wr.z) >= 0.99) {
        const p = turretAt(wr, 1.4, c.terrain);
        this.smoke.spawn(p.x + (Math.random() - 0.5) * 0.6, p.y + (Math.random() - 0.5) * 0.6, p.z + (Math.random() - 0.5) * 0.6, 0, 0.4, 0, 0.7 + Math.random() * 0.6, 0.9, 2, [0.06, 0.055, 0.05, 0.35], [0.25, 0.24, 0.23, 0], 0.98);
        this.glow.spawn(p.x, p.y, p.z, 0, 0, 0, 0.14, 1.1, 0.3, HEAD0, HEAD1);
      }
      const k = (this.wreckT.get(wr.id) ?? 0) + dt, hot = wr.t < 25;
      if (hot && FOG.sample(wr.x, wr.z) >= 0.99) { const f = 1 - wr.t / 25, gy = wr.kind === 'heli' ? this.client.terrain.heightAt(wr.x, wr.z) : wr.y + 0.6; this.flames.add(wr.x, gy, wr.z, 0.7 + 0.6 * f, 1.1 + 1.6 * f, 0.5 + 0.5 * f, wr.id * 0.618); this.flames.plume(wr.x, gy, wr.z, 1.55 + 0.5 * f, 2.4 + 1.2 * f, 0.25 + 0.3 * f, wr.id * 0.31); }
      if (k > (hot ? 0.12 : 0.35)) {
        this.wreckT.set(wr.id, 0); const jx = (Math.random() - 0.5) * 1.2, jz = (Math.random() - 0.5) * 1.2, hy = wr.kind === 'heli' ? this.client.terrain.heightAt(wr.x, wr.z) + 0.6 : wr.y + 1.3;
        if (Math.random() < (hot ? 0.45 : 1)) this.smoke.spawn(wr.x + jx, hy + 0.3, wr.z + jz, (Math.random() - 0.5) * 0.6, 2.2, (Math.random() - 0.5) * 0.6, hot ? 5 : 3.5, 0.8, hot ? 3.6 : 2.6, [0.03, 0.03, 0.03, hot ? 0.65 : 0.45], [0.2, 0.2, 0.2, 0], 0.99);
        if (wr.t < 7 && wr.kind !== 'heli' && Math.random() < 0.12) {
          FLASH.push(wr.x, hy + 1, wr.z, 6, [1, 0.6, 0.25], 0.9);
          this.puffs(this.glow, 8, wr.x, hy + 0.4, wr.z, { sp: 4, up: 7, life: [0.3, 0.7], s0: 0.3, s1: 0.08, c0: [1, 0.85, 0.45, 1], c1: [1, 0.3, 0.05, 0], grav: 16, jit: 0.6 });
          this.glow.spawn(wr.x, hy + 0.8, wr.z, 0, 3, 0, 0.25, 1.4, 2.6, [1, 0.6, 0.2, 0.85], [0.6, 0.1, 0, 0]);
        }
        if (hot) { const f = 1 - wr.t / 25; this.glow.spawn(wr.x + jx * 0.7, hy, wr.z + jz * 0.7, 0, 1.6 + Math.random() * 1.6, 0, 0.35 + Math.random() * 0.3, (0.9 + Math.random() * 0.8) * (0.5 + f), 0.3, [1, 0.62, 0.2, 0.9], [0.8, 0.12, 0, 0], 0.97); }
      } else this.wreckT.set(wr.id, k);
    }
    this.bT += dt;
    if (this.bT > 0.12) {
      this.bT = 0; this.bFires.length = 0;
      for (const b of c.buildings) {
        if (b.state === 2 || b.frac >= 0.6 || FOG.sample(b.cx, b.cz) < 0.99) continue;
        let hot = 0, hv = -1; for (let q = 0; q < b.dmg.length; q++) if (b.alive[q] && b.dmg[q] > hv) { hv = b.dmg[q]; hot = Math.floor(q / b.floors); }
        for (let s = 0, n = b.frac < 0.3 ? 2 : 1; s < n; s++) {
          const h = Math.abs(Math.sin((b.id + s * 7.31) * 12.9898)), i = s ? Math.floor(h * b.w) : hot % b.w, j = s ? Math.floor(((h * 97) % 1) * b.d) : Math.floor(hot / b.w);
          for (let k = b.floors - 1; k >= 0; k--) if (b.alive[(j * b.w + i) * b.floors + k]) { this.bFires.push(b.gx + (i + 0.5) * 2, b.baseY + (k + 1) * floorH(b.type), b.gz + (j + 0.5) * 2, 1 - b.frac / 0.6, h); break; }
        }
      }
      for (const b of c.buildings) {
        if (b.state === 2 || b.frac > 0.85 || performance.now() / 1000 < 0) continue;
        if (Math.random() > (1 - b.frac) * 2.2) continue;
        const i = Math.floor(Math.random() * b.w), j = Math.floor(Math.random() * b.d); let top = -1;
        for (let k = b.floors - 1; k >= 0; k--) if (b.alive[(j * b.w + i) * b.floors + k]) { top = k; break; }
        if (top < 0) continue;
        const x = b.gx + (i + 0.5) * 2, z = b.gz + (j + 0.5) * 2, y = b.baseY + (top + 1) * floorH(b.type);
        this.smoke.spawn(x, y, z, (Math.random() - 0.5), 2.2, (Math.random() - 0.5), 4.5, 0.9, 3.4, [0.05, 0.05, 0.05, 0.5], [0.25, 0.25, 0.25, 0], 0.99);
        if (b.frac < 0.6) this.glow.spawn(x, y + 0.2, z, 0, 1.2, 0, 0.5, 1.6, 0.5, [1, 0.5, 0.1, 0.8], [0.5, 0.08, 0, 0]);
      }
    }
    for (let i = 0; i < this.bFires.length; i += 5) { const f = this.bFires[i + 3]; this.flames.add(this.bFires[i], this.bFires[i + 1] - 0.3, this.bFires[i + 2], 0.8 + 0.5 * f, 1.3 + 1.7 * f, 0.55 + 0.45 * f, this.bFires[i + 4]); this.flames.plume(this.bFires[i], this.bFires[i + 1] - 0.3, this.bFires[i + 2], 2.6 + 1.5 * f, 5 + 4 * f, 0.6 + 0.4 * f, this.bFires[i + 4] * 0.7); }
    for (const p of c.points) if (p.kind === 'rig' && c.explored(p.x, p.z)) this.flames.lightOnlyFire(p.x - 3.6, p.baseY + 9, p.z + 3.6, 30, 1.5, p.id);
    this.trails(dt); this.wounds(dt);
    const L = this.light.value, st = this.stage;
    L.copy(st.hemi.color).multiplyScalar(st.hemi.intensity * 0.42); this.col.copy(st.sun.color).multiplyScalar(st.sun.intensity * 0.22); L.add(this.col);
    const simDt = c.paused ? 0 : dt * c.speed;
    this.smoke.update(dt); this.glow.update(dt); this.updateDebris(dt); this.updateTracers(dt); this.updateBombers(simDt); this.updateRings(dt); this.updateDecos(dt); this.flames.flush(dt, st.target.x, st.target.z); this.bolts.update(dt); this.lasers.update(dt, c);
    const cu = CLOUD.uCloud.value; cu.x -= SHARED.uWind.value.x * dt * 4; cu.y -= SHARED.uWind.value.z * dt * 4; cu.w = c.biome === 'desert' ? 0.56 : 0.47;
    this.particleCount = this.smoke.alive + this.glow.alive;
  }

  private trails(dt: number) {
    const c = this.client, t = c.terrain, dc = this.dustC;
    for (const u of c.units) {
      if (u.garrison || u.kind === 'squad' || u.kind === 'rpg' || u.kind === 'sniper' || u.kind === 'phantom' || u.kind === 'medic' || u.kind === 'worker') continue;
      let s = this.uPrev.get(u.id); if (!s) { s = { x: u.x, z: u.z, t: Math.random() * 0.3, e: 0 }; this.uPrev.set(u.id, s); }
      const sp = Math.hypot(u.x - s.x, u.z - s.z) / Math.max(dt, 1e-3); s.x = u.x; s.z = u.z; s.t += dt; s.e += dt;
      if (sp > 40) continue;
      const ch = Math.cos(u.heading), sh = Math.sin(u.heading);
      if (u.kind === 'heli' || u.kind === 'chinook') { this.rotorWash(u, s); continue; }
      const moving = sp > 1.2;
      if (moving && s.t > 0.08) {
        s.t = 0;
        for (const sd of [1, -1]) {
          const x = u.x - ch * 1.9 - sh * sd * 0.95, z = u.z - sh * 1.9 + ch * sd * 0.95;
          this.smoke.spawn(x, t.heightAt(x, z) + 0.3, z, -ch * 0.8 + (Math.random() - 0.5), 0.5, -sh * 0.8 + (Math.random() - 0.5), 1.4 + Math.random(), 0.7, 2.4 + sp * 0.15, [dc[0], dc[1], dc[2], Math.min(0.32, sp * 0.06)], [dc[0], dc[1], dc[2], 0], 0.96);
        }
      }
      if (s.e > (moving ? 0.12 : 0.45)) {
        s.e = 0; const x = u.x - ch * 1.85, z = u.z - sh * 1.85;
        this.smoke.spawn(x + sh * 0.55, u.y + 1.0, z - ch * 0.55, -ch * 0.6, 1.1, -sh * 0.6, 1.1, 0.25, 1.1, [0.12, 0.12, 0.12, moving ? 0.4 : 0.22], [0.35, 0.35, 0.35, 0], 0.97);
      }
    }
    if (Math.random() < dt) for (const id of this.uPrev.keys()) if (!c.unitById.has(id)) this.uPrev.delete(id);
  }

  private bigBlast(x: number, y: number, z: number, r: number) {
    const dc = this.dustC, H = r * 1.5, seen = FOG.sample(x, z) >= 0.99;
    FLASH.push(x, y + 4, z, r * 4, [1, 0.7, 0.35], 3.5); this.stage.addHeat(x, y + 1.5, z, r * 3, 1.6);
    this.glow.spawn(x, y + 2, z, 0, 0, 0, 0.18, r * 2, r * 3, [1, 0.95, 0.8, 0.75], [1, 0.6, 0.2, 0]);
    this.addRing(x, y, z, r, 0xffd9a0, 0.6, 0.25);
    if (seen) this.flames.ball(x, y + r * 0.3, z, r * 0.75, 2.4);
    if (seen) for (let i = 0; i < 4; i++) { const a = (i + Math.random()) * 1.571; this.later.push({ t: 0.06 + i * 0.07, f: () => this.flames.ball(x + Math.cos(a) * r * 0.5, y + r * 0.2, z + Math.sin(a) * r * 0.5, r * 0.4, 1.5) }); }
    for (let i = 0; i < 110; i++) { const a = (i / 110) * 6.283, sp = r * (3 + Math.random() * 3.4); this.smoke.spawn(x, y + 0.8, z, Math.cos(a) * sp, 0.4, Math.sin(a) * sp, 1.4 + Math.random(), r * 0.2, r * (0.45 + Math.random() * 0.35), [dc[0], dc[1], dc[2], 0.55], [dc[0], dc[1], dc[2], 0], 0.95); }
    for (let i = 0; i < 14; i++) this.later.push({ t: 0.25 + i * 0.09, f: () => this.puffs(this.smoke, 3, x, y + 1.5, z, { sp: 1.5, up: H * 0.75, life: [3, 4.5], s0: r * 0.22, s1: r * 0.5, c0: [0.22, 0.16, 0.11, 0.85], c1: [0.2, 0.18, 0.16, 0], drag: 0.98, jit: r * 0.2 }) });
    this.later.push({ t: 0.35, f: () => {
      for (let i = 0; i < 44; i++) { const a = Math.random() * 6.283, sp = r * 0.65 * Math.sqrt(Math.random()); this.smoke.spawn(x + Math.cos(a) * r * 0.15, y + r * 0.4, z + Math.sin(a) * r * 0.15, Math.cos(a) * sp, H * (1 + Math.random() * 0.25), Math.sin(a) * sp, 4 + Math.random() * 1.5, r * 0.3, r * 0.75, [0.24, 0.15, 0.09, 0.95], [0.2, 0.18, 0.16, 0], 0.98); }
      this.puffs(this.glow, 14, x, y + r * 0.5, z, { sp: r * 0.4, up: H * 0.9, life: [0.7, 1.3], s0: r * 0.3, s1: r * 0.5, c0: [1, 0.4, 0.06, 0.35], c1: [0.4, 0.05, 0, 0], drag: 0.98, jit: r * 0.3 });
    } });
    this.addDebris(x, y, z, 40, this.dustHex, 1.8, 1.6, 0.4); this.addDebris(x, y, z, 18, 0x55524c, 1.5, 1.8, 0.8);
  }

  private splash(x: number, y: number, z: number, r: number) {
    const foam = [...SPRAY, 0.75], gone = [...SPRAY, 0];
    this.puffs(this.smoke, 6 + Math.round(r * 2), x, y, z, { sp: r * 0.35, up: r * 3.2, life: [0.9, 1.5], s0: r * 0.35, s1: r * 0.9, c0: foam, c1: gone, drag: 0.96, grav: 9, jit: r * 0.3 });
    this.puffs(this.smoke, 8 + Math.round(r * 2), x, y, z, { sp: r * 2.6, up: r * 1.6, life: [0.5, 1], s0: r * 0.2, s1: r * 0.4, c0: foam, c1: gone, drag: 0.97, grav: 12, jit: r * 0.4 });
    this.puffs(this.smoke, 6, x, y, z, { sp: r * 1.6, up: 0, life: [1, 1.8], s0: r * 0.5, s1: r * 1.6, c0: [...SPRAY, 0.35], c1: gone, drag: 0.92, flat: true, jit: r * 0.5 });
    for (let k = 0; k < 3; k++) this.later.push({ t: k * 0.28, f: () => this.addRing(x, y, z, r * (0.8 + k * 0.25), 0xdcebf5, 1.3, 0.4 - k * 0.1) });
  }

  // damaged vehicles and aircraft trail smoke, badly damaged ones burn, so their state reads without a health bar
  private wounds(dt: number) {
    for (const u of this.client.units) {
      const f = u.hp / u.maxHp; if (u.garrison || INF.has(u.kind) || f >= SMOKING || FOG.sample(u.x, u.z) < 0.99) continue;
      const burning = f < BURNING, air = u.kind === 'heli' || u.kind === 'chinook', c = burning ? 0.04 : 0.4;
      const x = u.x - Math.cos(u.heading) * 0.9, z = u.z - Math.sin(u.heading) * 0.9, y = u.y + (air ? 1.6 : 1.3);
      if (burning) this.flames.add(x, y - 0.2, z, 0.45, 0.7, 0.75, u.id * 0.618);
      if (Math.random() < dt * (burning ? 8 : 4)) this.smoke.spawn(x + (Math.random() - 0.5) * 0.5, y + 0.3, z + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.4, 1.9, (Math.random() - 0.5) * 0.4, burning ? 2 : 1.5, 0.45, burning ? 1.9 : 1.4, [c, c, c, burning ? 0.55 : 0.35], [c + 0.15, c + 0.15, c + 0.15, 0], 0.985);
    }
  }

  private rotorWash(u: ViewUnit, s: { t: number }) {
    const t = this.client.terrain, big = u.kind === 'chinook', reach = big ? 22 : 16, alt = u.y - t.heightAt(u.x, u.z), cam = this.stage.target;
    if (alt > reach || Math.hypot(u.x - cam.x, u.z - cam.z) > this.stage.zoom * 1.6 + 40) return;
    let k = 1 - Math.max(0, alt) / reach;
    if (big && u.deploy === 1) k = Math.min(1, k * 1.4); else if (big && u.deploy >= 2) k *= 0.55;
    if (s.t < 0.09 / Math.max(0.1, k * (WASH_RATE[this.stage.quality] ?? 1) * (big ? 1.6 : 1))) return;
    s.t = 0;
    const biome = this.client.biome, R = big ? 4.5 : 2.5;
    for (let n = big ? 2 : 1; n > 0; n--) {
      const a = Math.random() * 6.283, ca = Math.cos(a), sa = Math.sin(a), rr = R * (0.6 + Math.random() * 0.8), x = u.x + ca * rr, z = u.z + sa * rr, g = t.heightAt(x, z), sp = (big ? 10 : 7) * (0.4 + 0.6 * k);
      if (g < t.waterLevel) {
        const y = t.waterLevel + 0.2;
        this.smoke.spawn(x, y, z, ca * sp, 1.2 + 2.5 * k, sa * sp, 0.9, 0.5, 2.2, [...SPRAY, 0.5 * k], [...SPRAY, 0], 0.94, 4);
        this.smoke.spawn(x, y, z, ca * sp * 1.4, 0.1, sa * sp * 1.4, 0.7, 0.9, 2.8, [...SPRAY, 0.25 * k], [...SPRAY, 0], 0.92);
        continue;
      }
      const paved = t.pavedAt(x, z) > 0.2 || biome === 'urban', desert = biome === 'desert', col = t.scorchAt(x, z) > 0.5 ? ASH : paved ? GRIT : desert ? SAND : this.dustC.slice(0, 3);
      const al = (desert ? 0.45 : paved ? 0.3 : 0.2) * k;
      this.smoke.spawn(x, g + 0.35, z, ca * sp, 0.25, sa * sp, 1.1 + Math.random() * 0.6, desert ? 1.4 : 1.1, (big ? 4.5 : 3.2) * (desert ? 1.25 : 1), [col[0], col[1], col[2], al], [col[0], col[1], col[2], 0], 0.95);
      if (!desert && !paved && Math.random() < 0.7 * k) this.smoke.spawn(x, g + 0.25, z, ca * sp * 1.3 + (Math.random() - 0.5) * 2, 1.5 + Math.random() * 2.5, sa * sp * 1.3 + (Math.random() - 0.5) * 2, 0.8, 0.22, 0.12, [...LEAF, 0.9], [...LEAF, 0], 0.96, 6);
    }
  }

  private updateDebris(dt: number) {
    const t = this.client.terrain; let dirty = false, lo = -1, hi = 0;
    for (let j = 0; j < this.dUsed;) {
      const i = this.dSlots[j], s = this.dState[i], o = i * 3;
      if (s === 2) {
        const r = (this.dRest[i] += dt); if (r < 20) { j++; continue; }
        if (dt <= 0) { j++; continue; }
        this.dPos[o + 1] -= dt * 0.1;
        const expired = r > 26;
        if (expired) this.dSc.fill(0, o, o + 3);
        this.e.set(this.dRot[o], this.dRot[o + 1], this.dRot[o + 2]); this.q.setFromEuler(this.e);
        this.m.compose(this.v.set(this.dPos[o], this.dPos[o + 1], this.dPos[o + 2]), this.q, this.s.set(this.dSc[o], this.dSc[o + 1], this.dSc[o + 2])); this.debris.setMatrixAt(i, this.m); dirty = true;
        if (lo < 0 || i < lo) lo = i; if (i > hi) hi = i;
        if (expired) {
          this.dState[i] = 0; this.dFree[this.dFreeN++] = i;
          this.dSlots[j] = this.dSlots[--this.dUsed];
        } else j++;
        continue;
      }
      if (dt <= 0 && !this.dSpawn[i]) { j++; continue; }
      this.dVel[o + 1] -= 24 * dt; this.dPos[o] += this.dVel[o] * dt; this.dPos[o + 1] += this.dVel[o + 1] * dt; this.dPos[o + 2] += this.dVel[o + 2] * dt;
      const g = t.heightAt(this.dPos[o], this.dPos[o + 2]) + this.dSc[o + 1] * 0.4;
      if (this.dPos[o + 1] < g) {
        if (this.dVel[o + 1] < -3 && Math.random() < 0.25) this.puffs(this.smoke, 1, this.dPos[o], g, this.dPos[o + 2], DUST);
        this.dPos[o + 1] = g; this.dVel[o + 1] *= -0.4; this.dVel[o] *= 0.6; this.dVel[o + 2] *= 0.6;
        for (let k = 0; k < 3; k++) this.dRv[o + k] *= 0.5;
        if (Math.abs(this.dVel[o + 1]) < 1.2) { this.dRest[i] += dt; if (this.dRest[i] > 0.25) { this.dState[i] = 2; this.dRot[o] = this.dRot[o + 2] = 0; } }
      }
      if (this.dBurn[i] && this.dPos[o + 1] > g + 0.2) {
        const vx = this.dVel[o], vy = this.dVel[o + 1], vz = this.dVel[o + 2], n = Math.min(3, Math.ceil(Math.hypot(vx, vy, vz) * dt / 0.25));
        for (let k = 0; k < n; k++) { const f = ((k + Math.random()) / n) * dt; this.smoke.spawn(this.dPos[o] - vx * f, this.dPos[o + 1] - vy * f, this.dPos[o + 2] - vz * f, 0, 0.4, 0, 1.1, 0.35, 1.2, [0.08, 0.07, 0.07, 0.36], [0.3, 0.3, 0.3, 0], 0.98); }
        if (Math.random() < 0.5) this.glow.spawn(this.dPos[o], this.dPos[o + 1], this.dPos[o + 2], 0, 0, 0, 0.12, 0.6, 0.2, HEAD0, HEAD1);
      }
      for (let k = 0; k < 3; k++) this.dRot[o + k] += this.dRv[o + k] * dt;
      this.e.set(this.dRot[o], this.dRot[o + 1], this.dRot[o + 2]); this.q.setFromEuler(this.e);
      this.m.compose(this.v.set(this.dPos[o], this.dPos[o + 1], this.dPos[o + 2]), this.q, this.s.set(this.dSc[o], this.dSc[o + 1], this.dSc[o + 2]));
      this.debris.setMatrixAt(i, this.m); this.dSpawn[i] = 0; dirty = true; if (lo < 0 || i < lo) lo = i; if (i > hi) hi = i;
      j++;
    }
    if (this.dColorLo >= 0 && this.debris.instanceColor) {
      const a = this.debris.instanceColor; a.clearUpdateRanges(); a.addUpdateRange(this.dColorLo * a.itemSize, (this.dColorHi - this.dColorLo + 1) * a.itemSize); a.needsUpdate = true;
      this.dColorLo = this.dColorHi = -1;
    }
    if (dirty) { const a = this.debris.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(lo * 16, (hi - lo + 1) * 16); a.needsUpdate = true; }
  }

  private strike(cx: number, cz: number, R: number) {
    const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * R * 0.8, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (FOG.sample(x, z) < 0.99) return;
    const gy = this.client.terrain.heightAt(x, z), cam = this.stage.target;
    this.bolts.strike(x, gy, z); this.stage.addHeat(x, gy + 1, z, 6, 0.4); this.addRing(x, gy, z, 2.5, 0xc8d8ff, 0.4, 0.3);
    this.puffs(this.glow, 14, x, gy + 0.5, z, { sp: 6, up: 6, life: [0.25, 0.6], s0: 0.3, s1: 0.06, c0: [0.85, 0.9, 1, 1], c1: [0.4, 0.55, 1, 0], grav: 18, jit: 0.4 });
    this.puffs(this.smoke, 5, x, gy + 0.4, z, { sp: 2, up: 1.5, life: [1.5, 3], s0: 1, s1: 3, c0: [0.2, 0.19, 0.18, 0.5], c1: [0.4, 0.38, 0.36, 0], jit: 0.8 });
    this.stage.shake = Math.max(this.stage.shake, 0.35 / (1 + Math.hypot(x - cam.x, z - cam.z) / 40));
  }
  private heat = new Map<number, { n: number; t: number }>();
  private rifleFlash(ox: number, oy: number, oz: number, x: number, y: number, z: number, ch: number, sh: number) {
    this.glow.spawn(x, y, z, 0, 0, 0, 0.08, 1.5, 0.4, [1, 0.95, 0.7, 1], [1, 0.5, 0.12, 0]);
    this.glow.spawn(x + ch * 0.5, y, z + sh * 0.5, ch * 5, 0, sh * 5, 0.07, 0.9, 0.2, [1, 0.8, 0.4, 0.9], [1, 0.35, 0.05, 0]);
    if (Math.random() < 0.35) FLASH.push(x, y, z, 3.5, [1, 0.8, 0.45], 0.7);
    const now = performance.now() / 1000, key = Math.floor(ox / 1.5) * 4096 + Math.floor(oz / 1.5), e = this.heat.get(key) ?? { n: 0, t: now };
    e.n = Math.min(12, Math.max(0, e.n - (now - e.t) * 1.2) + 1); e.t = now; this.heat.set(key, e);
    if (this.heat.size > 400) for (const [k, v] of this.heat) if (now - v.t > 6) this.heat.delete(k);
    if (e.n > 3 && Math.random() < 0.4 + e.n * 0.04) this.smoke.spawn(x, y + 0.1, z, ch * 0.4 + (Math.random() - 0.5) * 0.4, 0.5 + Math.random() * 0.4, sh * 0.4 + (Math.random() - 0.5) * 0.4, 1.6 + e.n * 0.15, 0.35, 1.1 + e.n * 0.08, [0.62, 0.6, 0.57, 0.38], [0.65, 0.63, 0.6, 0], 0.95);
  }
  // the sim projectile is already flying, so the soft-launch beat (eject puff, motor lights ~3 m out) can't be longer
  private launch(ox: number, oz: number, x: number, y: number, z: number, ch: number, sh: number, soft: boolean) {
    const fire = () => {
      const px = x + ch * (soft ? 3 : 0), pz = z + sh * (soft ? 3 : 0), dc = this.dustC, gy = this.client.terrain.heightAt(ox - ch * 1.5, oz - sh * 1.5);
      this.glow.spawn(px, y, pz, 0, 0, 0, 0.09, 2.2, 0.8, [1, 0.97, 0.85, 1], [1, 0.55, 0.15, 0]);
      FLASH.push(px, y, pz, 5, [1, 0.75, 0.4], 0.9);
      this.glow.spawn(ox - ch * 0.8, y, oz - sh * 0.8, -ch * 6, 0, -sh * 6, 0.1, 1.6, 0.4, [1, 0.8, 0.45, 0.9], [1, 0.35, 0.05, 0]);
      for (let i = 0; i < 14; i++) {
        const a = (Math.random() - 0.5) * 0.9, c = Math.cos(a), s = Math.sin(a), bx = -(ch * c - sh * s), bz = -(sh * c + ch * s), sp = 5 + Math.random() * 7;
        this.smoke.spawn(ox + bx, gy + 0.4, oz + bz, bx * sp, 0.6 + Math.random(), bz * sp, 1 + Math.random(), 0.6, 2.4, [dc[0] * 0.9, dc[1] * 0.9, dc[2] * 0.9, 0.5], [dc[0], dc[1], dc[2], 0], 0.9);
        if (i < 6) this.glow.spawn(ox + bx, y - 0.2, oz + bz, bx * sp * 0.8, 1 + Math.random() * 2, bz * sp * 0.8, 0.3 + Math.random() * 0.3, 0.22, 0.06, [1, 0.8, 0.4, 1], [1, 0.3, 0.05, 0], 0.97, 14);
      }
    };
    if (!soft) { fire(); return; }
    this.puffs(this.smoke, 4, x, y, z, { sp: 1.2, up: 0.4, life: [0.8, 1.4], s0: 0.5, s1: 1.8, c0: [0.8, 0.8, 0.78, 0.5], c1: [0.85, 0.85, 0.83, 0] });
    this.later.push({ t: 0.08, f: fire });
  }
  private later: { t: number; f: () => void }[] = [];
  private bulletImpact(x: number, y: number, z: number, b: number) {
    if (b >= 1) this.glow.spawn(x, y, z, 0, 0, 0, 0.09, 0.9, 0.2, [1, 0.85, 0.5, 0.9], [1, 0.4, 0.1, 0]);
    if (Math.random() < 0.5) { const dc = this.dustC; this.puffs(this.smoke, 1, x, y + 0.1, z, { sp: 1, up: 0.8, life: [0.4, 0.8], s0: 0.3, s1: 1.0, c0: [dc[0], dc[1], dc[2], 0.4], c1: [dc[0], dc[1], dc[2], 0] }); }
  }

  private updateTracers(dt: number) {
    const g = this.tracers.geometry as THREE.InstancedBufferGeometry;
    if (dt === 0 && !this.trDirty) return;
    const A = this.trA, B = this.trB; let n = 0;
    for (let i = this.tr.length - 1; i >= 0; i--) {
      const t = this.tr[i]; t.t += dt; const k = t.t / 0.11; if (k >= 1.15) { this.tr.splice(i, 1); continue; }
      if (n >= TR_CAP) continue;
      const h = Math.min(1, k), tail = Math.max(0, h - Math.min(0.5, 4.2 / Math.max(1, Math.hypot(t.x1 - t.x0, t.y1 - t.y0, t.z1 - t.z0)))), hx = t.x0 + (t.x1 - t.x0) * h, hy = t.y0 + (t.y1 - t.y0) * h, hz = t.z0 + (t.z1 - t.z0) * h;
      A[n * 4] = t.x0 + (t.x1 - t.x0) * tail; A[n * 4 + 1] = t.y0 + (t.y1 - t.y0) * tail; A[n * 4 + 2] = t.z0 + (t.z1 - t.z0) * tail; A[n * 4 + 3] = k / 1.15;
      B[n * 4] = hx; B[n * 4 + 1] = hy; B[n * 4 + 2] = hz; B[n * 4 + 3] = t.b;
      if (k < 0.9 && t.b >= 1) this.glow.spawn(hx, hy, hz, 0, 0, 0, 0.07, 0.6, 0.2, HEAD0, HEAD1);
      n++;
    }
    g.instanceCount = n;
    if (n > 0) for (const a of [g.attributes.aA, g.attributes.aB] as THREE.InstancedBufferAttribute[]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    this.trDirty = false;
  }

  private updateDrones() {
    const now = this.client.time, R = 22, ALT = 42, W = 0.35;
    for (let i = this.drones.length - 1; i >= 0; i--) {
      const d = this.drones[i], t = now - d.t0;
      if (t > d.d) { this.stage.scene.remove(d.mesh); this.drones.splice(i, 1); continue; }
      const a = d.ph + t * W;
      d.mesh.position.set(d.x + Math.cos(a) * R, ALT, d.z + Math.sin(a) * R); d.mesh.rotation.set(0.25, -a - Math.PI / 2, 0, 'YXZ');
    }
  }

  private updateBombers(dt: number) {
    this.updateDrones();
    const simTime = this.client.time;
    for (let i = this.bombers.length - 1; i >= 0; i--) {
      const b = this.bombers[i];
      b.t += dt;
      const expected = simTime - b.t0;
      if (Math.abs(expected - b.t) > 0.25) b.t = expected;
      if (b.t < 0) continue;
      const d = b.t * b.speed; b.mesh.visible = true;
      if (d > b.len + 20) { this.stage.scene.remove(b.mesh); this.bombers.splice(i, 1); continue; }
      const x = b.x0 + b.dx * d, z = b.z0 + b.dz * d;
      b.mesh.position.set(x, 62, z); b.mesh.rotation.set(0, -Math.atan2(b.dz, b.dx), 0); this.stage.invalidateShadows();
      if (dt > 0) this.smoke.spawn(x - b.dx * 6, 62, z - b.dz * 6, 0, 0, 0, 2.4, 0.8, 3.2, [0.8, 0.8, 0.8, 0.22], [0.8, 0.8, 0.8, 0], 0.99);
    }
  }
}
