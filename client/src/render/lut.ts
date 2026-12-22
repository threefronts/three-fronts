import * as THREE from 'three';

const N = 32;
type V3 = [number, number, number];
// ASC CDL (slope/offset/power) per channel, then saturation split by luminance so bright, saturated lights (fire, tracers) keep their colour
export type Look = { slope: V3; offset: V3; power: V3; satLo: number; satHi: number };

export const LOOKS: Record<string, Look> = {
  temperate: { slope: [1.03, 1.02, 0.97], offset: [-0.004, 0.0, 0.012], power: [1.0, 0.98, 1.02], satLo: 1.0, satHi: 1.06 },
  desert: { slope: [1.05, 1.0, 0.93], offset: [-0.01, 0.002, 0.025], power: [0.98, 1.0, 1.06], satLo: 0.92, satHi: 1.05 },
  urban: { slope: [0.98, 1.01, 1.04], offset: [0.0, 0.006, 0.018], power: [1.04, 1.0, 0.98], satLo: 0.8, satHi: 0.92 },
  night: { slope: [1.0, 1.04, 1.12], offset: [0.0, 0.006, 0.02], power: [1.0, 0.98, 0.94], satLo: 0.95, satHi: 1.1 },
};

export function makeLut(k: Look) {
  const d = new Uint8Array(N * N * N * 4);
  for (let b = 0, o = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++, o += 4) {
    const c = [r, g, b].map((v, i) => Math.max(0, (v / (N - 1)) * k.slope[i] + k.offset[i]) ** k.power[i]);
    const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], s = k.satLo + (k.satHi - k.satLo) * Math.min(1, l * 1.4);
    for (let i = 0; i < 3; i++) d[o + i] = Math.round(Math.min(1, Math.max(0, l + (c[i] - l) * s)) * 255);
    d[o + 3] = 255;
  }
  const t = new THREE.Data3DTexture(d, N, N, N);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

export const LUT_GLSL = `uniform highp sampler3D uLutD, uLutN; uniform float uLutK;
vec3 lut(vec3 c, float night){ vec3 u = clamp(c, 0.0, 1.0) * ${((N - 1) / N).toFixed(5)} + ${(0.5 / N).toFixed(5)};
  return mix(c, mix(texture(uLutD, u).rgb, texture(uLutN, u).rgb, night), uLutK); }`;
