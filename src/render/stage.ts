import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SHARED } from './materials';
import { cloneBalance, type Balance } from '../sim/config';
import { daylight } from '../sim/daycycle';

export type Quality = 'low' | 'medium' | 'high' | 'ultra';

// Art style: three-tone cel lighting for every lit material, patched once into three's shared light chunks.
const CEL = 'float celBand(float x){ return 0.5*smoothstep(0.0, 0.07, x) + 0.5*smoothstep(0.42, 0.5, x); }\n';
const DOT = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );';
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\(([^;]*?)\) : 1\.0;/g, 'directLight.color *= ( directLight.visible && receiveShadow ) ? smoothstep( 0.35, 0.65, getShadow($1) ) : 1.0;');
for (const k of ['lights_physical_pars_fragment', 'lights_lambert_pars_fragment'] as const)
  (THREE.ShaderChunk as Record<string, string>)[k] = CEL + THREE.ShaderChunk[k].replace(DOT, 'float dotNL = celBand( saturate( dot( geometryNormal, directLight.direction ) ) );');
export const QUALITY: Record<Quality, { shadow: number; bloom: boolean; msaa: number; maxRatio: number }> = {
  low: { shadow: 0, bloom: false, msaa: 0, maxRatio: 1 },
  medium: { shadow: 1024, bloom: true, msaa: 0, maxRatio: 1.5 },
  high: { shadow: 2048, bloom: true, msaa: 2, maxRatio: 1.5 },
  ultra: { shadow: 4096, bloom: true, msaa: 4, maxRatio: 2 },
};

