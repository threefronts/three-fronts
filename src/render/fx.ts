import * as THREE from 'three';
import type { Stage } from './stage';
import type { SimClient } from '../client/client';
import { makePuffTexture } from './textures';
import { bomber } from './models';
import { SHARED } from './materials';
import { FLASH, FOG } from './fog';
import type { GameEvent } from '../sim/world';

const HEAD0 = [1, 0.85, 0.5, 1], HEAD1 = [1, 0.4, 0.1, 0];
const DUST = { sp: 1.4, up: 0.5, life: [0.8, 1.6] as [number, number], s0: 0.6, s1: 1.8, c0: [0.5, 0.44, 0.36, 0.4], c1: [0.5, 0.44, 0.36, 0], flat: true };

class Particles {
  mesh: THREE.Mesh; n: number; i = 0; hi = 0;
  px: Float32Array; py: Float32Array; pz: Float32Array; vx: Float32Array; vy: Float32Array; vz: Float32Array;
  age: Float32Array; life: Float32Array; s0: Float32Array; s1: Float32Array; c0: Float32Array; c1: Float32Array; drag: Float32Array; grav: Float32Array; rot: Float32Array; rv: Float32Array;
  aPos: THREE.InstancedBufferAttribute; aCol: THREE.InstancedBufferAttribute; aRot: THREE.InstancedBufferAttribute; aVel: THREE.InstancedBufferAttribute;
  constructor(cap: number, tex: THREE.Texture, additive: boolean, scene: THREE.Scene, stretch: number, light: { value: THREE.Color }) {
    this.n = cap;
    const mk = () => new Float32Array(cap);
    this.px = mk(); this.py = mk(); this.pz = mk(); this.vx = mk(); this.vy = mk(); this.vz = mk(); this.age = mk(); this.life = mk().fill(0); this.s0 = mk(); this.s1 = mk();
    this.drag = mk(); this.grav = mk(); this.rot = mk(); this.rv = mk(); this.c0 = new Float32Array(cap * 4); this.c1 = new Float32Array(cap * 4);
    const g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aRot = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage);
    this.aVel = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.aPos); g.setAttribute('iCol', this.aCol); g.setAttribute('iRot', this.aRot); g.setAttribute('iVel', this.aVel); g.instanceCount = cap;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uTex: { value: tex }, uStretch: { value: stretch }, uLight: light },
      vertexShader: `attribute vec4 iPos; attribute vec4 iCol; attribute float iRot; attribute vec3 iVel; uniform float uStretch; varying vec2 vUv; varying vec4 vCol; varying float vSh;
        void main(){ vUv = uv; vCol = iCol; vSh = position.y + 0.5;
          vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec2 sv = vec2(dot(iVel, r), dot(iVel, u)); float sl = length(sv) * uStretch; vec2 p = position.xy * iPos.w;
          if (sl > 0.05) { vec2 ax = sv / length(sv); p.x *= 1.0 + sl; p.y /= 1.0 + sl*0.25; p = vec2(ax.x*p.x - ax.y*p.y, ax.y*p.x + ax.x*p.y); }
          else { float c = cos(iRot), s = sin(iRot); p = vec2(p.x*c - p.y*s, p.x*s + p.y*c); }
          vec3 w = iPos.xyz + r*p.x + u*p.y; gl_Position = projectionMatrix*viewMatrix*vec4(w,1.0); }`,
      fragmentShader: `uniform sampler2D uTex; uniform vec3 uLight; varying vec2 vUv; varying vec4 vCol; varying float vSh;
        void main(){ vec4 tx = texture2D(uTex, vUv); ${additive ? 'float a = smoothstep(0.12, 0.45, tx.a) * vCol.a; gl_FragColor = vec4(vCol.rgb * a, a);' : 'float a = smoothstep(0.26, 0.36, tx.a) * vCol.a; gl_FragColor = vec4(vCol.rgb * uLight * mix(0.62, 1.15, step(0.5, vSh)) * mix(0.35, 1.0, smoothstep(0.36, 0.5, tx.a)), a);'} }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 12 : 10; scene.add(this.mesh);
  }
  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, c0: number[], c1: number[], drag = 1, grav = 0) {
    if (FOG.sample(x, z) < 0.99) return;
    const i = this.i; this.i = (this.i + 1) % this.n; if (i + 1 > this.hi) this.hi = i + 1;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz; this.age[i] = 0; this.life[i] = life;
    this.s0[i] = s0; this.s1[i] = s1; this.drag[i] = drag; this.grav[i] = grav; this.rot[i] = Math.random() * 6.28; this.rv[i] = (Math.random() - 0.5) * 1.2;
    this.c0.set(c0, i * 4); this.c1.set(c1, i * 4);
  }
  update(dt: number) {
    const p = this.aPos.array as Float32Array, c = this.aCol.array as Float32Array, r = this.aRot.array as Float32Array, v = this.aVel.array as Float32Array;
    for (let i = 0; i < this.hi; i++) {
      if (this.life[i] <= 0) continue;
      this.age[i] += dt; const t = this.age[i] / this.life[i];
      if (t >= 1) { this.life[i] = 0; p[i * 4 + 3] = 0; continue; }
      const dr = Math.pow(this.drag[i], dt * 60);
      this.vx[i] *= dr; this.vy[i] = this.vy[i] * dr - this.grav[i] * dt; this.vz[i] *= dr;
      this.px[i] += this.vx[i] * dt; this.py[i] += this.vy[i] * dt; this.pz[i] += this.vz[i] * dt; this.rot[i] += this.rv[i] * dt;
      v[i * 3] = this.vx[i]; v[i * 3 + 1] = this.vy[i]; v[i * 3 + 2] = this.vz[i];
      p[i * 4] = this.px[i]; p[i * 4 + 1] = this.py[i]; p[i * 4 + 2] = this.pz[i]; p[i * 4 + 3] = this.s0[i] + (this.s1[i] - this.s0[i]) * Math.sqrt(t);
      const fi = Math.min(1, t * 12), o = i * 4;
      for (let k = 0; k < 3; k++) c[o + k] = this.c0[o + k] + (this.c1[o + k] - this.c0[o + k]) * t;
      c[o + 3] = (this.c0[o + 3] + (this.c1[o + 3] - this.c0[o + 3]) * t) * fi; r[i] = this.rot[i];
    }
    while (this.hi > 0 && this.life[this.hi - 1] <= 0) this.hi--;
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.hi;
    for (const a of [this.aPos, this.aCol, this.aRot, this.aVel]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, this.hi) * a.itemSize); a.needsUpdate = true; }
  }
  get alive() { let n = 0; for (let i = 0; i < this.hi; i++) if (this.life[i] > 0) n++; return n; }
}

export class Fx {
  smoke: Particles; glow: Particles; debris: THREE.InstancedMesh; tracers: THREE.LineSegments;
  private dN = 3500; private dI = 0; private dState = new Uint8Array(this.dN); private dPos = new Float32Array(this.dN * 3); private dVel = new Float32Array(this.dN * 3);
  private dRot = new Float32Array(this.dN * 3); private dRv = new Float32Array(this.dN * 3); private dSc = new Float32Array(this.dN * 3); private dRest = new Float32Array(this.dN);
  private tr: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t: number }[] = [];
  private bombers: { mesh: THREE.Mesh; x0: number; z0: number; dx: number; dz: number; speed: number; t: number; len: number }[] = [];
  private bomberGeo = bomber(); private bomberMat: THREE.MeshStandardMaterial;
  private m = new THREE.Matrix4(); private e = new THREE.Euler(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private s = new THREE.Vector3(); private col = new THREE.Color();
  private wreckT = new Map<number, number>(); private projT = 0; private bT = 0;
  private rings: { m: THREE.Mesh; t: number; life: number; r: number }[] = []; private ringGeo = new THREE.RingGeometry(0.92, 1, 48).rotateX(-Math.PI / 2);
  particleCount = 0;
  private light = { value: new THREE.Color(1, 1, 1) }; private uPrev = new Map<number, { x: number; z: number; t: number; e: number }>(); private dBurn = new Uint8Array(3500); private dustC = [0.5, 0.44, 0.36, 0.4];

  constructor(private stage: Stage, private client: SimClient) {
    const tex = makePuffTexture(); const scene = stage.scene;
    this.smoke = new Particles(6000, tex, false, scene, 0, this.light); this.glow = new Particles(4000, tex, true, scene, 0.06, this.light);
    const dg = new THREE.BoxGeometry(1, 1, 1), dm = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    this.debris = new THREE.InstancedMesh(dg, dm, this.dN); this.debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.debris.castShadow = this.debris.receiveShadow = true; this.debris.frustumCulled = false; this.debris.count = 0;
    this.dustC = client.biome === 'desert' ? [0.62, 0.5, 0.34, 0.4] : client.biome === 'urban' ? [0.46, 0.45, 0.43, 0.4] : [0.46, 0.4, 0.3, 0.4];
    this.debris.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.dN * 3), 3);
    scene.add(this.debris);
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600 * 6), 3).setUsage(THREE.DynamicDrawUsage));
    tg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(600 * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.tracers = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.tracers.frustumCulled = false; this.tracers.renderOrder = 13; scene.add(this.tracers);
    this.bomberMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 });
  }

  private addRing(x: number, y: number, z: number, r: number) {
    if (FOG.sample(x, z) < 0.99) return;
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.set(x, y + 0.25, z); m.renderOrder = 11; this.stage.scene.add(m);
    this.rings.push({ m, t: 0, life: 0.5, r: r * 2.4 });
  }

  private updateRings(dt: number) {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const g = this.rings[i], k = (g.t += dt) / g.life;
      if (k >= 1) { this.stage.scene.remove(g.m); (g.m.material as THREE.Material).dispose(); this.rings.splice(i, 1); continue; }
      g.m.scale.setScalar(g.r * (0.25 + 0.75 * Math.sqrt(k)));
      (g.m.material as THREE.MeshBasicMaterial).opacity = 0.12 * (1 - k) * (1 - SHARED.uNight.value);
    }
  }

  private addDebris(x: number, y: number, z: number, n: number, color: number, spread = 1, up = 1, burn = 0) {
    if (FOG.sample(x, z) < 0.99) return;
    for (let k = 0; k < n; k++) {
      const i = this.dI; this.dI = (this.dI + 1) % this.dN; if (i >= this.debris.count) this.debris.count = i + 1;
      const a = Math.random() * 6.283, sp = (2 + Math.random() * 7) * spread;
      this.dPos.set([x + (Math.random() - 0.5) * 1.4, y + Math.random(), z + (Math.random() - 0.5) * 1.4], i * 3);
      this.dVel.set([Math.cos(a) * sp, (3 + Math.random() * 9) * up, Math.sin(a) * sp], i * 3);
      this.dRot.set([Math.random() * 6, Math.random() * 6, Math.random() * 6], i * 3); this.dRv.set([(Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12], i * 3);
      const sc = 0.12 + Math.random() * Math.random() * 0.6; this.dSc.set([sc * (0.6 + Math.random()), sc * (0.4 + Math.random() * 0.5), sc * (0.6 + Math.random())], i * 3);
      this.dState[i] = 1; this.dRest[i] = 0; this.dBurn[i] = Math.random() < burn ? 1 : 0;
      this.col.setHex(color).multiplyScalar(0.85 + Math.random() * 0.4); this.debris.setColorAt(i, this.col);
    }
    this.debris.instanceColor!.needsUpdate = true;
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
      case 'expl': { { const big = ev.w === 'shell' || ev.w === 'bomb'; FLASH.push(ev.x, ev.y + 1.5, ev.z, Math.max(6, ev.r * (big ? 3.2 : 2.4)), [1, 0.62, 0.28], big ? 2.4 : 1.4); }
        const r = Math.max(1.5, ev.r), big = r >= 5, heavy = ev.w === 'shell' || ev.w === 'bomb', dc = this.dustC;
        this.glow.spawn(ev.x, ev.y + 0.6, ev.z, 0, 0, 0, 0.08, r * 1.6, r * 2.4, [1, 0.9, 0.7, 0.85], [1, 0.6, 0.2, 0]);
        for (let k = 0, n = big ? 12 : 8, a0 = Math.random(); k < n; k++) { const a = (k + a0) / n * 6.283, sp = r * (k % 2 ? 9 : 14); this.glow.spawn(ev.x, ev.y + 0.8, ev.z, Math.cos(a) * sp, r * 2, Math.sin(a) * sp, 0.17, r * 0.55, r * 0.25, [1, 0.95, 0.55, 1], [1, 0.45, 0.05, 0], 0.82); }
        this.glow.spawn(ev.x, ev.y + 0.5, ev.z, 0, 0, 0, 0.2, r * 1.2, r * 2.0, [1, 0.7, 0.3, 0.6], [1, 0.35, 0.05, 0]);
        this.puffs(this.glow, 4 + Math.round(r * 1.6), ev.x, ev.y + 0.6, ev.z, { sp: r * 0.8, up: r * 1.4, life: [0.45, 1.0], s0: r * 0.7, s1: r * 1.7, c0: [1, 0.5, 0.12, 0.7], c1: [0.3, 0.04, 0, 0], drag: 0.93, jit: r * 0.6 });
        this.puffs(this.smoke, 5 + Math.round(r * 2.2), ev.x, ev.y + 1, ev.z, { sp: r * 0.5, up: r * 1.0, life: [big ? 5 : 2.6, big ? 11 : 6], s0: r * 0.8, s1: r * 2.8, c0: [0.05, 0.045, 0.04, 0.7], c1: [0.24, 0.23, 0.22, 0], drag: 0.985, jit: r * 0.6 });
        this.puffs(this.smoke, 5 + Math.round(r * 2.5), ev.x, ev.y + 0.3, ev.z, { sp: r * 2.4, up: 0, life: [1.2, 2.6], s0: r * 0.7, s1: r * 2.8, c0: [dc[0] * 0.85, dc[1] * 0.85, dc[2] * 0.85, 0.6], c1: [dc[0], dc[1], dc[2], 0], drag: 0.92, flat: true, jit: r * 0.5 });
        if (heavy) this.puffs(this.smoke, 4 + Math.round(r), ev.x, ev.y + 0.5, ev.z, { sp: r * 0.5, up: r * 4.5, life: [1.2, 2.4], s0: r * 0.5, s1: r * 1.6, c0: [dc[0] * 0.7, dc[1] * 0.7, dc[2] * 0.7, 0.75], c1: [dc[0], dc[1], dc[2], 0], drag: 0.9, grav: 6, jit: r * 0.3 });
        this.puffs(this.glow, 6 + Math.round(r * 3), ev.x, ev.y + 0.5, ev.z, { sp: r * 4.5, up: r * 4, life: [0.35, 0.9], s0: 0.28, s1: 0.08, c0: [1, 0.85, 0.5, 1], c1: [1, 0.3, 0.05, 0], drag: 0.975, grav: 26 });
        this.addDebris(ev.x, ev.y, ev.z, 3 + Math.round(r * 1.5), 0x6e5a3e, 0.6 + r * 0.12, 1, 0.3);
        if (r >= 2.5) this.addDebris(ev.x, ev.y, ev.z, 1 + Math.round(r * 0.4), 0x55524c, 0.5 + r * 0.1, 1.2, 0.6);
        if (r >= 2.5) this.addRing(ev.x, ev.y, ev.z, r);
        const d = Math.hypot(ev.x - cam.x, ev.z - cam.z);
        this.stage.shake = Math.max(this.stage.shake, (r * 0.13) / (1 + d / 35));
        break;
      }
      case 'debris': this.addDebris(ev.x, ev.y, ev.z, ev.n, ev.color, 0.5, 0.5); this.puffs(this.smoke, 1, ev.x, ev.y, ev.z, { sp: 1.5, up: 1.5, life: [1.5, 3], s0: 1.4, s1: 3.2, c0: [0.42, 0.38, 0.33, 0.45], c1: [0.45, 0.4, 0.35, 0] }); break;
      case 'collapse': {
        const r = ev.r;
        this.puffs(this.smoke, 26, ev.x, ev.y + 1, ev.z, { sp: r * 1.6, up: 2, life: [2.5, 6], s0: r * 0.5, s1: r * 1.9, c0: [0.45, 0.4, 0.34, 0.55], c1: [0.5, 0.46, 0.4, 0], drag: 0.95, jit: r });
        this.puffs(this.smoke, 10, ev.x, ev.y + 2, ev.z, { sp: 2, up: 5, life: [4, 9], s0: r * 0.6, s1: r * 2.0, c0: [0.09, 0.09, 0.09, 0.5], c1: [0.25, 0.24, 0.23, 0], jit: r });
        const d = Math.hypot(ev.x - cam.x, ev.z - cam.z); this.stage.shake = Math.max(this.stage.shake, 0.9 / (1 + d / 40)); break;
      }
      case 'tracer': this.tr.push({ x0: ev.x0, y0: ev.y0, z0: ev.z0, x1: ev.x1, y1: ev.y1, z1: ev.z1, t: 0 }); if (this.tr.length > 590) this.tr.shift(); break;
      case 'muzzle': {
        if (ev.w === 'cannon' || ev.w === 'shell') FLASH.push(ev.x, ev.y, ev.z, ev.w === 'shell' ? 9 : 7, [1, 0.75, 0.4], 1.1);
        const w = ev.w, ch = Math.cos(ev.h), sh = Math.sin(ev.h), L = w === 'shell' ? 4.6 : w === 'cannon' ? 4.2 : w === 'rocket' ? 1.4 : 0.9;
        const x = ev.x + ch * L, z = ev.z + sh * L, y = ev.y;
        if (w === 'rifle') { this.glow.spawn(x, y, z, ch * 2, 0, sh * 2, 0.06, 0.7, 0.15, [1, 0.85, 0.5, 1], [1, 0.4, 0.1, 0]); break; }
        const k = w === 'shell' ? 1.5 : w === 'cannon' ? 1 : 0.6;
        this.glow.spawn(x, y, z, 0, 0, 0, 0.07, 2.8 * k, 1.2 * k, [1, 0.95, 0.75, 1], [1, 0.5, 0.15, 0]);
        for (let i = 1; i <= 3; i++) this.glow.spawn(x + ch * i * 0.5 * k, y, z + sh * i * 0.5 * k, ch * 6 * k, 0, sh * 6 * k, 0.1, (1.6 - i * 0.3) * k, 0.3, [1, 0.7, 0.3, 0.9], [1, 0.3, 0.05, 0]);
        if (w !== 'rocket') for (const sd of [1, -1]) this.smoke.spawn(x, y, z, (ch * 2 - sh * sd * 4) * k, 0.6, (sh * 2 + ch * sd * 4) * k, 1.4 + Math.random(), 0.7 * k, 2.6 * k, [0.55, 0.53, 0.5, 0.45], [0.6, 0.58, 0.55, 0], 0.93);
        this.puffs(this.smoke, w === 'rocket' ? 3 : 2, x, y, z, { sp: 1.5, up: 0.8, life: [1.2, 2.4], s0: 0.8 * k, s1: 2.6 * k, c0: [0.5, 0.49, 0.47, 0.4], c1: [0.55, 0.53, 0.5, 0] });
        if (w !== 'rocket') { const gy = this.client.terrain.heightAt(ev.x + ch * 2, ev.z + sh * 2), dc = this.dustC; this.puffs(this.smoke, Math.round(4 * k), ev.x + ch * 2, gy + 0.3, ev.z + sh * 2, { sp: 4 * k, up: 0, life: [0.8, 1.6], s0: 1, s1: 3 * k, c0: [dc[0], dc[1], dc[2], 0.35], c1: [dc[0], dc[1], dc[2], 0], drag: 0.9, flat: true, jit: 1 }); }
        break;
      }
      case 'death': this.glow.spawn(ev.x, ev.y + 1, ev.z, 0, 1, 0, 0.5, 3, 7, [1, 0.6, 0.2, 0.9], [0.3, 0.05, 0, 0]); this.puffs(this.smoke, 8, ev.x, ev.y + 1, ev.z, { sp: 3, up: 4, life: [2, 5], s0: 1.4, s1: 4, c0: [0.05, 0.05, 0.05, 0.7], c1: [0.2, 0.2, 0.2, 0] }); break;
      case 'bomber': {
        const m = new THREE.Mesh(this.bomberGeo, this.bomberMat); m.castShadow = true; this.stage.scene.add(m);
        const dx = ev.x1 - ev.x0, dz = ev.z1 - ev.z0, len = Math.hypot(dx, dz);
        this.bombers.push({ mesh: m, x0: ev.x0, z0: ev.z0, dx: dx / len, dz: dz / len, speed: ev.speed, t: -ev.delay, len }); m.visible = false; break;
      }
      case 'construct': case 'built': this.puffs(this.smoke, ev.t === 'built' ? 14 : 8, ev.x, this.client.terrain.heightAt(ev.x, ev.z) + 0.5, ev.z, { sp: 3, up: 1, life: [1.2, 2.4], s0: 1.8, s1: 5, c0: [0.5, 0.44, 0.34, 0.45], c1: [0.5, 0.44, 0.34, 0], flat: true }); break;
      case 'tunnel': this.puffs(this.smoke, 10, ev.x, this.client.terrain.heightAt(ev.x, ev.z) + 0.4, ev.z, { sp: 5, up: 1, life: [1, 2.2], s0: 1.4, s1: 4, c0: [0.55, 0.46, 0.32, 0.5], c1: [0.55, 0.46, 0.32, 0], flat: true }); break;
      case 'promote': { const y = this.client.terrain.heightAt(ev.x, ev.z) + 2; this.glow.spawn(ev.x, y, ev.z, 0, 2, 0, 0.6, 2.5, 5, [1, 0.85, 0.3, 0.9], [1, 0.6, 0.1, 0]); break; }
      case 'spawn': this.puffs(this.smoke, 3, ev.x, this.client.terrain.heightAt(ev.x, ev.z) + 0.3, ev.z, { sp: 2, up: 0, life: [0.8, 1.4], s0: 1, s1: 2.5, c0: [0.4, 0.34, 0.26, 0.35], c1: [0.4, 0.34, 0.26, 0], flat: true }); break;
    }
  }

  update(dt: number) {
    const c = this.client;
    FLASH.decay(dt);
    for (const e of c.events) this.handle(e); c.events.length = 0;
    this.projT += dt;
    for (const b of c.buildings) {
      if (b.construct >= 1 || b.state) continue;
      const k = (this.wreckT.get(-b.id) ?? 0) + dt; if (k < 0.3) { this.wreckT.set(-b.id, k); continue; } this.wreckT.set(-b.id, 0);
      const a = Math.random() * 6.28, r = Math.max(b.w, b.d);
      this.smoke.spawn(b.cx + Math.cos(a) * r, b.baseY + 0.4, b.cz + Math.sin(a) * r, Math.cos(a) * 0.8, 0.5, Math.sin(a) * 0.8, 1.6, 1.2, 3.4, [0.5, 0.44, 0.34, 0.32], [0.5, 0.44, 0.34, 0], 0.97);
    }
    const pr = c.projs, tn = (performance.now() - c.projAt) / 1000;
    for (let i = 0; i < pr.length; i += 7) {
      const x = pr[i] + pr[i + 3] * tn, y = pr[i + 1] + pr[i + 4] * tn, z = pr[i + 2] + pr[i + 5] * tn, w = pr[i + 6];
      if (w === 4) { this.glow.spawn(x, y, z, 0, 0, 0, 0.07, 0.8, 0.5, [1, 0.8, 0.5, 0.6], [1, 0.4, 0.1, 0]); continue; }
      this.glow.spawn(x, y, z, 0, 0, 0, 0.06, w === 3 ? 1.3 : 0.8, 0.5, [1, 0.85, 0.5, 0.9], [1, 0.4, 0.1, 0]);
      if (w !== 0) this.smoke.spawn(x, y, z, 0, 0.2, 0, 1.3, 0.5, 1.5, [0.6, 0.6, 0.6, 0.28], [0.6, 0.6, 0.6, 0], 0.98);
    }
    for (const wr of c.wrecks) {
      if (wr.t > 70) continue;
      const k = (this.wreckT.get(wr.id) ?? 0) + dt, hot = wr.t < 25;
      if (k > (hot ? 0.12 : 0.35)) {
        this.wreckT.set(wr.id, 0); const jx = (Math.random() - 0.5) * 1.2, jz = (Math.random() - 0.5) * 1.2, hy = wr.kind === 'heli' ? this.client.terrain.heightAt(wr.x, wr.z) + 0.6 : wr.y + 1.3;
        if (Math.random() < (hot ? 0.45 : 1)) this.smoke.spawn(wr.x + jx, hy + 0.3, wr.z + jz, (Math.random() - 0.5) * 0.6, 2.2, (Math.random() - 0.5) * 0.6, hot ? 5 : 3.5, 0.8, hot ? 3.6 : 2.6, [0.03, 0.03, 0.03, hot ? 0.65 : 0.45], [0.2, 0.2, 0.2, 0], 0.99);
        if (hot) { const f = 1 - wr.t / 25; this.glow.spawn(wr.x + jx * 0.7, hy, wr.z + jz * 0.7, 0, 1.6 + Math.random() * 1.6, 0, 0.35 + Math.random() * 0.3, (0.9 + Math.random() * 0.8) * (0.5 + f), 0.3, [1, 0.62, 0.2, 0.9], [0.8, 0.12, 0, 0], 0.97); }
      } else this.wreckT.set(wr.id, k);
    }
    this.bT += dt;
    if (this.bT > 0.12) {
      this.bT = 0;
      for (const b of c.buildings) {
        if (b.state === 2 || b.frac > 0.85 || performance.now() / 1000 < 0) continue;
        if (Math.random() > (1 - b.frac) * 2.2) continue;
        const i = Math.floor(Math.random() * b.w), j = Math.floor(Math.random() * b.d); let top = -1;
        for (let k = b.floors - 1; k >= 0; k--) if (b.alive[(j * b.w + i) * b.floors + k]) { top = k; break; }
        if (top < 0) continue;
        const x = b.gx + (i + 0.5) * 2, z = b.gz + (j + 0.5) * 2, y = b.baseY + (top + 1) * 2.2;
        this.smoke.spawn(x, y, z, (Math.random() - 0.5), 2.2, (Math.random() - 0.5), 4.5, 0.9, 3.4, [0.05, 0.05, 0.05, 0.5], [0.25, 0.25, 0.25, 0], 0.99);
        if (b.frac < 0.6) this.glow.spawn(x, y + 0.2, z, 0, 1.2, 0, 0.5, 1.6, 0.5, [1, 0.5, 0.1, 0.8], [0.5, 0.08, 0, 0]);
      }
    }
    this.trails(dt);
    const L = this.light.value, st = this.stage;
    L.copy(st.hemi.color).multiplyScalar(st.hemi.intensity * 0.42); this.col.copy(st.sun.color).multiplyScalar(st.sun.intensity * 0.22); L.add(this.col);
    this.smoke.update(dt); this.glow.update(dt); this.updateDebris(dt); this.updateTracers(dt); this.updateBombers(dt); this.updateRings(dt);
    this.particleCount = this.smoke.alive + this.glow.alive;
  }

  private trails(dt: number) {
    const c = this.client, t = c.terrain, dc = this.dustC;
    for (const u of c.units) {
      if (u.garrison || u.kind === 'squad' || u.kind === 'rpg') continue;
      let s = this.uPrev.get(u.id); if (!s) { s = { x: u.x, z: u.z, t: Math.random() * 0.3, e: 0 }; this.uPrev.set(u.id, s); }
      const sp = Math.hypot(u.x - s.x, u.z - s.z) / Math.max(dt, 1e-3); s.x = u.x; s.z = u.z; s.t += dt; s.e += dt;
      if (sp > 40) continue;
      const ch = Math.cos(u.heading), sh = Math.sin(u.heading);
      if (u.kind === 'heli') {
        const g = t.heightAt(u.x, u.z), alt = u.y - g;
        if (alt < 16 && s.t > 0.09) { s.t = 0; const a = Math.random() * 6.283, rr = 2 + Math.random() * 2, k = 1 - alt / 16; this.smoke.spawn(u.x + Math.cos(a) * rr, g + 0.4, u.z + Math.sin(a) * rr, Math.cos(a) * 7 * k, 0.2, Math.sin(a) * 7 * k, 1.2, 1.2, 3.2, [dc[0], dc[1], dc[2], 0.3 * k], [dc[0], dc[1], dc[2], 0], 0.95); }
        continue;
      }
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

  private updateDebris(dt: number) {
    const t = this.client.terrain; let dirty = false;
    for (let i = 0; i < this.debris.count; i++) {
      const s = this.dState[i]; if (s !== 1) continue;
      const o = i * 3;
      this.dVel[o + 1] -= 24 * dt; this.dPos[o] += this.dVel[o] * dt; this.dPos[o + 1] += this.dVel[o + 1] * dt; this.dPos[o + 2] += this.dVel[o + 2] * dt;
      const g = t.heightAt(this.dPos[o], this.dPos[o + 2]) + this.dSc[o + 1] * 0.4;
      if (this.dPos[o + 1] < g) {
        if (this.dVel[o + 1] < -3 && Math.random() < 0.25) this.puffs(this.smoke, 1, this.dPos[o], g, this.dPos[o + 2], DUST);
        this.dPos[o + 1] = g; this.dVel[o + 1] *= -0.4; this.dVel[o] *= 0.6; this.dVel[o + 2] *= 0.6;
        for (let k = 0; k < 3; k++) this.dRv[o + k] *= 0.5;
        if (Math.abs(this.dVel[o + 1]) < 1.2) { this.dRest[i] += dt; if (this.dRest[i] > 0.25) this.dState[i] = 2; }
      }
      if (this.dBurn[i] && this.dPos[o + 1] > g + 0.2 && Math.random() < 0.6) { this.smoke.spawn(this.dPos[o], this.dPos[o + 1], this.dPos[o + 2], 0, 0.4, 0, 1.2, 0.35, 1.3, [0.08, 0.07, 0.07, 0.5], [0.3, 0.3, 0.3, 0], 0.98); if (Math.random() < 0.5) this.glow.spawn(this.dPos[o], this.dPos[o + 1], this.dPos[o + 2], 0, 0, 0, 0.12, 0.6, 0.2, HEAD0, HEAD1); }
      for (let k = 0; k < 3; k++) this.dRot[o + k] += this.dRv[o + k] * dt;
      this.e.set(this.dRot[o], this.dRot[o + 1], this.dRot[o + 2]); this.q.setFromEuler(this.e);
      this.m.compose(this.v.set(this.dPos[o], this.dPos[o + 1], this.dPos[o + 2]), this.q, this.s.set(this.dSc[o], this.dSc[o + 1], this.dSc[o + 2]));
      this.debris.setMatrixAt(i, this.m); dirty = true;
    }
    if (dirty) this.debris.instanceMatrix.needsUpdate = true;
  }

  private updateTracers(dt: number) {
    const geo = this.tracers.geometry, pos = geo.attributes.position as THREE.BufferAttribute, col = geo.attributes.color as THREE.BufferAttribute;
    const a = pos.array as Float32Array, c = col.array as Float32Array; let n = 0;
    for (let i = this.tr.length - 1; i >= 0; i--) {
      const t = this.tr[i]; t.t += dt; const k = t.t / 0.11; if (k >= 1.15) { this.tr.splice(i, 1); continue; }
      const h = Math.min(1, k), tail = Math.max(0, h - 0.3), fade = 1 - Math.max(0, (k - 0.8) / 0.35), hx = t.x0 + (t.x1 - t.x0) * h, hy = t.y0 + (t.y1 - t.y0) * h, hz = t.z0 + (t.z1 - t.z0) * h;
      a[n] = t.x0 + (t.x1 - t.x0) * tail; a[n + 1] = t.y0 + (t.y1 - t.y0) * tail; a[n + 2] = t.z0 + (t.z1 - t.z0) * tail;
      a[n + 3] = hx; a[n + 4] = hy; a[n + 5] = hz;
      c[n] = 0.12 * fade; c[n + 1] = 0.1 * fade; c[n + 2] = 0.06 * fade;
      c[n + 3] = fade; c[n + 4] = 0.85 * fade; c[n + 5] = 0.54 * fade;
      if (k < 0.9) this.glow.spawn(hx, hy, hz, 0, 0, 0, 0.07, 0.6, 0.2, HEAD0, HEAD1);
      n += 6;
    }
    geo.setDrawRange(0, n / 3); pos.needsUpdate = true; col.needsUpdate = true;
  }

  private updateBombers(dt: number) {
    for (let i = this.bombers.length - 1; i >= 0; i--) {
      const b = this.bombers[i]; b.t += dt; if (b.t < 0) continue;
      const d = b.t * b.speed; b.mesh.visible = true;
      if (d > b.len + 20) { this.stage.scene.remove(b.mesh); this.bombers.splice(i, 1); continue; }
      const x = b.x0 + b.dx * d, z = b.z0 + b.dz * d;
      b.mesh.position.set(x, 62, z); b.mesh.rotation.set(0, -Math.atan2(b.dz, b.dx), 0);
      this.smoke.spawn(x - b.dx * 6, 62, z - b.dz * 6, 0, 0, 0, 2.4, 0.8, 3.2, [0.8, 0.8, 0.8, 0.22], [0.8, 0.8, 0.8, 0], 0.99);
    }
  }
}
