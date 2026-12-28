import * as THREE from 'three';
import { FX_LAYER, occluded, SOFT } from './stage';
import { SHARED } from './materials';
import { FLASH } from './fog';

const quad = (attrs: Record<string, THREE.InstancedBufferAttribute>) => {
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
  g.index = q.index; g.setAttribute('position', q.attributes.position);
  for (const k in attrs) g.setAttribute(k, attrs[k].setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0; return g;
};
const upload = (g: THREE.InstancedBufferGeometry, n: number) => {
  g.instanceCount = n;
  if (n) for (const a of Object.values(g.attributes)) if (a instanceof THREE.InstancedBufferAttribute) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
};

const FIRE_CAP = 160;
// value noise reads its random lattice from a tiling volume: the hardware blends the eight corners that were hashed one by one in every march step
const LATTICE = 32, lattice = new THREE.Data3DTexture(Uint8Array.from({ length: LATTICE ** 3 }, () => Math.random() * 256), LATTICE, LATTICE, LATTICE);
lattice.format = THREE.RedFormat; lattice.minFilter = lattice.magFilter = THREE.LinearFilter; lattice.wrapS = lattice.wrapT = lattice.wrapR = THREE.RepeatWrapping; lattice.unpackAlignment = 1; lattice.needsUpdate = true;
const NOISE3 = `uniform highp sampler3D uLattice;
float vn(vec3 x){ vec3 i = floor(x), f = fract(x); return texture(uLattice, (i + f*f*(3.0-2.0*f) + 0.5)/${LATTICE}.0).r; }
float fbm(vec3 p){ return 0.5*vn(p) + 0.25*vn(p*2.03 + 3.1) + 0.125*vn(p*4.01 + 7.7); }`;

// Raymarched volumes, by mode in iB.w: flame cone (-1), sun-lit smoke plume (-2), or a fireball cooling into smoke (age 0..1).
// The quad sits in front of the volume so the depth test never clips its near half; the scene depth texture ends the march.
export class Flames {
  private a = new Float32Array(FIRE_CAP * 4); private b = new Float32Array(FIRE_CAP * 4); private n = 0;
  private glows: number[] = []; private c = new Float32Array(FIRE_CAP * 2); private blasts: { x: number; z: number; r: number; t: number }[] = [];
  private balls: { x: number; y: number; z: number; r: number; t: number; life: number; seed: number }[] = [];
  private mat: THREE.ShaderMaterial; mesh: THREE.Mesh;
  constructor(scene: THREE.Scene, light: { value: THREE.Color }) {
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uTime: { value: 0 }, uLight: light, uNight: SHARED.uNight, uSun: { value: SHARED.sunDir }, uSunCol: SHARED.uSunCol, uWind: SHARED.uWind, uLattice: { value: lattice }, ...SOFT },
      vertexShader: `attribute vec4 iA, iB; attribute vec2 iC; varying vec3 vW; varying vec4 vA, vB; varying vec2 vC;
        void main(){ vA = iA; vB = iB; vC = iC;
          vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), cz = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
          float R = length(vec3(iA.w, iB.x, iA.w)); vW = iA.xyz + cz*R + (r*position.x + u*position.y)*2.0*R;
          gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.0); }`,
      fragmentShader: `uniform float uTime, uNight, uDepthR; uniform vec3 uLight, uSun, uSunCol, uWind; uniform sampler2D tDepth; uniform vec2 uSoftRes; varying vec3 vW; varying vec4 vA, vB; varying vec2 vC;
        ${NOISE3}
        float billow(vec3 p){ return 0.68*abs(vn(p)*2.0 - 1.0) + 0.32*abs(vn(p*2.3 + 5.2)*2.0 - 1.0); }
        float plume(vec3 p, float sd){ float y = p.y*0.5 + 0.5;
          p.xz = p.xz*(1.0 + length(vC)) - vC*y;
          vec2 sw = vec2(sin(y*5.0 - uTime*1.4), cos(y*4.2 - uTime*1.1))*0.1*y - uWind.xz*0.35*y*y;
          vec3 q = vec3(p.x*1.6, p.y*2.8 - uTime*1.3, p.z*1.6) + sd; sw += (vec2(vn(q), vn(q + 7.3)) - 0.5)*0.75*smoothstep(0.1, 0.6, y);
          float rad = mix(0.46, 1.0, pow(max(y, 0.0), 0.7)) * (0.55 + 0.75*vn(q*0.8 + 3.7)), shape = (1.0 - smoothstep(rad*0.4, rad, length(p.xz - sw))) * smoothstep(0.0, 0.08, y) * (1.0 - smoothstep(0.72, 1.0, y));
          if (shape < 0.001) return 0.0;
          return smoothstep(0.0, 0.14, shape*0.85 + billow(vec3(p.x - sw.x, p.y*0.75 - uTime*0.55, p.z - sw.y)*2.6 + sd)*1.05 - 0.62) * smoothstep(0.0, 0.1, shape); }
        float hg(float c, float g){ float g2 = g*g; return (1.0 - g2) / (12.566*pow(max(0.001, 1.0 + g2 - 2.0*g*c), 1.5)); }
        vec3 ramp(float h){
          vec3 c = mix(vec3(0.3, 0.03, 0.0), vec3(0.75, 0.1, 0.0), smoothstep(0.1, 0.14, h));
          c = mix(c, vec3(1.0, 0.3, 0.01), smoothstep(0.28, 0.32, h)); c = mix(c, vec3(1.1, 0.66, 0.04), smoothstep(0.56, 0.6, h));
          return mix(c, vec3(1.3, 1.1, 0.5), smoothstep(0.86, 0.9, h)) * (1.0 - 0.3*uNight); }
        void main(){
          vec3 rd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), S = vec3(vA.w, vB.x, vA.w), ro = (vW - vA.xyz)/S, d = rd/S;
          vec3 t0 = (-1.0 - ro)/d, t1 = (1.0 - ro)/d, lo = min(t0,t1), hi = max(t0,t1);
          float ta = max(max(lo.x,lo.y),lo.z), tb = min(min(hi.x,hi.y),hi.z);
          float tz = (texture2D(tDepth, gl_FragCoord.xy/uSoftRes).r - gl_FragCoord.z)*uDepthR, soft = smoothstep(0.0, 0.7, tz - ta);
          tb = min(tb, tz);
          if (tb <= ta) discard;
          float mode = vB.w, sd = vB.z*13.0, ph = hg(dot(rd, uSun), 0.5);
          vec3 sL = normalize(uSun/S);
          float dt = (tb - ta)/16.0, T = 1.0, ex = 0.0, ew = 0.0, eh = 0.0, k = 3.6/max(min(S.x, S.y), 0.4);
          float j = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))*0.3 + 0.35;
          vec3 col = vec3(0.0), smk = vec3(0.1,0.095,0.09)*uLight;
          if (mode < -1.5) j = 0.5 + (j - 0.5)*0.12;
          for (int i = 0; i < 16; i++) {
            vec3 p = ro + d*(ta + (float(i) + j)*dt); float den, heat = 0.0; vec3 sc = smk;
            if (mode < -1.5) {
              float pd = plume(p, sd); den = pd*vB.y;
              if (den < 0.01) continue;
              float sh = exp(-max(0.0, plume(p + sL*0.22, sd) - pd*0.45)*3.4), band = smoothstep(0.22, 0.28, sh)*0.55 + smoothstep(0.62, 0.68, sh)*0.45;
              sc = mix(vec3(0.035, 0.038, 0.055)*uLight, vec3(0.145, 0.132, 0.125)*(uLight + uSunCol*0.8), band) + uSunCol*ph*sh*0.14
                 + vec3(1.0, 0.33, 0.07)*(1.0 - smoothstep(0.0, 0.2, p.y*0.5 + 0.5))*1.2*vB.y*(1.0 - 0.5*band);
            } else if (mode < -0.5) {
              float y = p.y*0.5 + 0.5, w = fbm(vec3(p.x*1.4, p.y*1.1 - uTime*1.7, p.z*1.4) + sd);
              p.xz += (w - 0.45)*1.3*y;
              float n = fbm(vec3(p.x*4.6, p.y*3.2 - uTime*4.2, p.z*4.6) + w*2.2 + sd);
              den = clamp((0.95*pow(max(1.0 - y, 0.0), 0.55) - length(p.xz))*3.0 + (n - 0.4)*5.5, 0.0, 1.0);
              heat = den*(0.95 - 0.7*y)*vB.y;
            } else {
              float n = billow(p*2.4 + vec3(0.0, -uTime*0.9, sd)), l = length(p);
              den = clamp((0.4 + 0.45*sqrt(mode) - l)*4.0 + (n - 0.3)*2.4, 0.0, 1.0);
              heat = den*(1.0 - l*0.8 + (n - 0.4))*1.4*(1.0 - mode)*(1.0 - mode)*vB.y;
              float lit = smoothstep(0.1, 0.16, dot(p, sL) + (n - 0.4)); sc = mix(vec3(0.04, 0.038, 0.05), vec3(0.2, 0.16, 0.13), lit)*uLight;
            }
            if (den < 0.01) continue;
            float a = 1.0 - exp(-den*dt*k), hot = smoothstep(0.02, 0.3, heat);
            col += T*a*(1.0 - hot)*sc; ex += T*a*(1.0 - hot); ew += T*a*hot; eh += T*a*hot*heat;
            T *= 1.0 - a*mix(1.0, 0.6, hot);
            if (T < 0.03) break;
          }
          if (ew > 0.0) col += ramp(eh/ew)*min(ew*1.3, 1.0);
          float A = ((1.0 - T)*0.65 + ex*0.35)*soft; col *= soft;
          if (A < 0.004 && dot(col, col) < 1e-4) discard;
          gl_FragColor = vec4(col, min(A, 1.0)); }`,
    });
    this.mesh = new THREE.Mesh(quad({ iA: new THREE.InstancedBufferAttribute(this.a, 4), iB: new THREE.InstancedBufferAttribute(this.b, 4), iC: new THREE.InstancedBufferAttribute(this.c, 2) }), this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 11; this.mesh.layers.set(FX_LAYER); scene.add(this.mesh);
  }
  add(x: number, y: number, z: number, halfWidth: number, halfHeight: number, heat: number, seed: number) { this.put(x, y + halfHeight, z, halfWidth, halfHeight, heat, seed, -1); }
  plume(x: number, y: number, z: number, halfWidth: number, halfHeight: number, density: number, seed: number) {
    let lx = 0, lz = 0, gust = 0;
    for (const b of this.blasts) {
      const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz), f = 1 - d / (b.r * 3);
      if (f <= 0) continue;
      const k = f * Math.min(1, b.t / 0.15) * Math.exp(-Math.max(0, b.t - 0.15) * 1.3);
      lx += (dx / (d || 1)) * k * 2.5; lz += (dz / (d || 1)) * k * 2.5; gust = Math.max(gust, k);
    }
    const lean = Math.min(1, 1.2 / (Math.hypot(lx, lz) || 1)); lx *= lean; lz *= lean;
    this.put(x, y + halfHeight, z, halfWidth * (1 + Math.hypot(lx, lz)), halfHeight, density * (1 - 0.7 * gust), seed, -2, lx, lz);
  }
  blast(x: number, z: number, r: number) { this.blasts.push({ x, z, r, t: 0 }); }
  ball(x: number, y: number, z: number, r: number, life: number) { this.balls.push({ x, y, z, r, t: 0, life, seed: Math.random() }); }
  lightOnlyFire(x: number, y: number, z: number, r: number, k: number, seed: number) { this.glows.push(x, y, z, r, k, seed); }
  private lightNearestFires(cx: number, cz: number) {
    const a = this.a, b = this.b, L = this.glows, t = performance.now() / 1000, night = SHARED.uNight.value;
    for (let i = 0; i < this.n; i++) if (b[i * 4 + 3] === -1) { const o = i * 4; L.push(a[o], a[o + 1], a[o + 2], 8 + 9 * b[o + 1] + b[o] * 2.5, b[o + 1], b[o + 2] * 40); }
    const idx = Array.from({ length: L.length / 6 }, (_, i) => i * 6).sort((p, q) => Math.hypot(L[p] - cx, L[p + 2] - cz) - Math.hypot(L[q] - cx, L[q + 2] - cz));
    const n = Math.min(8, idx.length);
    for (let j = 0; j < n; j++) {
      const o = idx[j], s = L[o + 5], fl = 0.8 + 0.12 * Math.sin(t * 13 + s) + 0.08 * Math.sin(t * 29 + s * 1.7);
      FLASH.hold(j, L[o], L[o + 1], L[o + 2], L[o + 3], [1, 0.5, 0.16], fl * L[o + 4] * (0.3 + 1.1 * night));
    }
    FLASH.release(n); L.length = 0;
  }
  private put(x: number, y: number, z: number, w: number, h: number, heat: number, seed: number, mode: number, lx = 0, lz = 0) {
    if (this.n >= FIRE_CAP) return;
    this.c[this.n * 2] = lx; this.c[this.n * 2 + 1] = lz;
    const i = this.n++ * 4; this.a[i] = x; this.a[i + 1] = y; this.a[i + 2] = z; this.a[i + 3] = w; this.b[i] = h; this.b[i + 1] = heat; this.b[i + 2] = seed % 1; this.b[i + 3] = mode;
  }
  flush(dt: number, cx: number, cz: number) {
    this.lightNearestFires(cx, cz);
    for (let i = this.blasts.length - 1; i >= 0; i--) if ((this.blasts[i].t += dt) > 3.5) this.blasts.splice(i, 1);
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i], k = (b.t += dt) / b.life;
      if (k >= 1) { this.balls.splice(i, 1); continue; }
      const r = b.r * (0.55 + 0.45 * Math.sqrt(k)); this.put(b.x, b.y + k * b.r * 0.8, b.z, r, r, 1, b.seed, k);
    }
    this.mat.uniforms.uTime.value = (performance.now() / 1000) % 1000;
    upload(this.mesh.geometry as THREE.InstancedBufferGeometry, this.n); this.n = 0;
  }
}

