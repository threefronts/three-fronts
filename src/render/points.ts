import * as THREE from 'three';
import type { ViewPoint } from '../client/client';
import { box, cyl, finish, type Part } from './models';
import { PROP_TIME, propMaterial, SHARED } from './materials';
import { FOG, FOG_GLSL, withFog } from './fog';
import { FX_LAYER, SOFT, type Stage } from './stage';

const STEEL = 0x8a9098, DARK = 0x2a2d30, CONC = 0x77756e, RUST = 0x7a4e32, LAMP = 0xffd9a0, RED = 0xff3020, GRN = 0x40ff60;
const lathe = (pts: [number, number][], x: number, z: number, seg = 18) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg).translate(x, 0, z);

function rigBase() {
  const p: Part[] = [{ g: box(10, 0.3, 10, 0, 0.15, 0), color: 0x5e5c57 }, { g: box(3.4, 0.5, 3.4, -2.2, 0.55, -2.2), color: CONC }];
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.push({ g: box(0.16, 9.5, 0.16, -2.2 + x * 0.75, 5.05, -2.2 + z * 0.75), color: STEEL });
  for (let y = 1.6; y < 9.5; y += 1.9) for (const s of [-1, 1]) { p.push({ g: box(1.6, 0.1, 0.1, -2.2, y, -2.2 + s * 0.75), color: STEEL }, { g: box(0.1, 0.1, 1.6, -2.2 + s * 0.75, y, -2.2), color: STEEL }); }
  for (let y = 0.8; y < 8.5; y += 1.9) for (const s of [-1, 1]) p.push({ g: box(0.08, 2.4, 0.08, -2.2, y + 0.95, -2.2 + s * 0.75, 0.62 * s), color: STEEL });
  p.push({ g: box(1.9, 0.25, 1.9, -2.2, 9.9, -2.2), color: DARK }, { g: new THREE.SphereGeometry(0.22, 8, 6).translate(-2.2, 10.25, -2.2), color: 0xffffff, mask: 5 });
  p.push({ g: box(1.2, 0.8, 1.2, -2.2, 1.2, -2.2), color: 0x3d4146 });
  for (const z of [-3.2, -0.2]) p.push({ g: cyl(1.25, 3.2, 3.0, 1.9, z, 'y', 16), color: 0xd7d4cc }, { g: cyl(1.27, 0.35, 3.0, 2.6, z, 'y', 16), color: 0xffffff, mask: 1 }, { g: cyl(1.3, 0.12, 3.0, 3.55, z, 'y', 16), color: DARK });
  p.push({ g: cyl(0.14, 6.2, 0, 0.55, -1.7), color: 0x555a60 }, { g: cyl(0.14, 3.2, 3.0, 0.45, -1.7, 'z'), color: 0x555a60 }, { g: cyl(0.12, 5.0, -2.2, 0.5, 0.4, 'z'), color: RUST });
  p.push({ g: cyl(0.16, 7.5, -3.6, 3.9, 3.6, 'y', 8), color: 0x6a6e74 }, { g: cyl(0.3, 0.4, -3.6, 7.7, 3.6, 'y', 8), color: DARK });
  p.push({ g: box(0.35, 2.6, 0.5, 1.3, 1.45, 2.6, 0.18), color: 0x3a3d42 }, { g: box(0.35, 2.6, 0.5, 1.3, 1.45, 3.6, 0.18), color: 0x3a3d42 }, { g: box(1.4, 0.9, 1.0, -0.75, 0.75, 3.1), color: 0x4a5058 }, { g: cyl(0.2, 0.9, 4.05, 0.55, 3.1, 'y', 8), color: 0x3a3d42 });
  p.push({ g: cyl(0.1, 3.2, 3.6, 1.9, -4.4, 'y', 6), color: DARK }, { g: box(0.5, 0.3, 0.3, 3.6, 3.55, -4.4), color: LAMP, mask: 2 });
  return finish(p);
}
const pumpBeam = () => finish([
  { g: box(4.4, 0.35, 0.36, 0.4, 0, 0), color: 0xc8901e }, { g: box(0.7, 1.1, 0.42, 2.75, -0.25, 0), color: 0xc8901e },
  { g: cyl(0.05, 2.2, 2.95, -1.5, 0, 'y', 4), color: DARK }, { g: cyl(0.12, 0.5, 0, 0, 0, 'z', 8), color: DARK },
]);
const pumpCrank = () => finish([{ g: box(0.25, 1.7, 0.2, 0, -0.55, 0.3), color: 0x3a3d42 }, { g: box(1.1, 0.7, 0.3, 0, -1.2, 0.3), color: 0x8a1e14 }, { g: box(0.25, 1.7, 0.2, 0, -0.55, -0.3), color: 0x3a3d42 }, { g: box(1.1, 0.7, 0.3, 0, -1.2, -0.3), color: 0x8a1e14 }]);

