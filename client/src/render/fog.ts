import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

export const FOG = {
  uFogTex: { value: null as THREE.Texture | null }, uFogOn: { value: 0 }, uFogInv: { value: 1 / 256 },
  tex: null as THREE.DataTexture | null, disabled: false, cur: new Float32Array(0), tgt: new Uint8Array(0),
  active: [] as number[], activeFlags: new Uint8Array(0), n: 0, ver: -1, settle: 0,
  sample(x: number, z: number) {
    if (!FOG.uFogOn.value || !FOG.n) return 1;
    const i = Math.min(FOG.n - 1, Math.max(0, (x * FOG.uFogInv.value * FOG.n) | 0)), j = Math.min(FOG.n - 1, Math.max(0, (z * FOG.uFogInv.value * FOG.n) | 0));
    return FOG.cur[j * FOG.n + i] / 255;
  },
};

export function updateFog(fog: Uint8Array, n: number, version: number, size: number, dt: number) {
  FOG.uFogInv.value = 1 / size;
  if (!fog.length || !n || FOG.disabled) { FOG.uFogOn.value = 0; return; }
  if (!FOG.tex || FOG.n !== n) {
    FOG.n = n; FOG.cur = new Float32Array(n * n); FOG.tgt = new Uint8Array(n * n);
    FOG.active = []; FOG.activeFlags = new Uint8Array(n * n);
    FOG.tex = new THREE.DataTexture(new Uint8Array(n * n), n, n, THREE.RedFormat, THREE.UnsignedByteType);
    FOG.tex.magFilter = FOG.tex.minFilter = THREE.LinearFilter; FOG.tex.generateMipmaps = false;
    FOG.uFogTex.value = FOG.tex; FOG.ver = -1;
  }
  const first = FOG.ver < 0, cur = FOG.cur, tgt = FOG.tgt;
  if (version !== FOG.ver) {
    FOG.ver = version;
    for (let i = 0; i < fog.length; i++) {
      const next = fog[i] === 2 ? 255 : fog[i] === 1 ? 128 : 0;
      if (next === tgt[i]) continue;
      tgt[i] = next;
      if (cur[i] !== next && !FOG.activeFlags[i]) {
        FOG.activeFlags[i] = 1;
        FOG.active.push(i);
      }
    }
    FOG.settle = FOG.active.length ? 1 : 0;
  }
  FOG.uFogOn.value = 1;
  if (!FOG.settle) return;
  const k = first ? 1 : Math.min(1, dt * 5), out = FOG.tex.image.data as Uint8Array;
  let movingCount = 0, uploaded = false;
  for (let a = 0; a < FOG.active.length; a++) {
    const i = FOG.active[a];
    const d = tgt[i] - cur[i];
    if (d > 0.5 || d < -0.5) cur[i] += d * k; else cur[i] = tgt[i];
    const pixel = cur[i] | 0;
    if (out[i] !== pixel) { out[i] = pixel; uploaded = true; }
    if (cur[i] === tgt[i]) FOG.activeFlags[i] = 0;
    else FOG.active[movingCount++] = i;
  }
  FOG.active.length = movingCount;
  // updateRanges assumes RGBA (componentStride 4) and would corrupt this R8 texture
  if (uploaded) FOG.tex.needsUpdate = true;
  FOG.settle = movingCount ? 1 : 0;
}

export const FOG_GLSL = /* glsl */ `
uniform sampler2D uFogTex; uniform float uFogOn, uFogInv;
float fogVis(vec2 xz){
  if (uFogOn < 0.5) return 1.0;
  vec2 uv = xz * uFogInv; float o = uFogInv * 3.0;
  return (texture2D(uFogTex, uv).r * 2.0 + texture2D(uFogTex, uv + vec2(o, 0.0)).r + texture2D(uFogTex, uv - vec2(o, 0.0)).r + texture2D(uFogTex, uv + vec2(0.0, o)).r + texture2D(uFogTex, uv - vec2(0.0, o)).r) / 6.0;
}
vec3 applyFogOfWar(vec3 c, float v){
  if (v > 0.995) return c;
  float l = dot(c, vec3(0.299,0.587,0.114));
  vec3 ex = mix(vec3(l) * vec3(0.86,0.92,1.04), c, 0.35) * 0.55, un = vec3(0.05,0.06,0.09) + vec3(l) * 0.1;
  vec3 r = v > 0.5 ? mix(ex, c, smoothstep(0.55, 0.92, v)) : mix(un, ex, smoothstep(0.2, 0.27, v));
  float ink = smoothstep(0.15, 0.2, v) * (1.0 - smoothstep(0.27, 0.33, v));
  return mix(r, vec3(0.015,0.015,0.025), ink * 0.85);
}`;

