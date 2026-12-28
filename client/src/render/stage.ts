import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SHARED } from './materials';
import { binLights, CloudMap } from './fog';
import { cloneBalance, type Balance } from '../sim/config';
import { daylight } from '../sim/daycycle';
import { LOOKS, LUT_GLSL, makeLut } from './lut';

export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export interface Gfx { aa: string; shadow: string; bloom: string; scale: string; tilt: string; adaptive: boolean }

const CEL = 'float celBand(float x){ return 0.5*smoothstep(0.0, 0.07, x) + 0.5*smoothstep(0.42, 0.5, x); }\n';
const DOT = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );';
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\(([^;]*?)\) : 1\.0;/g, 'directLight.color *= ( directLight.visible && receiveShadow ) ? smoothstep( 0.35, 0.65, getShadow($1) ) : 1.0;')
  // since r188 the hemisphere light also reflects on every standard material, which washes out the colours
  .replace('getIndirectLightRadiance( reflect( - geometryViewDir, radianceNormal ), radianceNormal, material.roughness )', 'vec3( 0.0 )');
// one hardware-filtered tap instead of five noise-rotated ones: the cel smoothstep above turned that per-pixel noise into crawling dithered shadow edges, and it was the costliest part of most fragments
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(/shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5, phi \)[\s\S]*?\) \* 0\.2;/g, 'shadow = texture( shadowMap, shadowCoord.xyz );');
// instanced meshes are never frustum culled (instances span the map), so drop off-screen instances before skinning and lighting run; it also culls against the shadow camera in the shadow pass
// 16 world units covers the largest model measured from its origin (buildings stand on theirs)
const CHUNK = THREE.ShaderChunk as Record<string, string>;
CHUNK.batching_vertex = `#ifdef USE_INSTANCING
  { vec4 cc = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ); vec2 rr = 16.0 * max( 1.0, length( instanceMatrix[ 0 ].xyz ) ) * vec2( length( projectionMatrix[ 0 ].xyz ), length( projectionMatrix[ 1 ].xyz ) ) * cc.w;
    if ( any( greaterThan( abs( cc.xy ), cc.w + rr ) ) ) { gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); return; } }
#endif
${CHUNK.batching_vertex}`;
for (const k of ['lights_physical_pars_fragment', 'lights_lambert_pars_fragment'] as const)
  CHUNK[k] = CEL + THREE.ShaderChunk[k].replace(DOT, 'float dotNL = celBand( saturate( dot( geometryNormal, directLight.direction ) ) );');
export const QUALITY: Record<Quality, { shadow: number; bloom: boolean; msaa: number; maxRatio: number; fxaa?: boolean }> = {
  low: { shadow: 0, bloom: false, msaa: 0, maxRatio: 1 },
  medium: { shadow: 1024, bloom: true, msaa: 0, maxRatio: 1.5, fxaa: true },
  high: { shadow: 2048, bloom: true, msaa: 2, maxRatio: 1.5 },
  ultra: { shadow: 4096, bloom: true, msaa: 4, maxRatio: 2 },
};