function supplyBase() {
  const p: Part[] = [{ g: box(13, 0.22, 11, 0, 0.11, 0), color: 0x67625a }, { g: box(3.2, 2.5, 2.4, 4.4, 1.35, -3.6), color: 0xc9c4b6 }, { g: box(3.4, 0.18, 2.6, 4.4, 2.68, -3.6), color: 0x5a5d60 }];
  p.push({ g: box(2.6, 0.55, 0.06, 4.4, 1.7, -2.37), color: 0x9ab0c0, mask: 4 }, { g: box(0.8, 1.6, 0.06, 3.2, 1.0, -2.37), color: 0x4a3a2a });
  p.push({ g: box(3.42, 0.3, 2.62, 4.4, 2.45, -3.6), color: 0xffffff, mask: 1 });
  for (const x of [-5.6, 1.6]) for (const z of [-4.2, 4.2]) p.push({ g: box(0.22, 5.2, 0.22, x, 2.6, z), color: 0xd0a020 });
  for (const x of [-5.6, 1.6]) p.push({ g: box(0.3, 0.4, 8.8, x, 5.3, 0), color: 0xd0a020 });
  p.push({ g: box(7.6, 0.35, 0.5, -2.0, 5.55, -1.0), color: 0xe0b020 }, { g: box(7.6, 0.35, 0.5, -2.0, 5.55, 1.0), color: 0xe0b020 });
  p.push({ g: cyl(0.1, 6.5, 5.8, 3.25, 4.6, 'y', 6), color: DARK }, { g: box(0.9, 0.12, 0.06, 6.25, 6.2, 4.6), color: 0xffffff, mask: 1 }, { g: box(0.7, 0.45, 0.45, 5.8, 6.6, 4.6), color: LAMP, mask: 2 }, { g: new THREE.SphereGeometry(0.2, 8, 6).translate(5.8, 6.95, 4.6), color: 0xffffff, mask: 5 });
  for (let i = 0; i < 9; i++) p.push({ g: box(0.08, 1.4, 0.08, -6.3 + i * 1.6, 0.8, 5.3), color: 0x8a8f95 });
  p.push({ g: box(12.8, 0.05, 0.05, 0, 1.45, 5.3), color: 0x8a8f95 }, { g: box(12.8, 0.05, 0.05, 0, 0.9, 5.3), color: 0x8a8f95 });
  return finish(p);
}
const trolley = () => finish([{ g: box(1.4, 0.6, 2.6, 0, 0, 0), color: 0x3a3d42 }, { g: cyl(0.03, 2.4, 0, -1.4, 0, 'y', 4), color: DARK }, { g: box(1.6, 0.2, 1.0, 0, -2.6, 0), color: 0x3a3d42 }]);
const crate = () => finish([{ g: box(1.15, 1.0, 1.15, 0, 0.5, 0), color: 0x8a6a3e }, { g: box(1.2, 0.12, 1.2, 0, 0.94, 0), color: 0x6b5030 }, { g: box(1.2, 0.12, 1.2, 0, 0.06, 0), color: 0x6b5030 }, { g: box(0.1, 1.0, 1.2, 0, 0.5, 0), color: 0x6b5030 }]);
const container = () => {
  const p: Part[] = [{ g: box(4.6, 2.2, 2.1, 0, 1.1, 0), color: 0xffffff, mask: 1 }];
  for (let i = -2; i <= 2; i++) p.push({ g: box(0.06, 2.0, 2.16, i * 0.9, 1.1, 0), color: 0x000000, mask: 0.4 });
  p.push({ g: box(0.06, 2.1, 2.0, 2.31, 1.1, 0), color: 0x2a2a2a, mask: 0.5 });
  return finish(p);
};
const drums = () => {
  const p: Part[] = [{ g: box(1.6, 0.12, 1.6, 0, 0.06, 0), color: 0x6b5030 }];
  for (const [x, z] of [[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]]) p.push({ g: cyl(0.34, 1.0, x, 0.62, z, 'y', 10), color: 0xffffff, mask: 1 }, { g: cyl(0.35, 0.06, x, 0.85, z, 'y', 10), color: 0x222222, mask: 0.5 });
  return finish(p);
};