const GradeShader = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, uVig: { value: 0.32 }, uSat: { value: 1.26 }, uContrast: { value: 1.13 }, uNight: SHARED.uNight, uTilt: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, tDepth: { value: null as THREE.Texture | null }, uDepthR: { value: 1499 }, uInk: { value: 0.85 }, uInkPx: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse, tDepth; uniform float uVig, uSat, uContrast, uNight, uTilt, uDepthR, uInk, uInkPx; uniform vec2 uRes; varying vec2 vUv;
    float dz(vec2 uv){ return texture2D(tDepth, uv).x * uDepthR; }
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      float tb = uTilt * smoothstep(0.26, 0.5, abs(vUv.y - 0.5));
      if (tb > 0.05) { vec2 r = tb * 1.3 / uRes;
        c.rgb = (c.rgb + texture2D(tDiffuse, vUv + r*vec2(0.9,0.5)).rgb + texture2D(tDiffuse, vUv + r*vec2(-0.9,-0.5)).rgb + texture2D(tDiffuse, vUv + r*vec2(-0.5,0.9)).rgb + texture2D(tDiffuse, vUv + r*vec2(0.5,-0.9)).rgb) / 5.0; }
      { vec2 px = uInkPx / uRes; float c0 = dz(vUv);
        if (c0 < uDepthR * 0.999) {
          float a = dz(vUv - vec2(px.x, 0.0)), b = dz(vUv + vec2(px.x, 0.0)), u = dz(vUv + vec2(0.0, px.y)), d = dz(vUv - vec2(0.0, px.y));
          float sil = max(max(abs(a - c0), abs(b - c0)), max(abs(u - c0), abs(d - c0))), crease = abs(a + b + u + d - 4.0 * c0);
          float e = max(smoothstep(0.35, 1.0, sil), smoothstep(0.2, 0.5, crease) * 0.6);
          c.rgb = mix(c.rgb, vec3(0.035, 0.03, 0.028), e * uInk);
        } }
      float l = dot(c.rgb, vec3(0.2126,0.7152,0.0722));
      { vec2 hp = gl_FragCoord.xy * 0.22; vec2 hc = fract(vec2(hp.x + hp.y, hp.x - hp.y) * 0.7071) - 0.5; float dot0 = length(hc);
        c.rgb *= 1.0 - 0.1 * (1.0 - smoothstep(0.05, 0.14, l)) * smoothstep(0.32, 0.26, dot0); }
      c.rgb = mix(vec3(l), c.rgb, uSat * (1.0 - 0.35*uNight)); c.rgb = (c.rgb - 0.18)*uContrast + 0.18;
      float hl = smoothstep(0.05, 0.7, l);
      c.rgb *= mix(vec3(0.94,0.99,1.05), vec3(1.04,1.0,0.93), hl);
      c.rgb = mix(c.rgb, c.rgb*vec3(0.97,1.0,1.04), uNight*0.3*(1.0 - hl));
      vec2 d = vUv - 0.5; c.rgb *= 1.0 - (uVig + 0.08*uNight)*smoothstep(0.2, 0.85, dot(d,d)*2.2);
      gl_FragColor = vec4(max(c.rgb, 0.0), c.a); }`,
};

const C_SUN = new THREE.Color(0xffe4bf), C_DAWN = new THREE.Color(0xff8a42), C_MOON = new THREE.Color(0xc8d4ff);
const C_SKY = new THREE.Color(0xa9c4e8), C_SKYD = new THREE.Color(0xd9a07a), C_SKYN = new THREE.Color(0x3a5584);
const C_GND = new THREE.Color(0x3a3026), C_GNDN = new THREE.Color(0x1a2130);
const C_FOG = new THREE.Color(0x8fa6b8), C_FOGD = new THREE.Color(0xc2906c), C_FOGN = new THREE.Color(0x141c2e);

export class Stage {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1500);
  sun = new THREE.DirectionalLight(0xffe2b8, 3.4); hemi = new THREE.HemisphereLight(0xa9c4e8, 0x3a3026, 1.1);
  composer: EffectComposer | null = null; bloom: UnrealBloomPass | null = null; grade: ShaderPass | null = null;
  quality: Quality = 'high'; autoScale = true; ratio = 1; targetRatio = 1;
  target = new THREE.Vector3(60, 0, 60); yaw = Math.PI / 4; yawGoal = Math.PI / 4; zoom = 70; zoomGoal = 70; pitch = 0.66;
  shake = 0; private ft: number[] = []; private lastAdapt = 0; shadowOn = true; bloomOn = true;
  viewDir = new THREE.Vector3();
  cycle: Balance['cycle'] = cloneBalance().cycle; timeOfDay = 1; private sunRaw = new THREE.Vector3(); private tmpC = new THREE.Color();

  constructor(public canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.shadowMap.autoUpdate = false;
    this.scene.background = new THREE.Color(0x6d8190); this.scene.fog = new THREE.FogExp2(0x9fb4c4, 0.0004);
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.sun.castShadow = true; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.5; this.sun.shadow.radius = 1.2;
    this.setQuality('high'); this.resize();
    addEventListener('resize', () => this.resize());
  }

  setQuality(q: Quality) {
    this.quality = q; const c = QUALITY[q];
    this.shadowOn = c.shadow > 0; this.bloomOn = c.bloom; this.sun.castShadow = this.shadowOn; this.renderer.shadowMap.enabled = this.shadowOn;
    if (this.shadowOn && this.sun.shadow.mapSize.x !== c.shadow) { this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.sun.shadow.mapSize.set(c.shadow, c.shadow); }
    this.targetRatio = Math.min(devicePixelRatio, c.maxRatio); this.ratio = Math.min(this.ratio || this.targetRatio, this.targetRatio);
    this.composer?.dispose(); this.composer = null;
    this.buildComposer();
    this.resize();
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; });
  }

  private buildComposer() {
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const c = QUALITY[this.quality];
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: c.msaa, depthTexture: new THREE.DepthTexture(4, 4) });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.4, 1.0); this.bloom.enabled = c.bloom;
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader); this.grade.uniforms.uTilt.value = this.quality === 'ultra' ? 2.6 : 1.8; this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
  }

  setTime(t: number) {
    const cy = this.cycle, d = daylight(cy, t), th = 2 * Math.PI * (cy.enabled ? t / cy.dayLength + cy.start : 0.2);
    const s = Math.sin(th), c = Math.cos(th), dusk = 1 - Math.min(1, Math.max(0, (s - 0.05) / 0.5));
    this.timeOfDay = d; SHARED.uNight.value = 1 - d; if (this.grade) this.grade.uniforms.uNight.value = 1 - d;
    const sunUp = s >= 0, sg = sunUp ? 1 : -1;
    this.sunRaw.set(-c * 0.85 * sg, Math.abs(s), 0.42 + 0.2 * c * sg); this.sunRaw.y = Math.max(this.sunRaw.y, 0.24);
    SHARED.sunDir.copy(this.sunRaw.normalize());
    const sunI = 3.4 * Math.min(1, Math.max(0, (s + 0.02) / 0.37)), moonI = 2.2 * Math.min(1, Math.max(0, (-s - 0.02) / 0.3));
    const l = this.sun.color;
    if (sunUp) { l.copy(C_DAWN).lerp(C_SUN, 1 - dusk); this.sun.intensity = sunI * (0.75 + 0.25 * (1 - dusk)); } else { l.copy(C_MOON); this.sun.intensity = moonI; }
    this.sun.shadow.intensity = sunUp ? 1 : 0.7;
    SHARED.uSunCol.value.copy(l).multiplyScalar(this.sun.intensity / 3.4);
    const warm = d * dusk;
    this.hemi.color.copy(C_SKYN).lerp(C_SKY, d).lerp(C_SKYD, warm * 0.5); this.hemi.groundColor.copy(C_GNDN).lerp(C_GND, d);
    this.hemi.intensity = 0.85 + 0.25 * d;
    const fc = this.tmpC.copy(C_FOGN).lerp(C_FOG, d).lerp(C_FOGD, warm * 0.6);
    (this.scene.background as THREE.Color).copy(fc);
    const f = this.scene.fog as THREE.FogExp2 | null; if (f) { f.color.copy(fc); f.density = 0.0004 + 0.0007 * (1 - d) + 0.0003 * warm; }
    this.renderer.toneMappingExposure = 1 + 0.55 * (1 - d) + 0.05 * warm;
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false);
    this.canvas.style.width = '100%'; this.canvas.style.height = '100%';
    this.composer?.setPixelRatio(this.ratio); this.composer?.setSize(w, h); this.bloom?.setSize(Math.round(w * this.ratio / 2), Math.round(h * this.ratio / 2)); this.grade?.uniforms.uRes.value.set(w * this.ratio, h * this.ratio);
  }

  updateCamera(dt: number, groundY: number) {
    this.yaw += (this.yawGoal - this.yaw) * Math.min(1, dt * 8); this.zoom += (this.zoomGoal - this.zoom) * Math.min(1, dt * 10);
    const w = innerWidth, h = innerHeight, asp = w / h, vh = this.zoom;
    const cam = this.camera; cam.left = -vh * asp / 2; cam.right = vh * asp / 2; cam.top = vh / 2; cam.bottom = -vh / 2; cam.updateProjectionMatrix();
    const cp = Math.cos(this.pitch), d = 500, s = this.shake;
    const sx = s ? (Math.random() - 0.5) * s : 0, sz = s ? (Math.random() - 0.5) * s : 0;
    this.shake *= Math.pow(0.02, dt);
    if (this.shake < 0.01) this.shake = 0;
    const tx = this.target.x + sx, tz = this.target.z + sz;
    cam.position.set(tx + Math.sin(this.yaw) * cp * d, groundY + Math.sin(this.pitch) * d, tz + Math.cos(this.yaw) * cp * d);
    cam.lookAt(tx, groundY, tz); cam.updateMatrixWorld();
    cam.getWorldDirection(this.viewDir); this.viewDir.negate();
    const half = Math.max(vh * asp, vh) * 0.62 + 10, sh = this.sun.shadow.camera;
    sh.left = -half; sh.right = half; sh.top = half; sh.bottom = -half; sh.near = 10; sh.far = 700; sh.updateProjectionMatrix();
    const q = (2 * half) / this.sun.shadow.mapSize.x;
    const gx = Math.round(this.target.x / q) * q, gz = Math.round(this.target.z / q) * q;
    this.sun.position.set(gx, groundY, gz).addScaledVector(SHARED.sunDir, 350); this.sun.target.position.set(gx, groundY, gz);
    this.sun.updateMatrixWorld(); this.sun.target.updateMatrixWorld();
  }

  private frameN = 0;
  render(frameMs: number, now: number) {
    // Shadows at half the frame rate: the shadow camera is texel-snapped, so static geometry doesn't shimmer and units move little in one frame.
    this.renderer.shadowMap.needsUpdate = (this.frameN++ & 1) === 0;
    if (this.composer && this.grade) { this.grade.uniforms.tDepth.value = this.composer.readBuffer.depthTexture; this.grade.uniforms.uDepthR.value = this.camera.far - this.camera.near; this.grade.uniforms.uInkPx.value = 1.7 * this.ratio; this.composer.render(); } else this.renderer.render(this.scene, this.camera);
    this.ft.push(frameMs); if (this.ft.length > 40) this.ft.shift();
    if (this.autoScale && now - this.lastAdapt > 1200 && this.ft.length >= 30) {
      this.lastAdapt = now; const avg = this.ft.reduce((a, b) => a + b, 0) / this.ft.length;
      let r = this.ratio;
      if (avg > 21 && r > 0.55) r = Math.max(0.55, r * 0.88); else if (avg < 13.5 && r < this.targetRatio) r = Math.min(this.targetRatio, r * 1.08);
      if (Math.abs(r - this.ratio) > 0.01) { this.ratio = r; this.resize(); }
    }
  }

  project(x: number, y: number, z: number, out: { x: number; y: number; z: number }) {
    const e = this.camera.matrixWorldInverse.elements, p = this.camera.projectionMatrix.elements;
    const vx = e[0] * x + e[4] * y + e[8] * z + e[12], vy = e[1] * x + e[5] * y + e[9] * z + e[13], vz = e[2] * x + e[6] * y + e[10] * z + e[14];
    const px = p[0] * vx + p[12], py = p[5] * vy + p[13];
    out.x = (px * 0.5 + 0.5) * innerWidth; out.y = (-py * 0.5 + 0.5) * innerHeight; out.z = vz; return out;
  }

  ray(sx: number, sy: number, out: { o: THREE.Vector3; d: THREE.Vector3 }) {
    const nx = (sx / innerWidth) * 2 - 1, ny = -(sy / innerHeight) * 2 + 1;
    out.o.set(nx, ny, -1).unproject(this.camera); out.d.copy(this.viewDir).negate(); return out;
  }
}