const GradeShader = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, tBloom: { value: null as THREE.Texture | null }, uBloom: { value: 0 }, uFxaa: { value: 0 }, uVig: { value: 0.3 }, uSat: { value: 1.28 }, uContrast: { value: 1.14 }, uNight: SHARED.uNight, uTilt: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uHaze: { value: 0.48 }, uInvR: { value: 1 }, uSharp: { value: 0 }, uHeatN: { value: 0 }, uHeat: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, uLutD: { value: null as THREE.Texture | null }, uLutN: { value: null as THREE.Texture | null }, uLutK: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse, tBloom; uniform float uVig, uSat, uContrast, uNight, uTilt, uBloom, uFxaa, uTime, uHaze, uInvR, uSharp; uniform int uHeatN; uniform vec4 uHeat[6]; uniform vec2 uRes; varying vec2 vUv;
    ${LUT_GLSL}
    vec3 S(vec2 uv){ vec3 c = texture2D(tDiffuse, uv).rgb; if (uBloom > 0.5) c += texture2D(tBloom, uv).rgb; return min(c, vec3(8.0)); }
    vec3 fxaa(vec2 uv){
      vec2 px = 1.0 / uRes; vec3 L = vec3(0.299, 0.587, 0.114);
      vec3 nw = S(uv + vec2(-1.0,-1.0)*px), ne = S(uv + vec2(1.0,-1.0)*px), sw = S(uv + vec2(-1.0,1.0)*px), se = S(uv + vec2(1.0,1.0)*px), m = S(uv);
      float lnw = dot(min(nw,1.5),L), lne = dot(min(ne,1.5),L), lsw = dot(min(sw,1.5),L), lse = dot(min(se,1.5),L), lm = dot(min(m,1.5),L);
      float lmin = min(lm, min(min(lnw,lne), min(lsw,lse))), lmax = max(lm, max(max(lnw,lne), max(lsw,lse)));
      vec2 dir = vec2(-((lnw+lne)-(lsw+lse)), (lnw+lsw)-(lne+lse));
      float red = max((lnw+lne+lsw+lse)*0.03125, 1.0/128.0), rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
      dir = clamp(dir*rcp, vec2(-8.0), vec2(8.0)) * px;
      vec3 a = 0.5*(S(uv + dir*(1.0/3.0-0.5)) + S(uv + dir*(2.0/3.0-0.5)));
      vec3 b = a*0.5 + 0.25*(S(uv + dir*-0.5) + S(uv + dir*0.5));
      float lb = dot(min(b,1.5), L); return (lb < lmin || lb > lmax) ? a : b;
    }
    void main(){
      vec2 uv = vUv;
      if (uHeatN > 0) {
        float aspect = uRes.x / uRes.y; vec2 haze = vec2(0.0);
        for (int i = 0; i < 6; i++) {
          if (i >= uHeatN) break;
          vec4 h = uHeat[i];
          vec2 d = (vUv - h.xy) * vec2(aspect, 1.0);
          float k = h.w * smoothstep(h.z, 0.0, length(d));
          haze += k * 0.006 * vec2(sin(vUv.y * 90.0 + uTime * 9.0), cos(vUv.x * 70.0 + uTime * 7.0));
        }
        // overlapping blasts must not add up, or they bend units and buildings out of shape
        uv += haze * min(1.0, 0.004 / max(length(haze), 1e-5));
      }
      vec4 c = vec4(uFxaa > 0.5 ? fxaa(uv) : S(uv), 1.0);
      if (uSharp > 0.01 && uFxaa < 0.5) { vec2 px = 1.0 / uRes; vec3 a = S(uv + vec2(px.x, 0.0)), b = S(uv - vec2(px.x, 0.0)), u = S(uv + vec2(0.0, px.y)), d = S(uv - vec2(0.0, px.y));
        // clamped to the local range: unclamped, the overshoot left white specks on noisy ground (sidewalks) whenever the render ratio is below the device pixel ratio
        c.rgb = clamp(c.rgb + (c.rgb - (a + b + u + d) * 0.25) * uSharp, min(c.rgb, min(min(a, b), min(u, d))), max(c.rgb, max(max(a, b), max(u, d)))); }
      vec2 fc = gl_FragCoord.xy * uInvR;
      float tb = uTilt * smoothstep(0.26, 0.5, abs(vUv.y - 0.5));
      if (tb > 0.05) { vec2 r = tb * 1.3 / uRes;
        c.rgb = (c.rgb + S(uv + r*vec2(0.9,0.5)) + S(uv + r*vec2(-0.9,-0.5)) + S(uv + r*vec2(-0.5,0.9)) + S(uv + r*vec2(0.5,-0.9))) / 5.0; }
      float l = dot(c.rgb, vec3(0.2126,0.7152,0.0722));
      // moonlight drains the ground, but strong colours stay so teams can be told apart
      float hi = max(c.r, max(c.g, c.b)), vivid = smoothstep(0.55, 0.85, (hi - min(c.r, min(c.g, c.b))) / max(hi, 1e-3));
      c.rgb = mix(vec3(l), c.rgb, uSat * (1.0 - 0.35*uNight*uNight*(1.0 - vivid))); c.rgb = (c.rgb - 0.18)*uContrast + 0.18;
      float hl = smoothstep(0.05, 0.7, l);
      c.rgb *= mix(vec3(0.88,0.92,1.13), vec3(1.06,1.0,0.9), hl);
      { float far = uHaze * smoothstep(0.5, 1.0, vUv.y) * (1.0 - 0.6 * uNight); c.rgb = mix(c.rgb, vec3(l) * vec3(0.92, 1.0, 1.1) + 0.05, far * 0.4); }
      c.rgb *= 1.0 + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.045;
      c.rgb = mix(c.rgb, c.rgb*vec3(0.97,1.0,1.04), uNight*0.3*(1.0 - hl));
      vec2 d = vUv - 0.5; c.rgb *= 1.0 - (uVig + 0.08*uNight)*smoothstep(0.2, 0.85, dot(d,d)*2.2);
      gl_FragColor = vec4(max(c.rgb, 0.0), c.a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb = lut(gl_FragColor.rgb, uNight);
    }`,
};

export const FX_LAYER = 1;
export const SOFT = { tDepth: { value: null as THREE.Texture | null }, uSoftRes: { value: new THREE.Vector2(1, 1) }, uDepthR: { value: 1499 } };
// the FX pass has no depth buffer, because it reads the scene depth as a texture
export const occluded = (fs: string) => `uniform sampler2D tDepth; ${fs.replace('void main(){', 'void main(){ if (gl_FragCoord.z > texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r) discard;')}`;
const FSQ_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
class ScenePass {
  // resolved scene colour without depth: effects are soft-edged, so drawing them multisampled only cost a second load, store and resolve of the big target
  private fx = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  private inkMap = new THREE.WebGLRenderTarget(4, 4, { format: THREE.RedFormat, depthBuffer: false });
  private edges = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { tD: SOFT.tDepth, tC: { value: null }, uDepthR: SOFT.uDepthR, uPx: { value: 1 }, uInk: { value: 0.85 }, uK: { value: 1 } }, vertexShader: FSQ_VS,
    fragmentShader: `uniform sampler2D tD, tC; uniform float uDepthR, uInk, uK, uPx;
      ivec2 at, last;
      float dz(ivec2 o){ return texelFetch(tD, clamp(at + o, ivec2(0), last), 0).x * uDepthR; }
      // depth textures cannot be filtered, so blend the two texels around a fractional offset here
      vec4 ring(float r){ int i = int(r); vec2 k = vec2(1.0 - fract(r), fract(r)); ivec4 o = ivec4(i, i + 1, 0, 0);
        return vec4(dot(vec2(dz(-o.xz), dz(-o.yz)), k), dot(vec2(dz(o.xz), dz(o.yz)), k), dot(vec2(dz(o.zx), dz(o.zy)), k), dot(vec2(dz(-o.zx), dz(-o.zy)), k)); }
      void main(){ at = ivec2(gl_FragCoord.xy); last = textureSize(tD, 0) - 1; float c0 = dz(ivec2(0)), e = 0.0;
        if (c0 < uDepthR * 0.999) {
          vec4 d1 = ring(uPx) - c0, d2 = ring(uPx * 2.0) - c0;
          // only the nearer side of a depth step gets ink: abs() also inked the pixels around sub-pixel parts (cables, antennas), stamping the 4-tap kernel as black crosses
          float sil = max(max(d1.x, d1.y), max(d1.z, d1.w)) / uK, sil2 = max(max(d2.x, d2.y), max(d2.z, d2.w)) / uK;
          float crease = min(min(d1.x, d1.y), min(d1.z, d1.w)) < -0.35 * uK ? 0.0 : abs(dot(d1, vec4(1.0))) / uK;
          float w = texelFetch(tC, at, 0).a;
          e = max(max(smoothstep(0.35, 1.0, sil), smoothstep(0.2, 0.5, crease) * 0.6), smoothstep(1.5, 3.5, sil2)) * uInk * inversesqrt(uK) * (w < 0.99 ? w / uK : 1.0); }
        gl_FragColor = vec4(e, 0.0, 0.0, 1.0); }`, depthTest: false, depthWrite: false,
  }));
  ink = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { tInk: { value: this.inkMap.texture } }, vertexShader: FSQ_VS,
    fragmentShader: 'uniform sampler2D tInk; varying vec2 vUv; void main(){ float e = texture2D(tInk, vUv).r; if (e < 0.004) discard; gl_FragColor = vec4(vec3(0.035, 0.03, 0.028) * e, e); }',
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  inkPx = 1;
  constructor(private scene: THREE.Scene, private camera: THREE.Camera) { this.ink.frustumCulled = false; this.ink.renderOrder = -1e6; this.ink.layers.set(FX_LAYER); }
  get edgeUniforms() { return (this.edges.material as THREE.ShaderMaterial).uniforms; }
  setSize(r: THREE.WebGLRenderer, read: THREE.WebGLRenderTarget, w: number, h: number) {
    this.inkMap.setSize(w, h); this.fx.setSize(w, h); this.fx.textures[0] = read.texture; SOFT.uSoftRes.value.set(w, h); this.edgeUniforms.uPx.value = this.inkPx;
    // both targets allocate the shared texture when set up: do it now, not between the scene and the effects
    r.initRenderTarget(read); r.initRenderTarget(this.fx);
  }
  render(r: THREE.WebGLRenderer, read: THREE.WebGLRenderTarget) {
    const cam = this.camera, ac = r.autoClear, bg = this.scene.background;
    if (this.ink.parent !== this.scene) this.scene.add(this.ink);
    r.setRenderTarget(read); r.autoClear = true; cam.layers.set(0); r.render(this.scene, cam); r.autoClear = false;
    const gl = r.getContext() as WebGL2RenderingContext; if (read.samples) gl.invalidateFramebuffer(gl.DRAW_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    SOFT.tDepth.value = read.depthTexture; this.edgeUniforms.tC.value = read.texture; r.setRenderTarget(this.inkMap); this.edges.render(r);
    r.setRenderTarget(this.fx);
    const mu = this.scene.matrixWorldAutoUpdate; this.scene.matrixWorldAutoUpdate = false;
    this.scene.background = null; cam.layers.set(FX_LAYER); r.render(this.scene, cam);
    cam.layers.set(0); this.scene.background = bg; r.autoClear = ac; this.scene.matrixWorldAutoUpdate = mu;
  }
  dispose() { this.inkMap.dispose(); this.fx.dispose(); this.edges.material.dispose(); this.edges.dispose(); this.ink.removeFromParent(); this.ink.geometry.dispose(); (this.ink.material as THREE.Material).dispose(); }
}

const C_SUN = new THREE.Color(0xffe4bf), C_DAWN = new THREE.Color(0xff8a42), C_MOON = new THREE.Color(0xc8d4ff);
const C_SKY = new THREE.Color(0xa9c4e8), C_SKYD = new THREE.Color(0x8e8cc4), C_SKYN = new THREE.Color(0x3a5584);
const C_GND = new THREE.Color(0x3a3026), C_GNDN = new THREE.Color(0x1a2130);
const C_FOG = new THREE.Color(0x8fa6b8), C_FOGD = new THREE.Color(0xb48c96), C_FOGN = new THREE.Color(0x141c2e);

// three's own shadow target carries a never-read RGBA8 colour buffer and 24-bit depth; 16 bits over its 690 units is still far finer than the shadow bias
function shadowTarget(size: number) {
  const target = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat }), depth = target.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedShortType);
  depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter;
  return target;
}

type TrimAttr = THREE.BufferAttribute & { trimF?: number; trimN?: number };

export class Stage {
  private clouds = new CloudMap();
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1500);
  sun = new THREE.DirectionalLight(0xffe2b8, 3.4); hemi = new THREE.HemisphereLight(0xa9c4e8, 0x3a3026, 1.1);
  private rt: THREE.WebGLRenderTarget | null = null; private scenePass: ScenePass | null = null; bloom: UnrealBloomPass | null = null; grade: THREE.ShaderMaterial | null = null; private gradeQ: FullScreenQuad | null = null;
  private tiltBase = 0; private lutD = makeLut(LOOKS.temperate); private lutN = makeLut(LOOKS.night);
  setLook(biome: string) { this.lutD.dispose(); this.lutD = makeLut(LOOKS[biome] ?? LOOKS.temperate); if (this.grade) this.grade.uniforms.uLutD.value = this.lutD; }
  private instances = new Set<THREE.InstancedMesh>();
  private materialRefs = new Map<THREE.Material, number>();
  private shadowDirty = true;
  private previousSun = new THREE.Vector3();
  private previousSunIntensity = -1;
  private heat: { x: number; y: number; z: number; r: number; t0: number; life: number }[] = []; private hv = new THREE.Vector3();
  addHeat(x: number, y: number, z: number, r: number, life: number) { this.heat.push({ x, y, z, r, t0: performance.now() / 1000, life }); if (this.heat.length > 12) this.heat.shift(); }
  private updateHeat(g: THREE.ShaderMaterial, now: number) {
    g.uniforms.uTime.value = now; const U = g.uniforms.uHeat.value as THREE.Vector4[]; let n = 0;
    this.heat = this.heat.filter((h) => now - h.t0 < h.life);
    for (let i = this.heat.length - 1; i >= 0 && n < U.length; i--) {
      const h = this.heat[i], f = 1 - (now - h.t0) / h.life; this.hv.set(h.x, h.y, h.z).project(this.camera);
      if (Math.abs(this.hv.x) > 1.3 || Math.abs(this.hv.y) > 1.3) continue;
      U[n++].set((this.hv.x + 1) / 2, (this.hv.y + 1) / 2, h.r / this.zoom, f * f);
    }
    g.uniforms.uHeatN.value = n;
    for (; n < U.length; n++) U[n].set(0, 0, 0, 0);
  }
  quality: Quality = 'high'; autoScale = true; private cfg = { ...QUALITY.high, fxaa: false, tilt: true }; ratio = 1; targetRatio = 1;
  private qualityKey = '';
  target = new THREE.Vector3(60, 0, 60); yaw = Math.PI / 4; yawGoal = Math.PI / 4; zoom = 70; zoomGoal = 70; pitch = 0.66;
  shadowDepth = 1; shake = 0; private ft: number[] = []; private lastAdapt = 0; shadowOn = true; bloomOn = true;
  viewDir = new THREE.Vector3();
  cycle: Balance['cycle'] = cloneBalance().cycle; timeOfDay = 1; private sunRaw = new THREE.Vector3(); private tmpC = new THREE.Color();

  constructor(public canvas: HTMLCanvasElement, private readonly gfx: () => Gfx) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
    // reading the logs blocks until the shader has compiled, a visible hitch when a material first appears mid-battle
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.shadowMap.autoUpdate = false;
    this.scene.background = new THREE.Color(0x6d8190); this.scene.fog = new THREE.FogExp2(0x9fb4c4, 0.0004);
    const sceneAdd = this.scene.add.bind(this.scene), sceneRemove = this.scene.remove.bind(this.scene);
    this.scene.add = ((...objects: THREE.Object3D[]) => { const result = sceneAdd(...objects); for (const object of objects) this.indexSceneObject(object); return result; }) as typeof this.scene.add;
    this.scene.remove = ((...objects: THREE.Object3D[]) => { const result = sceneRemove(...objects); for (const object of objects) this.unindexSceneObject(object); return result; }) as typeof this.scene.remove;
    this.scene.add(this.hemi, this.sun, this.sun.target); this.sun.layers.enableAll(); this.hemi.layers.enableAll();
    this.sun.castShadow = true; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.5; this.sun.shadow.radius = 1.2;
    this.setQuality('high'); this.resize();
    addEventListener('resize', () => this.resize());
  }

  private indexSceneObject(root: THREE.Object3D) {
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if ((mesh as THREE.InstancedMesh).isInstancedMesh) this.instances.add(mesh as THREE.InstancedMesh);
      if (!mesh.material) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) this.materialRefs.set(material, (this.materialRefs.get(material) ?? 0) + 1);
    });
  }

  private unindexSceneObject(root: THREE.Object3D) {
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      this.instances.delete(mesh as THREE.InstancedMesh);
      if (!mesh.material) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        const references = (this.materialRefs.get(material) ?? 1) - 1;
        if (references > 0) this.materialRefs.set(material, references); else this.materialRefs.delete(material);
      }
    });
  }

  invalidateShadows() { this.shadowDirty = true; }

  settle() { this.ft.length = 0; this.lastAdapt = performance.now(); }

  setQuality(q: Quality) {
    this.quality = q; const p = QUALITY[q], g = this.gfx(), pick = <T,>(v: string, auto: T, f: (v: string) => T) => (v === 'auto' ? auto : f(v));
    const c = {
      shadow: pick(g.shadow, p.shadow, Number), bloom: pick(g.bloom, p.bloom, (v) => v === 'on'), maxRatio: pick(g.scale, p.maxRatio, Number),
      msaa: pick(g.aa, p.msaa, (v) => (v === 'off' || v === 'fxaa' ? 0 : Math.min(+v, this.renderer.capabilities.maxSamples))),
      fxaa: pick(g.aa, !!p.fxaa, (v) => v === 'fxaa'), tilt: pick(g.tilt, true, (v) => v === 'on'),
    };
    const qualityKey = `${q}|${c.shadow}|${c.bloom}|${c.msaa}|${c.maxRatio}|${c.fxaa}|${c.tilt}|${g.adaptive}`;
    if (qualityKey === this.qualityKey) return;
    this.qualityKey = qualityKey;
    this.cfg = c; this.autoScale = g.adaptive;
    const shadowStateChanged = this.shadowOn !== (c.shadow > 0);
    this.shadowOn = c.shadow > 0; this.bloomOn = c.bloom; this.sun.castShadow = this.shadowOn; this.renderer.shadowMap.enabled = this.shadowOn;
    if (this.shadowOn && this.sun.shadow.mapSize.x !== c.shadow) { this.sun.shadow.map?.dispose(); this.sun.shadow.map = shadowTarget(c.shadow); this.sun.shadow.mapSize.set(c.shadow, c.shadow); }
    this.targetRatio = Math.min(devicePixelRatio, c.maxRatio); this.ratio = this.targetRatio;
    this.rt?.depthTexture?.dispose(); this.rt?.dispose(); this.scenePass?.dispose(); this.bloom?.dispose(); this.gradeQ?.dispose(); this.grade?.dispose();
    this.buildComposer();
    this.resize(); this.invalidateShadows();
    if (shadowStateChanged) for (const material of this.materialRefs.keys()) material.needsUpdate = true;
  }

  private buildComposer() {
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const c = this.cfg;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: c.msaa, depthTexture: new THREE.DepthTexture(4, 4) });
    this.scenePass = new ScenePass(this.scene, this.camera);
    const bloom = this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.4, 1.0); bloom.enabled = c.bloom;
    const bq = (bloom as unknown as { _fsQuad: FullScreenQuad })._fsQuad, draw = bq.render.bind(bq); bq.render = (r) => { if (bq.material !== bloom.blendMaterial) draw(r); };
    this.grade = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(GradeShader.uniforms), vertexShader: GradeShader.vertexShader, fragmentShader: GradeShader.fragmentShader, depthTest: false, depthWrite: false });
    this.tiltBase = !c.tilt ? 0 : this.quality === 'ultra' ? 2.6 : 1.8; this.grade.uniforms.uTilt.value = this.tiltBase; this.grade.uniforms.uFxaa.value = c.fxaa ? 1 : 0; this.grade.uniforms.uLutD.value = this.lutD; this.grade.uniforms.uLutN.value = this.lutN; this.gradeQ = new FullScreenQuad(this.grade);
  }

  setTime(t: number) {
    const cy = this.cycle, d = daylight(cy, t), th = 2 * Math.PI * (cy.enabled ? t / cy.dayLength + cy.start : 0.2);
    const s = Math.sin(th), c = Math.cos(th), dusk = 1 - Math.min(1, Math.max(0, (s - 0.05) / 0.5));
    this.timeOfDay = d; SHARED.uNight.value = 1 - d; if (this.grade) this.grade.uniforms.uNight.value = 1 - d;
    const sunUp = s >= 0, sg = sunUp ? 1 : -1;
    this.sunRaw.set(-c * 0.85 * sg, Math.abs(s), 0.42 + 0.2 * c * sg); this.sunRaw.y = Math.max(this.sunRaw.y, 0.24);
    const sunDirection = this.sunRaw.normalize();
    SHARED.sunDir.copy(sunDirection);
    const sunI = 3.4 * Math.min(1, Math.max(0, (s + 0.02) / 0.37)), moonI = 2.2 * Math.min(1, Math.max(0, (-s - 0.02) / 0.3));
    const l = this.sun.color;
    if (sunUp) { l.copy(C_DAWN).lerp(C_SUN, 1 - dusk); this.sun.intensity = sunI * (0.75 + 0.25 * (1 - dusk)); } else { l.copy(C_MOON); this.sun.intensity = moonI; }
    if (this.previousSun.distanceToSquared(sunDirection) > 0.000004 || Math.abs(this.previousSunIntensity - this.sun.intensity) > 0.05) {
      this.invalidateShadows(); this.previousSun.copy(sunDirection); this.previousSunIntensity = this.sun.intensity;
    }
    this.sun.shadow.intensity = (sunUp ? 1 : 0.7) * this.shadowDepth;
    SHARED.uSunCol.value.copy(l).multiplyScalar(this.sun.intensity / 3.4);
    const warm = d * dusk;
    this.hemi.color.copy(C_SKYN).lerp(C_SKY, d).lerp(C_SKYD, warm * 0.5); this.hemi.groundColor.copy(C_GNDN).lerp(C_GND, d);
    this.hemi.intensity = 0.85 + 0.25 * d;
    const fc = this.tmpC.copy(C_FOGN).lerp(C_FOG, d).lerp(C_FOGD, warm * 0.45);
    (this.scene.background as THREE.Color).copy(fc);
    const f = this.scene.fog as THREE.FogExp2 | null; if (f) { f.color.copy(fc); f.density = 0.0004 + 0.0007 * (1 - d) + 0.0003 * warm; }
    this.renderer.toneMappingExposure = 1 + 0.55 * (1 - d) + 0.2 * warm;
  }

  resize() {
    const w = innerWidth, h = innerHeight; if (this.scenePass) this.scenePass.inkPx = 1.7 * this.ratio;
    this.canvas.style.width = '100%'; this.canvas.style.height = '100%';
    const W = Math.floor(w * this.ratio), H = Math.floor(h * this.ratio);
    // whole pixels instead of setPixelRatio: three floors the canvas but rounds the viewport, which blurs the image at fractional sizes
    this.renderer.setSize(W, H, false); this.rt?.setSize(W, H); if (this.rt) this.scenePass?.setSize(this.renderer, this.rt, W, H); this.bloom?.setSize(Math.round(w * this.ratio / 2), Math.round(h * this.ratio / 2)); this.ft.length = 0;
    if (this.grade) { const u = this.grade.uniforms; u.uRes.value.set(w * this.ratio, h * this.ratio); u.uInvR.value = 1 / this.ratio; u.uSharp.value = Math.min(0.5, Math.max(0, (devicePixelRatio / this.ratio - 1) * 0.9)); }
  }

  updateCamera(dt: number, groundY: number) {
    this.yaw += (this.yawGoal - this.yaw) * Math.min(1, dt * 8); this.zoom += (this.zoomGoal - this.zoom) * Math.min(1, dt * 10); if (this.scenePass) this.scenePass.edgeUniforms.uK.value = Math.max(1, this.zoom / 60); if (this.grade) { const k = Math.min(1, Math.max(0, (this.zoom - 26) / 54)); this.grade.uniforms.uTilt.value = this.tiltBase * (0.2 + 0.8 * k * k * (3 - 2 * k)); }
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
    if (sh.right !== half) this.invalidateShadows();
    sh.left = -half; sh.right = half; sh.top = half; sh.bottom = -half; sh.near = 10; sh.far = 700; sh.updateProjectionMatrix();
    const q = (2 * half) / this.sun.shadow.mapSize.x;
    const gx = Math.round(this.target.x / q) * q, gz = Math.round(this.target.z / q) * q;
    const previousX = this.sun.target.position.x, previousZ = this.sun.target.position.z;
    this.sun.position.set(gx, groundY, gz).addScaledVector(SHARED.sunDir, 350); this.sun.target.position.set(gx, groundY, gz);
    if (Math.abs(previousX - gx) > 0.01 || Math.abs(previousZ - gz) > 0.01) this.invalidateShadows();
    this.sun.updateMatrixWorld(); this.sun.target.updateMatrixWorld();
  }

  private trimF = 0; private trimL: TrimAttr[] = []; private trimG = new WeakMap<THREE.BufferGeometry, { f: number; list: TrimAttr[] }>(); private hid: THREE.Object3D[] = []; private trimR = new WeakMap<THREE.BufferAttribute, { start: number; count: number }>();
  private trimUploads() {
    const f = ++this.trimF, L = this.trimL; let len = 0;
    const add = (a: TrimAttr | null | undefined, n: number) => { if (!a) return; if (a.trimF !== f) { a.trimF = f; a.trimN = n; L[len++] = a; } else if (n > a.trimN!) a.trimN = n; };
    for (const m of this.instances) {
      if (m.count === 0 && m.visible) this.hideForFrame(m);
      add(m.instanceMatrix, m.count); add(m.instanceColor, m.count);
      let entry = this.trimG.get(m.geometry);
      if (!entry || f - entry.f > 240) {
        const at = m.geometry.attributes, list: TrimAttr[] = [];
        for (const k in at) if ((at[k] as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) list.push(at[k] as TrimAttr);
        this.trimG.set(m.geometry, entry = { f, list });
      }
      for (const a of entry.list) add(a, m.count);
    }
    for (let i = 0; i < len; i++) {
      const a = L[i], n = a.trimN!, own = this.trimR.get(a), rs = a.updateRanges;
      const ownedElsewhere = rs.length > 0 && !(rs.length === 1 && rs[0] === own);
      if (ownedElsewhere) continue;
      const r = own ?? { start: 0, count: 0 }; r.count = Math.max(1, n) * a.itemSize; if (!rs.length) rs.push(r); if (!own) this.trimR.set(a, r);
    }
    if (L.length > len) L.length = len;
  }

  private hideForFrame(m: THREE.Object3D) { m.visible = false; this.hid.push(m); }

  private applyPendingResize() { if (this.resizePending) { this.resizePending = false; this.resize(); } }

  private frameN = 0; private resizePending = false;
  render(frameMs: number, now: number) {
    this.applyPendingResize();
    const shadowFrame = (this.frameN++ % 3) === 0;
    this.renderer.shadowMap.needsUpdate = this.shadowOn && this.shadowDirty && shadowFrame;
    if (this.renderer.shadowMap.needsUpdate) this.shadowDirty = false;
    const r = this.renderer, rt = this.rt, g = this.grade;
    if (!rt || !g || !this.scenePass || !this.gradeQ) { r.render(this.scene, this.camera); return; }
    this.trimUploads(); binLights(); this.clouds.render(r); this.scenePass.render(r, rt);
    const bl = !!this.bloom?.enabled; if (bl) this.bloom!.render(r, rt, rt, 0, false);
    this.updateHeat(g, performance.now() / 1000); g.uniforms.tDiffuse.value = rt.texture; g.uniforms.tBloom.value = bl ? this.bloom!.renderTargetsHorizontal[0].texture : null; g.uniforms.uBloom.value = bl ? 1 : 0;
    r.setRenderTarget(null); this.gradeQ.render(r);
    for (const o of this.hid) o.visible = true; this.hid.length = 0;
    if (frameMs < 80) this.ft.push(frameMs); if (this.ft.length > 40) this.ft.shift();
    if (this.autoScale && now - this.lastAdapt > 1200 && this.ft.length >= 30) {
      this.lastAdapt = now; const avg = this.ft.reduce((a, b) => a + b, 0) / this.ft.length;
      let r = this.ratio;
      if (avg > 21 && r > 0.55) r = Math.max(0.55, r * 0.88); else if (avg < 13.5 && r < this.targetRatio) r = Math.min(this.targetRatio, r * 1.15);
      if (Math.abs(r - this.ratio) > 0.01) { this.ratio = r; this.resizePending = true; }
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