function plantBase() {
  const p: Part[] = [{ g: box(14, 0.25, 12, 0, 0.12, 0), color: 0x5f5d58 }, { g: box(9, 4.2, 5, -1, 2.35, -3), color: 0x9aa0a4 }, { g: box(9.2, 0.3, 5.2, -1, 4.6, -3), color: 0x4a4e52 }];
  p.push({ g: box(9.02, 0.4, 5.02, -1, 3.9, -3), color: 0xffffff, mask: 1 });
  for (const y of [1.6, 2.9]) p.push({ g: box(8.2, 0.55, 5.06, -1, y, -3), color: 0x8aa0b0, mask: 4 });
  p.push({ g: box(1.6, 2.2, 0.08, -3.5, 1.35, -0.46), color: 0x3a3d40 }, { g: new THREE.SphereGeometry(0.12, 6, 4).translate(-2.5, 2.7, -0.42), color: GRN, mask: 3 });
  for (const [x, z] of [[-3.2, 3.6], [2.6, 3.6]]) {
    p.push({ g: lathe([[2.7, 0], [2.3, 2.5], [1.75, 5.6], [1.85, 7.4], [2.05, 8.6], [1.95, 8.6], [1.75, 7.4], [1.65, 5.6], [2.2, 2.5], [2.6, 0.3]], x, z), color: 0xc4c2bc });
    p.push({ g: cyl(2.08, 0.35, x, 8.2, z, 'y', 18), color: 0xffffff, mask: 1 });
  }
  p.push({ g: cyl(0.55, 13, 5.2, 6.5, -3.6, 'y', 10, 0.75), color: 0xb4b0a8 });
  for (const y of [9.5, 11.5]) p.push({ g: cyl(0.6, 0.6, 5.2, y, -3.6, 'y', 10), color: 0xc0301c });
  p.push({ g: new THREE.SphereGeometry(0.16, 6, 4).translate(5.2, 13.15, -3.6), color: RED, mask: 3 });
  for (const x of [5.0, 6.2]) p.push({ g: box(0.9, 1.3, 0.8, x, 0.9, 1.4), color: 0x5a6068 }, { g: cyl(0.06, 0.9, x, 1.9, 1.4, 'y', 4), color: 0xbbbbbb });
  for (const x of [-3.8, 1.2]) p.push({ g: cyl(0.75, 0.5, x, 5.0, -3.6, 'y', 12), color: 0x5d6268 });
  p.push({ g: cyl(0.1, 5.8, 6.3, 2.9, 4.8, 'y', 6), color: DARK }, { g: box(0.6, 0.4, 0.4, 6.3, 5.9, 4.8), color: LAMP, mask: 2 }, { g: new THREE.SphereGeometry(0.2, 8, 6).translate(6.3, 6.3, 4.8), color: 0xffffff, mask: 5 });
  return finish(p);
}
const fan = () => {
  const p: Part[] = [{ g: cyl(0.12, 0.12, 0, 0.06, 0, 'y', 6), color: DARK }];
  for (let i = 0; i < 5; i++) p.push({ g: box(0.62, 0.03, 0.16, 0.36, 0.06, 0).rotateX(0.35).rotateY((i / 5) * Math.PI * 2), color: 0x9aa0a6 });
  return finish(p);
};