export function fogShader(s: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }) {
  s.uniforms.uFogTex = FOG.uFogTex; s.uniforms.uFogOn = FOG.uFogOn; s.uniforms.uFogInv = FOG.uFogInv; s.uniforms.uCloud = CLOUD.uCloud; s.uniforms.uCloudTex = CLOUD.uCloudTex; Object.assign(s.uniforms, LIGHTS);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFogWP;')
    .replace('#include <project_vertex>', `#include <project_vertex>
      #ifdef USE_INSTANCING
        vFogWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
      #else
        vFogWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #endif`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFogWP;\n${FOG_GLSL}\n${FLASH_GLSL}\n${SPOT_GLSL}\n${CLOUD_GLSL}`)
    .replace('#include <lights_fragment_maps>', '{ float cs = cloudShade(vFogWP); reflectedLight.directDiffuse *= cs; reflectedLight.directSpecular *= cs; }\n#include <lights_fragment_maps>')
    .replace('#include <tonemapping_fragment>', 'uint near = lightsAt(vFogWP.xz); if (near != 0u) { vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz), fl = flashAt(vFogWP, wn, near); gl_FragColor.rgb += fl / max(1.0, max(fl.r, max(fl.g, fl.b))) * (0.12 + gl_FragColor.rgb * 1.6);  gl_FragColor.rgb += spotAt(vFogWP, wn, near) * (0.03 + diffuseColor.rgb * 1.8); }\n{ float rim = 1.0 - abs(dot(normal / max(length(normal), 1e-3), normalize(vViewPosition + 1e-5))); gl_FragColor.rgb *= 1.0 + 0.4 * rim * rim * rim; }\ngl_FragColor.rgb = applyFogOfWar(gl_FragColor.rgb, fogVis(vFogWP.xz));\n#include <tonemapping_fragment>');
}

export function withFog<T extends THREE.Material>(m: T): T {
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { prev.call(m, s, r); fogShader(s); };
  m.customProgramCacheKey = () => key + '|fow';
  return m;
}
(globalThis as { __fog?: typeof FOG }).__fog = FOG;

// fixed-size arrays: a varying light count would recompile the shader
// slots [0, HELD) are held each frame (fires); the rest are decaying flashes
const FLASH_SLOTS = 20, HELD = 8;
const slots = (n: number) => Array.from({ length: n }, () => new THREE.Vector4());
export const FLASH = {
  pos: slots(FLASH_SLOTS), col: slots(FLASH_SLOTS),
  push(x: number, y: number, z: number, r: number, col: [number, number, number], k: number) {
    const C = FLASH.col, lum = (c: THREE.Vector4) => c.w * Math.max(c.x, c.y, c.z); let i = HELD;
    for (let j = HELD + 1; j < FLASH_SLOTS; j++) if (lum(C[j]) < lum(C[i])) i = j;
    FLASH.pos[i].set(x, y, z, r); FLASH.col[i].set(col[0] * k, col[1] * k, col[2] * k, 1);
  },
  decay(dt: number) { const f = Math.exp(-dt * 9); for (let i = HELD; i < FLASH_SLOTS; i++) { const c = FLASH.col[i]; if (c.w > 0.01) c.multiplyScalar(f); } },
  hold(j: number, x: number, y: number, z: number, r: number, col: [number, number, number], k: number) {
    if (j >= HELD) return;
    FLASH.pos[j].set(x, y, z, r); FLASH.col[j].set(col[0] * k, col[1] * k, col[2] * k, 1);
  },
  release(from: number) { for (let i = from; i < HELD; i++) FLASH.col[i].set(0, 0, 0, 0); },
};
// Headlights/searchlights nearest the camera: P = origin + range, D = direction + intensity (0 = off).
export const SPOTS = 12;
export const SPOT = { pos: slots(SPOTS), dir: slots(SPOTS) };
// which lights reach each map cell, one bit per slot (flashes, then spots): looping over every slot in every fragment cost a third of the frame
const CELLS = 64, lightTex = new THREE.DataTexture(new Uint32Array(CELLS * CELLS), CELLS, CELLS, THREE.RedIntegerFormat, THREE.UnsignedIntType); lightTex.internalFormat = 'R32UI';
// position row, then colour/direction row: one upload per frame instead of 64 vectors per material
const dataTex = new THREE.DataTexture(new Float32Array((FLASH_SLOTS + SPOTS) * 8), FLASH_SLOTS + SPOTS, 2, THREE.RGBAFormat, THREE.FloatType);
export const LIGHTS = { uLights: { value: lightTex }, uLightData: { value: dataTex }, uLit: { value: true } };
export function binLights() {
  const mask = lightTex.image.data as Uint32Array, data = dataTex.image.data as Float32Array, k = CELLS * FOG.uFogInv.value, at = (v: number) => Math.min(CELLS - 1, Math.max(0, Math.floor(v * k)));
  let any = false; if (LIGHTS.uLit.value) mask.fill(0);
  const bin = (pos: THREE.Vector4[], on: THREE.Vector4[], bit: number) => pos.forEach((p, i) => {
    if (on[i].w < 0.01) return;
    any = true; p.toArray(data, (bit + i) * 4); on[i].toArray(data, (FLASH_SLOTS + SPOTS + bit + i) * 4);
    for (let z = at(p.z - p.w); z <= at(p.z + p.w); z++) for (let x = at(p.x - p.w); x <= at(p.x + p.w); x++) mask[z * CELLS + x] |= 1 << (bit + i);
  });
  bin(FLASH.pos, FLASH.col, 0); bin(SPOT.pos, SPOT.dir, FLASH_SLOTS);
  if (any) lightTex.needsUpdate = dataTex.needsUpdate = true;
  LIGHTS.uLit.value = any;
}
const SPOT_GLSL = `vec3 spotAt(vec3 p, vec3 n, uint near){ float s = 0.0; for (int i = ${FLASH_SLOTS}; i < ${FLASH_SLOTS + SPOTS}; i++) { if ((near >> i & 1u) == 0u) continue; vec4 l = texelFetch(uLightData, ivec2(i, 0), 0), d = texelFetch(uLightData, ivec2(i, 1), 0);
  vec3 v = p - l.xyz; if (dot(v, v) >= l.w * l.w) continue; float r = length(v); vec3 L = v / max(r, 1e-3); float a = max(0.0, 1.0 - r / l.w);
  s += d.w * smoothstep(0.84, 0.96, dot(L, d.xyz)) * a * a * clamp(-dot(n, L) * 1.6 + 0.04, 0.0, 1.0); } return vec3(1.0, 0.93, 0.78) * s; }`;
export const CLOUD = { uCloud: { value: new THREE.Vector4(0, 0, 0.45, 0.47) }, uCloudTex: { value: null as THREE.Texture | null } };
const CLOUD_GLSL = `uniform vec4 uCloud; uniform sampler2D uCloudTex;
float cloudShade(vec3 p){ return 1.0 - uCloud.z * smoothstep(uCloud.w - 0.06, uCloud.w + 0.06, texture2D(uCloudTex, p.xz * uFogInv).r); }`;
// one value-noise map per frame over the whole map instead of 12 sin hashes in every lit fragment; its smallest lattice (14 units) spans many texels
export class CloudMap {
  private rt = new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false });
  private quad = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uCloud: CLOUD.uCloud, uFogInv: FOG.uFogInv }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `varying vec2 vUv; uniform vec4 uCloud; uniform float uFogInv;
float cH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f); return mix(mix(cH(i), cH(i + vec2(1, 0)), f.x), mix(cH(i + vec2(0, 1)), cH(i + vec2(1, 1)), f.x), f.y); }
void main(){ vec2 q = (vUv / uFogInv + uCloud.xy) * 0.016; gl_FragColor = vec4(0.55*cN(q) + 0.3*cN(q*2.1 + 5.2) + 0.15*cN(q*4.3 + 1.7), 0.0, 0.0, 1.0); }` }));
  render(r: THREE.WebGLRenderer) { CLOUD.uCloudTex.value = this.rt.texture; r.setRenderTarget(this.rt); this.quad.render(r); }
}
// constant loop bounds: ANGLE guards loops it cannot prove finite with a volatile, which slowed every fragment of the shader, lit or not
export const FLASH_GLSL = `uniform highp sampler2D uLightData; uniform highp usampler2D uLights; uniform bool uLit;
uint lightsAt(vec2 xz){ return !uLit ? 0u : texelFetch(uLights, clamp(ivec2(xz * uFogInv * ${CELLS}.0), 0, ${CELLS - 1}), 0).r; }
vec3 flashAt(vec3 p, vec3 n, uint near){ vec3 s = vec3(0.0); for (int i = 0; i < ${FLASH_SLOTS}; i++) { if ((near >> i & 1u) == 0u) continue; vec4 l = texelFetch(uLightData, ivec2(i, 0), 0); vec3 v = l.xyz - p; if (dot(v, v) >= l.w * l.w) continue; float d = length(v) / l.w, a = max(0.0, 1.0 - d);
  s += texelFetch(uLightData, ivec2(i, 1), 0).rgb * a * a * (dot(n, n) < 0.5 ? 1.0 : 0.2 + 0.8 * clamp((dot(n, v / max(length(v), 1e-3)) + 0.3) / 1.3, 0.0, 1.0)); } return s; }
vec3 flashAt(vec3 p){ return flashAt(p, vec3(0.0), lightsAt(p.xz)); }`;