const BOLT_CAP = 1200, LEAD = 0.07, PULSES = [LEAD, LEAD + 0.09, LEAD + 0.22], SCORCH_CAP = 32, SCORCH_LIFE = 4;
type Bolt = { s: number[]; t: number; x: number; y: number; z: number; top: number; p: number };

// Lightning: midpoint-displaced polyline with branches, drawn as camera-facing ribbons. A dim leader draws down for LEAD seconds,
// then the return stroke and each restrike re-light the scene through FLASH; a scorch decal with cooling cracks stays behind.
export class Bolts {
  private a = new Float32Array(BOLT_CAP * 4); private b = new Float32Array(BOLT_CAP * 4); private list: Bolt[] = []; mesh: THREE.Mesh;
  private sA = new Float32Array(SCORCH_CAP * 4); private sB = new Float32Array(SCORCH_CAP * 2); private scorch: { x: number; y: number; z: number; r: number; t: number; seed: number }[] = []; decal: THREE.Mesh;
  constructor(scene: THREE.Scene) {
    this.decal = new THREE.Mesh(quad({ iS: new THREE.InstancedBufferAttribute(this.sA, 4), iT: new THREE.InstancedBufferAttribute(this.sB, 2) }), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uLattice: { value: lattice }, ...SOFT },
      vertexShader: `attribute vec4 iS; attribute vec2 iT; varying vec2 vP; varying vec2 vT;
        void main(){ vP = position.xy*2.0; vT = iT; gl_Position = projectionMatrix*viewMatrix*vec4(iS.xyz + vec3(position.x, 0.0, position.y)*2.0*iS.w, 1.0); gl_Position.z -= 2e-4; }`,
      fragmentShader: occluded(`varying vec2 vP; varying vec2 vT;
        ${NOISE3}
        void main(){ float r = length(vP); if (r > 1.0) discard;
          float age = vT.x, cn = 1.0 - abs(vn(vec3(vP/max(r, 1e-3)*3.0, r*2.5 + vT.y*17.0))*2.0 - 1.0), cracks = pow(cn, 5.0)*(1.0 - smoothstep(0.15, 0.85, r));
          float ring = exp(-abs(r - age*3.2)*28.0)*(1.0 - smoothstep(0.0, 0.35, age)), fade = 1.0 - smoothstep(${SCORCH_LIFE * 0.5}.0, ${SCORCH_LIFE}.0, age), heat = exp(-age*2.5);
          float sa = clamp((1.0 - smoothstep(0.1, 0.7, r))*0.7*fade + cracks*0.35*fade, 0.0, 1.0);
          vec3 em = mix(vec3(1.0, 0.35, 0.05), vec3(0.7, 0.9, 1.0), heat)*cracks*heat*3.0 + vec3(0.85, 0.92, 1.0)*ring*2.0;
          if (sa < 0.01 && dot(em, em) < 1e-4) discard;
          gl_FragColor = vec4(vec3(0.06, 0.05, 0.05)*sa + em, sa); }`),
    }));
    this.decal.frustumCulled = false; this.decal.renderOrder = 9; this.decal.layers.set(FX_LAYER); scene.add(this.decal);
    this.mesh = new THREE.Mesh(quad({ aA: new THREE.InstancedBufferAttribute(this.a, 4), aB: new THREE.InstancedBufferAttribute(this.b, 4) }), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uNight: SHARED.uNight, ...SOFT },
      vertexShader: `attribute vec4 aA, aB; varying float vV, vI;
        void main(){ vec3 d = aB.xyz - aA.xyz, cz = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), sd = normalize(cross(d, cz) + 1e-5), dn = normalize(d + 1e-5);
          vV = position.y*2.0; vI = aB.w;
          gl_Position = projectionMatrix*viewMatrix*vec4(aA.xyz + d*(position.x + 0.5) + dn*position.x*2.0*aA.w + sd*position.y*5.0*aA.w, 1.0); }`,
      fragmentShader: occluded(`uniform float uNight; varying float vV, vI;
        void main(){ float v = abs(vV), core = pow(clamp(1.0 - v*4.5, 0.0, 1.0), 3.0)*4.0, corona = exp(-v*5.2)*0.7*(1.0 - smoothstep(0.75, 0.98, v));
          gl_FragColor = vec4((vec3(0.3,0.5,1.0)*corona + vec3(0.95,0.97,1.0)*core) * vI * (1.0 + 0.6*uNight), 1.0); }`),
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 13; this.mesh.layers.set(FX_LAYER); scene.add(this.mesh);
  }
  strike(x: number, y: number, z: number) {
    const s: number[] = [], top = 60 + Math.random() * 25;
    this.branch(x + (Math.random() - 0.5) * 30, y + top, z + (Math.random() - 0.5) * 30, x, y, z, 0.45, 1, 0, s);
    this.list.push({ s, t: 0, x, y, z, top: y + top, p: 0 });
  }
  private branch(ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, I: number, depth: number, out: number[]) {
    let p = [ax, ay, az, bx, by, bz], off = Math.hypot(bx - ax, by - ay, bz - az) * 0.16;
    for (let lv = 0; lv < 6; lv++, off *= 0.55) {
      const q: number[] = [];
      for (let i = 0; i < p.length - 3; i += 3) q.push(p[i], p[i + 1], p[i + 2], (p[i] + p[i + 3]) / 2 + (Math.random() - 0.5) * off, (p[i + 1] + p[i + 4]) / 2 + (Math.random() - 0.5) * off * 0.4, (p[i + 2] + p[i + 5]) / 2 + (Math.random() - 0.5) * off);
      q.push(bx, by, bz); p = q;
    }
    const n = p.length / 3 - 1;
    for (let i = 0; i < n; i++) { const k = 1 - 0.5 * (i / n) * depth; out.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], w * k, p[i * 3 + 3], p[i * 3 + 4], p[i * 3 + 5], I); }
    if (depth < 2) for (let c = depth ? 1 : 3; c > 0; c--) {
      const i = Math.floor(n * (0.1 + Math.random() * 0.6)) * 3, L = Math.hypot(bx - ax, by - ay, bz - az) * (0.15 + Math.random() * 0.25), a = Math.random() * 6.283;
      this.branch(p[i], p[i + 1], p[i + 2], p[i] + Math.cos(a) * L * 0.7, p[i + 1] - L * (0.4 + Math.random() * 0.4), p[i + 2] + Math.sin(a) * L * 0.7, w * 0.5, I * 0.55, depth + 1, out);
    }
  }
  update(dt: number) {
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i]; b.t += dt;
      if (b.t > LEAD + 0.6) { this.list.splice(i, 1); continue; }
      while (b.p < PULSES.length && b.t >= PULSES[b.p]) {
        if (!b.p && this.scorch.length < SCORCH_CAP) this.scorch.push({ x: b.x, y: b.y + 0.12, z: b.z, r: 2.6 + Math.random(), t: 0, seed: Math.random() });
        const k = (b.p++ ? 0.6 : 1) * (0.35 + 1.1 * SHARED.uNight.value); FLASH.push(b.x, b.y + 12, b.z, 40, [0.6, 0.72, 1], k); FLASH.push(b.x, b.y + 2, b.z, 14, [0.85, 0.9, 1], k * 2.5); }
      const lead = b.t < LEAD, reach = b.top - (b.top - b.y) * Math.min(1, b.t / LEAD);
      let I = lead ? 0.35 : 0; for (const p of PULSES) if (b.t >= p) I = Math.max(I, Math.exp(-(b.t - p) * 24) * (p > LEAD ? 0.8 : 1));
      for (let j = 0; j < b.s.length && n < BOLT_CAP; j += 8) {
        if (lead && Math.max(b.s[j + 1], b.s[j + 5]) < reach) continue;
        this.a.set(b.s.slice(j, j + 4), n * 4); this.b.set(b.s.slice(j + 4, j + 8), n * 4); this.b[n * 4 + 3] *= I; n++;
      }
    }
    upload(this.mesh.geometry as THREE.InstancedBufferGeometry, n);
    let m = 0;
    for (let i = this.scorch.length - 1; i >= 0; i--) {
      const c = this.scorch[i]; if ((c.t += dt) > SCORCH_LIFE) { this.scorch.splice(i, 1); continue; }
      this.sA.set([c.x, c.y, c.z, c.r], m * 4); this.sB[m * 2] = c.t; this.sB[m * 2 + 1] = c.seed; m++;
    }
    upload(this.decal.geometry as THREE.InstancedBufferGeometry, m);
  }
}