const PUFF_VS = /* glsl */ `
uniform float uTime; uniform vec3 uWind; attribute vec4 aEm; attribute vec2 aPh;
varying vec2 vUv; varying float vA; varying float vT; varying vec2 vXZ;
void main(){
  float ty = aEm.w, P = ty < 0.5 ? 10.0 : ty < 1.5 ? 6.5 : ty < 2.5 ? 2.8 : 1.1;
  float t = fract(uTime / P + aPh.x), rise = ty < 0.5 ? 10.0 : ty < 1.5 ? 6.0 : ty < 2.5 ? 1.4 : 1.6;
  vec3 p = aEm.xyz + vec3(0.0, t*rise, 0.0) + uWind * (t*t) * (ty < 0.5 ? 7.0 : ty < 2.5 ? 4.0 : 0.6);
  p.xz += vec2(sin(aPh.y*40.0 + t*2.0), cos(aPh.y*31.0 + t*1.7)) * (0.15 + t*0.7) * (ty > 2.5 ? 0.12 : 1.0);
  float sz = ty < 0.5 ? mix(2.2, 7.0, t) : ty < 1.5 ? mix(0.45, 2.4, t) : ty < 2.5 ? mix(0.7, 2.4, t) : mix(1.0, 0.35, t);
  vA = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.5, 1.0, t)); vT = ty; vUv = position.xy + 0.5; vXZ = aEm.xz;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float r = aPh.y*6.2832 + t*0.5; vec2 q = mat2(cos(r), -sin(r), sin(r), cos(r)) * position.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(p + (right*q.x + up*q.y) * sz, 1.0);
}`;
const PUFF_FS = /* glsl */ `
uniform sampler2D uNoise, tDepth; uniform float uNight, uDepthR; uniform vec3 uSunCol; uniform vec2 uSoftRes; varying vec2 vUv; varying float vA; varying float vT; varying vec2 vXZ;
${FOG_GLSL}
void main(){
  float fv = smoothstep(0.9, 1.0, fogVis(vXZ));
  vec2 d = vUv - 0.5; float r = length(d)*2.0, n = texture2D(uNoise, vUv*0.45 + vec2(vA*0.21, vT*0.17)).r;
  float a = (1.0 - smoothstep(0.25, 1.0, r + (n - 0.5)*0.7)) * vA; vec3 c;
  if (vT < 0.5) { c = mix(vec3(0.95,0.95,0.97), vec3(0.66,0.68,0.72), clamp(d.y + 0.5, 0.0, 1.0)); a *= 0.5; }
  else if (vT < 1.5) { c = vec3(0.3,0.29,0.28); a *= 0.42; }
  else if (vT < 2.5) { c = vec3(0.56,0.48,0.37); a *= 0.32; }
  else { c = mix(vec3(5.0,2.2,0.6), vec3(3.0,0.7,0.12), r); a *= 0.95; }
  if (vT < 2.5) c *= clamp(dot(uSunCol, vec3(0.333)) + 0.1, 0.07, 1.2);
  gl_FragColor = vec4(c, a * fv * clamp((texture2D(tDepth, gl_FragCoord.xy / uSoftRes).r - gl_FragCoord.z) * uDepthR / 1.2, 0.0, 1.0));
}`;

