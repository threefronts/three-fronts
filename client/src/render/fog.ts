import * as THREE from 'three';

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
  s.uniforms.uFogTex = FOG.uFogTex; s.uniforms.uFogOn = FOG.uFogOn; s.uniforms.uFogInv = FOG.uFogInv; s.uniforms.uFlP = FLASH.uP; s.uniforms.uFlC = FLASH.uC; s.uniforms.uCloud = CLOUD.uCloud; s.uniforms.uSpP = SPOT.uP; s.uniforms.uSpD = SPOT.uD;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFogWP;')
    .replace('#include <project_vertex>', `#include <project_vertex>
      #ifdef USE_INSTANCING
        vFogWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
      #else
        vFogWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #endif`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFogWP;\n${FOG_GLSL}\n${FLASH_GLSL}\n${SPOT_GLSL}\n${CLOUD_GLSL}`)
    .replace('#include <lights_fragment_maps>', '{ float cs = cloudShade(vFogWP); reflectedLight.directDiffuse *= cs; reflectedLight.directSpecular *= cs; }\n#include <lights_fragment_maps>')
    .replace('#include <tonemapping_fragment>', '{ vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz), fl = flashAt(vFogWP, wn); gl_FragColor.rgb += fl / max(1.0, max(fl.r, max(fl.g, fl.b))) * (0.12 + gl_FragColor.rgb * 1.6);  gl_FragColor.rgb += spotAt(vFogWP, wn) * (0.03 + diffuseColor.rgb * 1.8); }\ngl_FragColor.rgb *= 1.0 + 0.4 * pow(1.0 - abs(dot(normal / max(length(normal), 1e-3), normalize(vViewPosition + 1e-5))), 3.0);\ngl_FragColor.rgb = applyFogOfWar(gl_FragColor.rgb, fogVis(vFogWP.xz));\n#include <tonemapping_fragment>');
}

export function withFog<T extends THREE.Material>(m: T): T {
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { prev.call(m, s, r); fogShader(s); };
  m.customProgramCacheKey = () => key + '|fow';
  return m;
}
(globalThis as { __fog?: typeof FOG }).__fog = FOG;

// fixed-size arrays: a varying light count would recompile the shader
// slots [0, PULSE) are decaying flashes; the rest are held each frame (fires)
const FLASH_SLOTS = 20, PULSE = 12;
export const FLASH = {
  uP: { value: Array.from({ length: FLASH_SLOTS }, () => new THREE.Vector4(0, -1e4, 0, 1)) }, uC: { value: Array.from({ length: FLASH_SLOTS }, () => new THREE.Vector4()) },
  push(x: number, y: number, z: number, r: number, col: [number, number, number], k: number) {
    const C = FLASH.uC.value, lum = (c: THREE.Vector4) => c.w * Math.max(c.x, c.y, c.z); let i = 0;
    for (let j = 1; j < PULSE; j++) if (lum(C[j]) < lum(C[i])) i = j;
    FLASH.uP.value[i].set(x, y, z, r); FLASH.uC.value[i].set(col[0] * k, col[1] * k, col[2] * k, 1);
  },
  decay(dt: number) { const f = Math.exp(-dt * 9); for (let i = 0; i < PULSE; i++) { const c = FLASH.uC.value[i]; if (c.w > 0.01) c.multiplyScalar(f); } },
  hold(j: number, x: number, y: number, z: number, r: number, col: [number, number, number], k: number) {
    if (j >= FLASH_SLOTS - PULSE) return;
    FLASH.uP.value[PULSE + j].set(x, y, z, r); FLASH.uC.value[PULSE + j].set(col[0] * k, col[1] * k, col[2] * k, 1);
  },
  release(from: number) { for (let i = PULSE + from; i < FLASH_SLOTS; i++) FLASH.uC.value[i].set(0, 0, 0, 0); },
};
// Headlights/searchlights nearest the camera: P = origin + range, D = direction + intensity (0 = off).
export const SPOTS = 12;
export const SPOT = {
  uP: { value: Array.from({ length: SPOTS }, () => new THREE.Vector4(0, -1e4, 0, 1)) }, uD: { value: Array.from({ length: SPOTS }, () => new THREE.Vector4()) },
};
const SPOT_GLSL = `uniform vec4 uSpP[${SPOTS}]; uniform vec4 uSpD[${SPOTS}];
vec3 spotAt(vec3 p, vec3 n){ float s = 0.0; for (int i = 0; i < ${SPOTS}; i++) { vec4 d = uSpD[i]; if (d.w <= 0.0) continue; vec4 l = uSpP[i];
  vec3 v = p - l.xyz; float r = length(v); vec3 L = v / max(r, 1e-3); float a = max(0.0, 1.0 - r / l.w);
  s += d.w * smoothstep(0.84, 0.96, dot(L, d.xyz)) * a * a * clamp(-dot(n, L) * 1.6 + 0.04, 0.0, 1.0); } return vec3(1.0, 0.93, 0.78) * s; }`;
export const CLOUD = { uCloud: { value: new THREE.Vector4(0, 0, 0.45, 0.47) } };
const CLOUD_GLSL = `uniform vec4 uCloud;
float cH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f); return mix(mix(cH(i), cH(i + vec2(1, 0)), f.x), mix(cH(i + vec2(0, 1)), cH(i + vec2(1, 1)), f.x), f.y); }
float cloudShade(vec3 p){ vec2 q = (p.xz + uCloud.xy) * 0.016; float n = 0.55*cN(q) + 0.3*cN(q*2.1 + 5.2) + 0.15*cN(q*4.3 + 1.7);
  return 1.0 - uCloud.z * smoothstep(uCloud.w - 0.06, uCloud.w + 0.06, n); }`;
export const FLASH_GLSL = `uniform vec4 uFlP[${FLASH_SLOTS}]; uniform vec4 uFlC[${FLASH_SLOTS}];
vec3 flashAt(vec3 p, vec3 n){ vec3 s = vec3(0.0); for (int i = 0; i < ${FLASH_SLOTS}; i++) { if (uFlC[i].w < 0.01) continue; vec4 l = uFlP[i]; vec3 v = l.xyz - p; float d = length(v) / l.w, a = max(0.0, 1.0 - d);
  s += uFlC[i].rgb * a * a * (dot(n, n) < 0.5 ? 1.0 : 0.2 + 0.8 * clamp((dot(n, v / max(length(v), 1e-3)) + 0.3) / 1.3, 0.0, 1.0)); } return s; }
vec3 flashAt(vec3 p){ return flashAt(p, vec3(0.0)); }`;
