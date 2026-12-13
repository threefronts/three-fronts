import * as THREE from 'three';

export const FOG = {
  uFogTex: { value: null as THREE.Texture | null }, uFogOn: { value: 0 }, uFogInv: { value: 1 / 256 },
  tex: null as THREE.DataTexture | null, disabled: false, cur: new Float32Array(0), tgt: new Uint8Array(0),
  active: [] as number[], activeFlags: new Uint8Array(0), rowMin: new Int32Array(0), rowMax: new Int32Array(0), n: 0, ver: -1, settle: 0,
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
    FOG.active = []; FOG.activeFlags = new Uint8Array(n * n); FOG.rowMin = new Int32Array(n).fill(n); FOG.rowMax = new Int32Array(n).fill(-1);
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
  FOG.rowMin.fill(n); FOG.rowMax.fill(-1);
  for (let a = 0; a < FOG.active.length; a++) {
    const i = FOG.active[a];
    const d = tgt[i] - cur[i];
    if (d > 0.5 || d < -0.5) cur[i] += d * k; else cur[i] = tgt[i];
    const pixel = cur[i] | 0;
    if (out[i] !== pixel) {
      out[i] = pixel; uploaded = true;
      const row = i / n | 0, column = i - row * n;
      FOG.rowMin[row] = Math.min(FOG.rowMin[row], column); FOG.rowMax[row] = Math.max(FOG.rowMax[row], column);
    }
    if (cur[i] === tgt[i]) FOG.activeFlags[i] = 0;
    else FOG.active[movingCount++] = i;
  }
  FOG.active.length = movingCount;
  if (uploaded) {
    FOG.tex.clearUpdateRanges();
    for (let row = 0; row < n; row++) if (FOG.rowMax[row] >= 0) FOG.tex.addUpdateRange(row * n + FOG.rowMin[row], FOG.rowMax[row] - FOG.rowMin[row] + 1);
    FOG.tex.needsUpdate = true;
  }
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
  s.uniforms.uFogTex = FOG.uFogTex; s.uniforms.uFogOn = FOG.uFogOn; s.uniforms.uFogInv = FOG.uFogInv; s.uniforms.uFlP = FLASH.uP; s.uniforms.uFlC = FLASH.uC;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFogWP;')
    .replace('#include <project_vertex>', `#include <project_vertex>
      #ifdef USE_INSTANCING
        vFogWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
      #else
        vFogWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #endif`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFogWP;\n${FOG_GLSL}\n${FLASH_GLSL}`)
    .replace('#include <tonemapping_fragment>', '{ vec3 fl = flashAt(vFogWP); gl_FragColor.rgb += fl / max(1.0, max(fl.r, max(fl.g, fl.b))) * (0.12 + gl_FragColor.rgb * 1.6); }\ngl_FragColor.rgb *= 1.0 + 0.4 * pow(1.0 - abs(dot(normal / max(length(normal), 1e-3), normalize(vViewPosition + 1e-5))), 3.0);\ngl_FragColor.rgb = applyFogOfWar(gl_FragColor.rgb, fogVis(vFogWP.xz));\n#include <tonemapping_fragment>');
}

export function withFog<T extends THREE.Material>(m: T): T {
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { prev.call(m, s, r); fogShader(s); };
  m.customProgramCacheKey = () => key + '|fow';
  return m;
}
(globalThis as { __fog?: typeof FOG }).__fog = FOG;

// Pooled fake point lights (explosions, muzzle blasts): fixed-size uniform arrays so the light count never triggers a shader recompile.
const NF = 8;
export const FLASH = {
  uP: { value: Array.from({ length: NF }, () => new THREE.Vector4(0, -1e4, 0, 1)) }, uC: { value: Array.from({ length: NF }, () => new THREE.Vector4()) }, i: 0,
  push(x: number, y: number, z: number, r: number, col: [number, number, number], k: number) {
    const i = FLASH.i = (FLASH.i + 1) % NF; FLASH.uP.value[i].set(x, y, z, r); FLASH.uC.value[i].set(col[0] * k, col[1] * k, col[2] * k, 1);
  },
  decay(dt: number) { const f = Math.exp(-dt * 9); for (const c of FLASH.uC.value) if (c.w > 0.01) c.multiplyScalar(f); },
};
const FLASH_GLSL = `uniform vec4 uFlP[${NF}]; uniform vec4 uFlC[${NF}];
vec3 flashAt(vec3 p){ vec3 s = vec3(0.0); for (int i = 0; i < ${NF}; i++) { vec4 l = uFlP[i]; float d = length(p - l.xyz) / l.w; s += uFlC[i].rgb * max(0.0, 1.0 - d) * max(0.0, 1.0 - d); } return s; }`;