export class Puffs {
  mesh: THREE.Mesh; private geo: THREE.InstancedBufferGeometry; private cap = 4000; private em: THREE.InstancedBufferAttribute; private ph: THREE.InstancedBufferAttribute;
  mat: THREE.ShaderMaterial; private last: number[] = [];
  constructor(scene: THREE.Scene) {
    this.geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1) as unknown as THREE.InstancedBufferGeometry);
    this.em = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4).setUsage(THREE.DynamicDrawUsage); this.ph = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 2), 2).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('aEm', this.em); this.geo.setAttribute('aPh', this.ph); this.geo.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, vertexShader: PUFF_VS, fragmentShader: PUFF_FS,
      uniforms: { uTime: PROP_TIME, uWind: SHARED.uWind, uNoise: { value: SHARED.noise }, uNight: SHARED.uNight, uSunCol: SHARED.uSunCol, uFogTex: FOG.uFogTex, uFogOn: FOG.uFogOn, uFogInv: FOG.uFogInv, ...SOFT },
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.layers.set(FX_LAYER); scene.add(this.mesh);
  }
  set(list: number[]) {
    if (list.length === this.last.length && list.every((v, i) => v === this.last[i])) return;
    this.last = list.slice();
    const e = this.em.array as Float32Array, ph = this.ph.array as Float32Array; let n = 0;
    for (let i = 0; i < list.length; i += 5) {
      const c = list[i + 4];
      for (let k = 0; k < c && n < this.cap; k++, n++) { e.set([list[i], list[i + 1], list[i + 2], list[i + 3]], n * 4); ph[n * 2] = k / c + ((i * 0.618) % 1) * 0.13; ph[n * 2 + 1] = ((i * 7.31 + k * 3.7) % 1); }
    }
    this.geo.instanceCount = n;
    if (n > 0) for (const a of [this.em, this.ph]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
}

type Mk = { mesh: THREE.InstancedMesh; team: THREE.InstancedBufferAttribute; n: number; matrixLo: number; matrixHi: number; teamLo: number; teamHi: number };
const STATIC_POINTS = ['rig', 'supply', 'plant', 'crate', 'container', 'drums'];
const MOVING_POINTS = ['beam', 'crank', 'fan', 'trolley'];
export class PointView {
  private M: Record<string, Mk> = {}; private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private s = new THREE.Vector3(1, 1, 1);
  private emit: number[] = []; private sig = ''; private structureSig = ''; private own = new Map<number, { k: string; at: number }>();
  constructor(private stage: Stage) {
    const scene = stage.scene;
    const mat = withFog(propMaterial());
    const mk = (name: string, g: THREE.BufferGeometry, cap: number) => {
      const team = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aTeam', team);
      const mesh = new THREE.InstancedMesh(g, mat, cap); mesh.count = 0; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
      this.M[name] = { mesh, team, n: 0, matrixLo: -1, matrixHi: -1, teamLo: -1, teamHi: -1 };
    };
    mk('rig', rigBase(), 16); mk('beam', pumpBeam(), 16); mk('crank', pumpCrank(), 16); mk('supply', supplyBase(), 24); mk('trolley', trolley(), 24);
    mk('crate', crate(), 24 * 14); mk('container', container(), 24 * 5); mk('drums', drums(), 24 * 6); mk('plant', plantBase(), 16); mk('fan', fan(), 32);
  }
  private put(k: string, x: number, y: number, z: number, yaw: number, pitch: number, r: number, g: number, b: number, a = 1) {
    const M = this.M[k]; if (M.n >= M.mesh.instanceMatrix.count) return;
    this.e.set(0, yaw, pitch, 'YXZ'); this.q.setFromEuler(this.e); this.m4.compose(this.v.set(x, y, z), this.q, this.s);
    const matrix = M.mesh.instanceMatrix.array as Float32Array, mo = M.n * 16;
    let changed = false;
    for (let i = 0; i < 16; i++) if (matrix[mo + i] !== this.m4.elements[i]) { changed = true; break; }
    if (changed) { M.mesh.setMatrixAt(M.n, this.m4); if (M.matrixLo < 0 || M.n < M.matrixLo) M.matrixLo = M.n; if (M.n > M.matrixHi) M.matrixHi = M.n; }
    this.setTeamAt(k, M.n, r, g, b, a); M.n++;
  }
  private setTeamAt(k: string, i: number, r: number, g: number, b: number, a = 1) {
    const M = this.M[k], t = M.team.array as Float32Array, o = i * 4;
    if (t[o] === r && t[o + 1] === g && t[o + 2] === b && t[o + 3] === a) return;
    t[o] = r; t[o + 1] = g; t[o + 2] = b; t[o + 3] = a;
    if (M.teamLo < 0 || i < M.teamLo) M.teamLo = i; if (i > M.teamHi) M.teamHi = i;
  }
  private flush(k: string) {
    const M = this.M[k];
    M.mesh.count = M.n;
    if (M.matrixLo >= 0) {
      const a = M.mesh.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(M.matrixLo * 16, (M.matrixHi - M.matrixLo + 1) * 16); a.needsUpdate = true;
      this.stage.invalidateShadows();
    }
    if (M.teamLo >= 0) {
      const a = M.team; a.clearUpdateRanges(); a.addUpdateRange(M.teamLo * a.itemSize, (M.teamHi - M.teamLo + 1) * a.itemSize); a.needsUpdate = true;
    }
    M.matrixLo = M.matrixHi = M.teamLo = M.teamHi = -1;
  }
  emitters() { return this.emit; }
  // color: owner's colour; capColor: colour of the team currently capturing (shown blinking while the capture is in progress).
  update(now: number, points: ViewPoint[], color: (p: ViewPoint) => [number, number, number], capColor: (p: ViewPoint) => [number, number, number]): boolean {
    const t = now / 1000; let structureSig = '', emitSig = '';
    for (const p of points) {
      const frac = p.maxStock > 0 ? Math.max(0, Math.min(1, p.stock / p.maxStock)) : 1;
      const nc = Math.round(frac * 14), nk = Math.round(frac * 4), nd = Math.round(frac * 6);
      structureSig += `${p.id},${p.kind},${p.x},${p.baseY},${p.z},${nc},${nk},${nd};`;
      if (p.kind !== 'supply') emitSig += `${p.id},${p.kind},${p.x},${p.baseY},${p.z};`;
    }
    const structureDirty = structureSig !== this.structureSig;
    if (structureDirty) {
      this.structureSig = structureSig;
      for (const k of STATIC_POINTS) this.M[k].n = 0;
    }
    for (const k of MOVING_POINTS) this.M[k].n = 0;
    const staticIndex: Record<string, number> = {};
    for (const p of points) {
      let [r, g, b] = color(p); const x = p.x, y = p.baseY, z = p.z, h = (p.id * 0.37) % 1;
      if (p.kind !== 'supply') {
        const k = `${p.owner}:${p.ownerPlayer}`, o = this.own.get(p.id);
        if (!o) this.own.set(p.id, { k, at: -1e9 }); else if (o.k !== k) { o.k = k; o.at = now; }
        const age = (now - (o?.at ?? -1e9)) / 1000;
        if (age < 3) { const f = 1 - age / 3, k2 = 1 + 2.6 * f * (0.5 + 0.5 * Math.sin(age * 18)); r *= k2; g *= k2; b *= k2; }
        else if (p.prog > 0.02 && p.capTeam >= 0) {
          const [cr, cg, cb] = capColor(p), w = 0.5 + 0.5 * Math.sin(t * (6 + 14 * p.prog)), k2 = 1 + 1.2 * w;
          r = (r + (cr - r) * w) * k2; g = (g + (cg - g) * w) * k2; b = (b + (cb - b) * w) * k2;
        }
      }
      if (p.kind === 'rig') {
        if (structureDirty) this.put('rig', x, y, z, 0, 0, r, g, b);
        else { const i = staticIndex.rig ?? 0; this.setTeamAt('rig', i, r, g, b); staticIndex.rig = i + 1; }
        const ph = t * Math.PI + h * 6.28;
        this.put('beam', x + 1.3, y + 2.75, z + 3.1, 0, Math.sin(ph) * 0.32, 0, 0, 0);
        this.put('crank', x - 0.45 + 1.3 - 1.6, y + 1.55, z + 3.1, 0, ph + Math.PI / 2, 0, 0, 0);
      } else if (p.kind === 'plant') {
        if (structureDirty) this.put('plant', x, y, z, 0, 0, r, g, b);
        else { const i = staticIndex.plant ?? 0; this.setTeamAt('plant', i, r, g, b); staticIndex.plant = i + 1; }
        this.put('fan', x - 3.8, y + 5.25, z - 3.6, t * 0.8 + h, 0, 0, 0, 0); this.put('fan', x + 1.2, y + 5.25, z - 3.6, -t * 0.7 + h * 3, 0, 0, 0, 0);
      } else {
        if (structureDirty) this.put('supply', x, y, z, 0, 0, r, g, b);
        else { const i = staticIndex.supply ?? 0; this.setTeamAt('supply', i, r, g, b); staticIndex.supply = i + 1; }
        const frac = p.maxStock > 0 ? Math.max(0, Math.min(1, p.stock / p.maxStock)) : 1;
        this.put('trolley', x - 2.0 + Math.sin(t * 0.35 + h * 6) * 3.0, y + 5.25, z, 0, 0, 0, 0, 0);
        if (structureDirty) {
          const nc = Math.round(frac * 14), nk = Math.round(frac * 4), nd = Math.round(frac * 6);
          for (let i = 0; i < nc; i++) { const s = i % 7, lv = (i / 7) | 0; this.put('crate', x - 4.6 + (s % 4) * 1.3, y + 0.22 + lv * 1.0, z - 4.1 + ((s / 4) | 0) * 1.3 + (lv ? 0.2 : 0), ((i * 1.7) % 1) * 0.3 - 0.15, 0, 1, 1, 1); }
          const KC = [[0.62, 0.16, 0.1], [0.12, 0.3, 0.52], [0.2, 0.42, 0.24], [0.8, 0.5, 0.12]];
          for (let i = 0; i < nk; i++) { const c = KC[(i + p.id) % 4]; this.put('container', x - 2.0, y + 0.22 + ((i / 2) | 0) * 2.2, z - 1.15 + (i % 2) * 2.3, 0, 0, c[0], c[1], c[2]); }
          const DC = [[0.25, 0.32, 0.2], [0.55, 0.12, 0.08], [0.15, 0.25, 0.45]];
          for (let i = 0; i < nd; i++) { const c = DC[(i + p.id) % 3]; this.put('drums', x - 4.2 + (i % 3) * 1.75, y + 0.22, z + 2.4 + ((i / 3) | 0) * 1.7, i * 0.4, 0, c[0], c[1], c[2]); }
        }
      }
    }
    for (const k in this.M) this.flush(k);
    if (emitSig === this.sig) return false;
    this.sig = emitSig; this.emit = [];
    for (const p of points) {
      const y = p.baseY;
      if (p.kind === 'plant') this.emit.push(p.x - 3.2, y + 8.4, p.z + 3.6, 0, 9, p.x + 2.6, y + 8.4, p.z + 3.6, 0, 9, p.x + 5.2, y + 13.2, p.z - 3.6, 1, 6);
      else if (p.kind === 'rig') this.emit.push(p.x - 3.6, y + 8.0, p.z + 3.6, 3, 8, p.x - 3.6, y + 8.6, p.z + 3.6, 1, 5);
    }
    return true;
  }
}
