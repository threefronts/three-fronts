import * as THREE from 'three';
import { FOG, FOG_GLSL } from './fog';

export const SHARED = {
  noise: null as THREE.Texture | null,
  terrain: null as THREE.DataTexture | null,
  sunDir: new THREE.Vector3(-0.5, 0.8, 0.35).normalize(),
  uNight: { value: 0 },
  uSunCol: { value: new THREE.Color(1, 0.9, 0.75) },
  uWind: { value: new THREE.Vector3(0.55, 0, 0.3) },
  water: 2.4,
};

const TERR_FETCH = /* glsl */ `
uniform highp sampler2D uTerrain; uniform float uMax;
float tH(ivec2 p){ return texelFetch(uTerrain, clamp(p, ivec2(0), ivec2(int(uMax))), 0).r; }
`;

export const BIOMES: Record<string, number> = { temperate: 0, desert: 1, urban: 2 };

export function terrainMaterial(noise: THREE.Texture, tex: THREE.DataTexture, water: number, size: number, biome: string, road: THREE.Texture, light: THREE.Texture, detail: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0 });
  // a define, not a uniform: the compiler drops the other biomes' branches
  m.defines = { BIOME: BIOMES[biome] ?? 0, ...(tex.magFilter === THREE.LinearFilter && { TERR_LINEAR: '' }) };
  m.onBeforeCompile = (s) => {
    s.uniforms.uRoad = { value: road }; s.uniforms.uLamp = { value: light }; s.uniforms.uNight = SHARED.uNight; s.uniforms.uTerrain = { value: tex }; s.uniforms.uNoise = { value: noise }; s.uniforms.uDetail = { value: detail }; s.uniforms.uWater = { value: water }; s.uniforms.uMax = { value: size }; s.uniforms.uWind = SHARED.uWind; s.uniforms.uSun = { value: SHARED.sunDir };
    (m as any).userData.shader = s;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${TERR_FETCH}\nvarying vec2 vXZ; varying vec3 vWN; varying float vH, vBump;`)
      .replace('#include <beginnormal_vertex>', `
        vec2 at = position.xz + modelMatrix[3].xz; ivec2 tc = ivec2(at + 0.5);
        float hC = tH(tc);
        vec3 objectNormal = normalize(vec3(tH(tc-ivec2(1,0)) - tH(tc+ivec2(1,0)), 2.0, tH(tc-ivec2(0,1)) - tH(tc+ivec2(0,1))));
        vBump = hC - (tH(tc+ivec2(2,0)) + tH(tc-ivec2(2,0)) + tH(tc+ivec2(0,2)) + tH(tc-ivec2(0,2)))*0.25;
        vXZ = at; vWN = objectNormal; vH = hC;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, hC, position.z);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        ${TERR_FETCH}
        uniform sampler2D uNoise, uRoad, uLamp, uDetail; uniform float uWater, uNight; const int uBiome = BIOME; uniform vec3 uWind, uSun; varying vec2 vXZ; varying vec3 vWN; varying float vH, vBump;
        float gPave = 0.0, gWetR = 0.0, gDirt = 0.0, gSand = 0.0, gInk = 0.0, gRough = 0.94, gRock = 0.0; vec2 gFacet = vec2(0.0); vec3 gLampC = vec3(0.0), gInkT = vec3(0.3,0.32,0.4);
        vec3 sandRip(vec2 p){ vec2 wd = normalize(uWind.xz + 1e-4); float ph = dot(p, wd)*2.4 + texture2D(uNoise, p*0.02).r*9.0, s = 0.5 + 0.5*sin(ph);
          return vec3(pow(s, 1.6), wd*(1.92*pow(max(s, 1e-3), 0.6)*cos(ph))); }
        // ~2.5px ink line where a blend mask crosses 0.5; thinner lines shimmer as the camera moves
        float seam(float m){ float fw = fwidth(m) + 1e-4; return 1.0 - smoothstep(fw*1.0, fw*2.6, abs(m - 0.5)); }
        const mat2 DROT = mat2(0.8, -0.6, 0.6, 0.8);
        // xy: offset from the cell centre, z: gap to the next cell, w: cell id
        vec4 cells(vec2 p){ vec2 i = floor(p), f = fract(p), best = vec2(0.0); float d1 = 8.0, d2 = 8.0, id = 0.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), h = fract(sin(vec2(dot(i+g, vec2(127.1,311.7)), dot(i+g, vec2(269.5,183.3))))*43758.5453), r = g + h - f;
            float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; best = -r; id = h.x; } else if (d < d2) d2 = d; }
          return vec4(best, sqrt(d2) - sqrt(d1), id); }
        float aaLine(float d, float w){ float fw = fwidth(d) + 1e-4; return 1.0 - smoothstep(w - fw, w + fw, abs(d)); }
        #ifdef TERR_LINEAR
        vec4 terr(vec2 p){ return texture2D(uTerrain, (clamp(p, 0.0, uMax) + 0.5) / (uMax + 1.0)); }
        #else
        vec4 terr(vec2 p){ p = clamp(p, 0.0, uMax - 0.001); ivec2 i = ivec2(floor(p)); vec2 f = fract(p);
          vec4 a=texelFetch(uTerrain,i,0), b=texelFetch(uTerrain,i+ivec2(1,0),0), c=texelFetch(uTerrain,i+ivec2(0,1),0), d=texelFetch(uTerrain,i+ivec2(1,1),0);
          return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
        #endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec4 T = terr(vXZ);
          vec2 nw = texture2D(uNoise, vXZ*0.008).rg - 0.5;
          vec3 n1 = texture2D(uNoise, (vXZ + nw*28.0)*0.021).rgb, n2 = texture2D(uNoise, (vXZ + nw*10.0)*0.11).rgb, n3 = texture2D(uNoise, vXZ*0.53).rgb;
          float slope = 1.0 - clamp(normalize(vWN).y, 0.0, 1.0);
          vec4 D = texture2D(uDetail, vXZ*0.125), D2 = texture2D(uDetail, DROT*vXZ*0.081 + 0.37);
          float gd = D.r*0.6 + D2.r*0.4, dh = D.a*0.6 + D2.a*0.4;
          vec3 col; float wet = smoothstep(uWater+1.5, uWater+0.1, vH);
          float macro = texture2D(uNoise, vXZ*0.0045 + 0.37).r, macroB = texture2D(uNoise, vXZ*0.0031 + 0.81).b;
          float strata = smoothstep(0.3,0.5, fract(vH*1.25 + n2.b*1.1 + n3.g*0.4));
          vec3 rock = mix(vec3(0.12,0.115,0.11), vec3(0.22,0.21,0.19), n2.b) * (0.8 + 0.28*strata) * (0.9 + 0.2*macro);
          if (uBiome == 1) {
            float rip = sandRip(vXZ).x;
            vec3 sand = mix(vec3(0.55,0.41,0.22), vec3(0.63,0.49,0.28), smoothstep(0.4,0.6,n2.g)) * (0.95 + 0.06*rip + 0.03*n3.g) * (0.92 + 0.16*dh);
            float dune = smoothstep(-0.6, 0.9, sin(dot(vXZ, vec2(0.8, 0.6))*0.05 + macroB*7.0 + nw.x*4.0));
            sand *= mix(0.88, 1.06, dune) * mix(0.93, 1.05, macro);
            float gravel = smoothstep(0.58, 0.72, macroB + nw.y*0.3);
            sand = mix(sand, mix(vec3(0.44,0.37,0.27), vec3(0.52,0.44,0.32), n2.g), gravel*0.55);
            gDirt = 0.35;
            vec3 strata = mix(vec3(0.36,0.17,0.09), vec3(0.58,0.32,0.17), smoothstep(0.3,0.7, fract(vH*0.28 + n2.r*0.25)));
            float rockM = smoothstep(0.22,0.46, slope + (n2.r-0.5)*0.12);
            col = mix(sand, strata, rockM); gRock = rockM; gRough = 0.86;
            float oasis = smoothstep(uWater+3.0, uWater+0.9, vH) + (n2.g-0.5)*0.7 + (dh-0.5)*0.45;
            col = mix(col, vec3(0.2,0.24,0.07), smoothstep(0.2,0.34,oasis)*0.55*(1.0 - rockM));
            col = mix(col, vec3(0.1,0.21,0.045)*(0.85+0.4*n3.g), smoothstep(0.52,0.62,oasis)*(1.0 - rockM));
            float padM = smoothstep(0.2,0.4,T.a + (n3.g-0.5)*0.3 + (n2.b-0.5)*0.35);
            col = mix(col, vec3(0.36,0.27,0.15)*(0.85+0.3*n3.r), padM*0.75);
            gSand = (1.0 - rockM) * (1.0 - padM*0.8) * (1.0 - wet) * (1.0 - gravel*0.6); gInk = max(seam(rockM), seam(padM)) * 0.6; gInkT = vec3(0.6,0.45,0.3);
            col *= 1.0 + 0.11*gSand*(smoothstep(-0.15, 0.15, -dot(sandRip(vXZ).yz, normalize(uSun.xz + 1e-4)))*2.0 - 1.0)*(1.0 - smoothstep(0.1, 0.35, max(fwidth(vXZ.x), fwidth(vXZ.y))));
            col *= mix(vec3(1.0), vec3(0.92, 0.74, 0.55), uNight);
            col = mix(vec3(dot(col, vec3(0.299,0.587,0.114))), col, 0.82);
          } else if (uBiome == 2) {
            vec3 grass = mix(vec3(0.105,0.215,0.045), vec3(0.165,0.28,0.06), smoothstep(0.47,0.53,n1.r)) * (0.9 + 0.2*gd);
            col = mix(grass, vec3(0.3,0.24,0.12), smoothstep(0.62,0.78,n1.g)*0.6);
            float pv = T.a;
            col = mix(col, mix(vec3(0.12,0.25,0.05), vec3(0.16,0.3,0.065), n2.g) * (0.92 + 0.12*step(0.5, fract(vXZ.x*0.25))), smoothstep(0.06,0.1,pv)*(1.0 - smoothstep(0.17,0.25,pv)));
            float rockM = smoothstep(0.12,0.28, slope);
            vec4 RD = texture2D(uRoad, vXZ / uMax);
            float fw = max(fwidth(vXZ.x), fwidth(vXZ.y)), detail = 1.0 - smoothstep(0.25, 0.7, fw);
            vec2 tq = vXZ*0.55; vec2 tf = fract(tq) - 0.5; float tv = fract(sin(dot(floor(tq), vec2(12.9898,78.233)))*43758.5453);
            float grout = (1.0 - aaLine(tf.x, 0.47)*aaLine(tf.y, 0.47)) * detail;
            vec3 pave = vec3(0.37,0.31,0.215) * (0.95 + 0.1*tv*detail) * (1.0 - 0.14*grout);
            vec2 bf = fract(vXZ*0.2) - 0.5;
            vec3 plaza = vec3(0.3,0.235,0.165) * (0.97 + 0.06*n3.r) * (1.0 - 0.1*(1.0 - aaLine(bf.x, 0.48)*aaLine(bf.y, 0.48))*detail);
            vec3 yard = vec3(0.27,0.225,0.165) * (0.93 + 0.12*n2.r) * (1.0 - 0.12*(1.0 - aaLine(fract(vXZ.x*0.125) - 0.5, 0.485))*detail);
            float walk = smoothstep(0.2, 0.6, RD.g);
            float squareM = smoothstep(0.3,0.38,pv)*(1.0 - smoothstep(0.5,0.56,pv));
            float civic = smoothstep(0.42,0.445,pv)*(1.0 - smoothstep(0.5,0.56,pv))*(1.0 - RD.r);
            float yardM = smoothstep(0.56,0.6,pv)*(1.0 - smoothstep(0.66,0.7,pv));
            col = mix(col, pave, max(squareM, walk)); col = mix(col, yard, yardM); col = mix(col, plaza, civic);
            float pavM = max(squareM, walk);
            gInk = max(seam(pavM), seam(yardM) * (1.0 - RD.r));
            float kerb = clamp(1.0 - abs(RD.g - 0.5)*5.0, 0.0, 1.0) * (1.0 - RD.r);
            col = mix(col, vec3(0.6,0.53,0.4), kerb);
            vec3 asph = vec3(0.13,0.118,0.11) * (0.95 + 0.08*n3.g) * (1.0 - 0.07*smoothstep(0.55, 0.62, n2.b));
            col = mix(col, asph, RD.r);
            float wear = 0.85 + 0.15*smoothstep(0.3, 0.7, n3.b);
            col = mix(col, vec3(0.82,0.8,0.72)*wear, RD.b*0.92);
            col = mix(col, vec3(0.85,0.6,0.1)*wear, RD.a*0.92);
            float along = (vXZ.x + vXZ.y)*0.62, row = vH*1.15;
            vec2 bk = vec2(along + 0.5*mod(floor(row), 2.0), row), bkf = fract(bk) - 0.5;
            float bid = fract(sin(dot(floor(bk), vec2(127.1,311.7)))*43758.5453);
            vec3 quay = mix(vec3(0.27,0.21,0.14), vec3(0.42,0.34,0.22), bid) * mix(0.6, 1.0, aaLine(bkf.x, 0.44)*aaLine(bkf.y, 0.4));
            quay *= 1.0 + clamp(dot(normalize(vWN).xz, normalize(uSun.xz + 1e-4))*0.5, -0.08, 0.35);
            quay *= 1.0 + 0.7*smoothstep(0.0, 0.5, -dot(normalize(vWN).xz, normalize(uSun.xz + 1e-4)));
            col = mix(col, quay, rockM);
            col = mix(col, vec3(0.7,0.64,0.5), smoothstep(0.02, 0.06, slope)*(1.0 - smoothstep(0.1, 0.16, slope))*smoothstep(5.0, 6.0, vH)*(1.0 - RD.r));
            gPave = max(max(RD.r, pavM), yardM);
            gRough = mix(gRough, 0.86, gPave);
            gWetR = RD.r * smoothstep(0.15, 0.55, uNight) * (1.0 - 0.6*smoothstep(0.8, 1.0, uNight));
            gLampC = vec3(1.0,0.74,0.42) * texture2D(uLamp, vXZ / uMax).r;
          } else {
            vec3 grass = mix(vec3(0.105,0.215,0.045), vec3(0.165,0.28,0.06), smoothstep(0.47,0.53,n1.r)) * (0.97 + 0.06*n3.g);
            grass *= mix(vec3(0.88,0.98,0.95), vec3(1.14,1.08,0.85), smoothstep(0.3,0.7,macro)) * mix(0.94, 1.06, n2.g);
            grass *= 0.86 + 0.28*gd;
            vec3 dry = mix(vec3(0.25,0.27,0.075), vec3(0.31,0.28,0.095), smoothstep(0.4,0.6,n2.g)) * (0.93 + 0.14*D2.a);
            float dryM = smoothstep(0.5,0.66, n1.g + (vH-8.0)*0.012 + (macro-0.5)*0.5 + (dh-0.5)*0.12);
            col = mix(grass, dry, dryM*0.7);
            float rockM = smoothstep(0.22,0.4, slope + (n2.r-0.5)*0.15 + (dh-0.5)*0.12);
            col = mix(col, rock*1.3, rockM); gRock = rockM;
            float padM = smoothstep(0.24,0.34, T.a + (dh-0.5)*0.4 + (n2.b-0.5)*0.3 + (n1.g-0.5)*0.22);
            col = mix(col, vec3(0.3,0.235,0.125)*(0.9+0.2*n3.r)*(0.92 + 0.16*D.a), padM*0.7);
            gDirt = max(dryM*0.2, padM*0.85); gInk = seam(rockM);
          }
          col = mix(col, col*vec3(0.78,0.78,0.84)*(0.5 + 0.55*D.g), smoothstep(0.05,0.3,D.g)*gDirt*0.75);
          col *= 1.0 - 0.4*D.b*gDirt;
          float over = vH - uWater;
          if (uBiome == 2) {
            col = mix(col, col*vec3(0.55,0.6,0.55), smoothstep(0.9, 0.3, over + (n3.r-0.5)*0.4));
            col = mix(col, vec3(0.05,0.13,0.12), smoothstep(0.1, -0.5, over));
          } else {
            float grad = length(vWN.xz)/max(vWN.y, 0.2), reach = max(over, 0.0)/max(grad, 0.125);
            float jag = (n2.b-0.5)*0.55 + (n3.r-0.5)*0.16 + (dh-0.5)*0.5;
            float far = max(reach/4.6, over/1.45) + jag;
            float steep = smoothstep(0.2, 0.4, slope);
            float beach = (1.0 - smoothstep(0.82, 0.98, far + (D.g-0.5)*0.5)) * (1.0 - steep);
            vec3 shore = mix(vec3(0.66,0.55,0.33), vec3(0.54,0.43,0.22), smoothstep(0.25, 0.9, far)) * (0.96 + 0.08*n3.g);
            if (uBiome == 1) shore *= vec3(1.05,0.98,0.9);
            float detail = 1.0 - smoothstep(0.12, 0.45, max(fwidth(vXZ.x), fwidth(vXZ.y)));
            shore *= 1.0 + 0.06*sin(reach*3.3 + n2.r*9.0)*detail;
            shore *= 1.0 - 0.28*smoothstep(0.62, 0.74, D2.b)*detail;
            col = mix(col, col*vec3(1.18,1.06,0.7), (1.0 - smoothstep(0.95, 1.7, far))*0.65*(1.0 - float(uBiome))*(1.0 - steep));
            col = mix(col, shore, beach);
            float tide = 1.0 - smoothstep(0.09, 0.22, abs(reach - 1.9 + (n2.g-0.5)*1.6));
            col = mix(col, vec3(0.78,0.72,0.55), tide*smoothstep(0.45, 0.6, n3.b)*beach*0.55*step(over, 0.7));
            float damp = (1.0 - smoothstep(0.75, 1.05, reach + (n2.g-0.5)*0.9)) * (1.0 - smoothstep(0.3, 0.5, over)) * (1.0 - steep);
            col = mix(col, shore*vec3(0.64,0.6,0.52), damp);
            col = mix(col, shore*vec3(0.82,0.86,0.74), smoothstep(0.02, -0.12, over));
            col = mix(col, vec3(0.05,0.15,0.13), smoothstep(-0.3, -1.25, over));
            col *= mix(vec3(1.0), vec3(0.55,0.56,0.64), uNight*max(beach, damp));
            gInk *= 1.0 - beach;
            gRough = mix(mix(gRough, 0.84, beach), 0.34, damp); gRock *= 1.0 - beach;
          }
          if (uBiome != 2) {
            float dryLand = smoothstep(1.2, 2.2, over), bank = smoothstep(0.018, 0.085, slope) * dryLand;
            col *= mix(vec3(1.0), mix(vec3(0.8,0.9,0.97), vec3(1.2,1.19,1.08), smoothstep(7.0, 21.0, vH)), dryLand);
            float facing = dot(normalize(vWN).xz, normalize(uSun.xz + 1e-4));
            col *= 1.0 + clamp(facing*1.1, -0.34, 0.3) * dryLand;
            col = mix(col, col*vec3(0.84,0.76,0.66), bank*0.55);
            float rag = texture2D(uNoise, vXZ*0.047 + 0.61).g - 0.5;
            float cliff = smoothstep(0.05, 0.12, slope + (n2.r-0.5)*0.05 + rag*0.06) * dryLand;
            if (cliff > 0.001) {
              float near = 1.0 - smoothstep(0.18, 0.55, max(fwidth(vXZ.x), fwidth(vXZ.y)));
              vec2 rp = vXZ*0.36 + (n1.rg - 0.5)*0.5 + vec2(vH*0.09);
              vec4 C = cells(rp), F = cells(rp*2.3 + 7.1);
              vec3 lo = uBiome == 1 ? vec3(0.32,0.19,0.095) : vec3(0.15,0.125,0.09), hi = uBiome == 1 ? vec3(0.52,0.36,0.19) : vec3(0.33,0.28,0.19);
              vec3 rk = mix(lo, hi, C.w*0.8 + 0.1);
              rk *= mix(1.0, mix(0.55, 1.0, smoothstep(0.02, 0.16, C.z)) * mix(0.82, 1.0, smoothstep(0.02, 0.14, F.z)), near);
              rk *= 1.0 + clamp(dot(C.xy + F.xy*0.5, normalize(uSun.xz + 1e-4))*0.55, -0.28, 0.28)*near;
              rk *= 1.0 + clamp(facing*1.2, -0.38, 0.32);
              float tuft = smoothstep(0.55, 0.68, n2.g*0.65 + n3.b*0.2 + n1.g*0.15 + (1.0 - smoothstep(0.02, 0.1, C.z))*0.1);
              col = mix(col, rk, cliff*(1.0 - tuft*(uBiome == 1 ? 0.35 : 0.85)));
              gFacet = (C.xy + F.xy*0.45) * cliff * (1.0 - tuft) * near;
              gRock = max(gRock, cliff);
            }
          }
          col = mix(col, mix(vec3(0.1,0.07,0.045), vec3(0.2,0.15,0.11), n3.r), clamp(T.b*1.3,0.0,1.0));
          float sc = smoothstep(0.08,0.85, T.g + (n3.b-0.5)*0.45);
          col = mix(col, vec3(0.006,0.005,0.005), sc*0.9);
          { float fwd = max(fwidth(vXZ.x), fwidth(vXZ.y)), dt = 1.0 - smoothstep(0.12, 0.4, fwd);
            col = mix(col, col*gInkT, gInk*0.7*(1.0 - smoothstep(0.25, 0.8, fwd))*(1.0 - wet));
            col *= (1.0 + (texture2D(uNoise, vXZ * 1.7).g - 0.5) * 0.07 * dt); }
          if (uBiome != 1) col = mix(col, mix(vec3(dot(col, vec3(0.299,0.587,0.114))), col, 0.68) * 0.94, smoothstep(-0.03, 0.01, col.g - col.r) * smoothstep(1.3, 1.6, col.g / max(col.b, 0.001)));
          diffuseColor.rgb = col * clamp(1.0 + vBump*(uBiome == 2 ? 0.4 : 0.6)*(1.0 - gPave*0.7)*smoothstep(uWater, uWater+1.5, vH), 0.55, 1.35);
          gPave *= 1.0 - sc;
          gRough = mix(gRough, 0.72, gRock);
          gRough = mix(gRough, 0.38, wet*(1.0 - gRock)*(1.0 - gPave)*smoothstep(uWater+0.55, uWater+0.2, vH));
          gRough = mix(gRough, 0.96, sc);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(gRough, 0.32, gWetR);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * smoothstep(0.02, 1.0, gLampC.r) * (0.7 + 0.6*texture2D(uNoise, vXZ*0.011 + 0.2).g) * vec3(1.0, 0.62, 0.3) * uNight * 1.8;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float fw = max(fwidth(vXZ.x), fwidth(vXZ.y)), dF = 1.0 - smoothstep(0.05, 0.22, fw);
          vec3 pn = (texture2D(uNoise, vXZ*0.37).rgb - 0.5) + (texture2D(uNoise, vXZ*1.3).rgb - 0.5)*0.5;
          if (dF > 0.005) pn += ((texture2D(uNoise, vXZ*3.9).rgb - 0.5)*0.45 + (texture2D(uNoise, vXZ*11.3).rgb - 0.5)*0.25)*dF;
          vec2 dq = vXZ*0.125; pn.rg -= vec2(texture2D(uDetail, dq + vec2(0.012, 0.0)).a - texture2D(uDetail, dq - vec2(0.012, 0.0)).a, texture2D(uDetail, dq + vec2(0.0, 0.012)).a - texture2D(uDetail, dq - vec2(0.0, 0.012)).a) * 2.5;
          normal = normalize(normal + (viewMatrix * vec4(pn.r*0.12, 0.0, pn.g*0.12, 0.0)).xyz * (1.0 - 0.8*gPave));
          if (gRock > 0.01) { vec2 rk = texture2D(uNoise, vXZ*0.21).rg - 0.5 + (texture2D(uNoise, vXZ*0.57).gb - 0.5)*0.5; normal = normalize(normal + (viewMatrix * vec4(rk.x, 0.0, rk.y, 0.0)).xyz * 0.55 * gRock); }
          normal = normalize(normal + (viewMatrix * vec4(gFacet.x, 0.0, gFacet.y, 0.0)).xyz * 0.6);
          if (gSand > 0.01) { vec2 g = sandRip(vXZ).yz * 0.12 * gSand * (1.0 - smoothstep(0.1, 0.35, fw)); normal = normalize(normal - (viewMatrix * vec4(g.x, 0.0, g.y, 0.0)).xyz); } }`);
  };
  return m;
}

export function terrainDepthMaterial(tex: THREE.DataTexture, size: number) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTerrain = { value: tex }; s.uniforms.uMax = { value: size };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${TERR_FETCH}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, tH(ivec2(position.xz + modelMatrix[3].xz + 0.5)), position.z);');
  };
  return m;
}

export function waterMaterial(noise: THREE.Texture, tex: THREE.DataTexture, level: number, size: number, flow: THREE.DataTexture, flowCell: number) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uMax: { value: size }, uTerrain: { value: tex }, uFlow: { value: flow }, uCell: { value: flowCell }, uNoise: { value: noise }, uTime: { value: 0 }, uLevel: { value: level }, uNight: SHARED.uNight, uSunCol: SHARED.uSunCol, uWind: SHARED.uWind, uFogTex: FOG.uFogTex, uFogOn: FOG.uFogOn, uFogInv: FOG.uFogInv },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `
      precision highp float; uniform highp sampler2D uTerrain, uFlow; uniform sampler2D uNoise; uniform float uTime, uLevel, uMax, uNight, uCell; uniform vec3 uSunCol, uWind; varying vec3 vW;
      ${FOG_GLSL}
      vec4 bil(highp sampler2D s, vec2 p, float m){ p = clamp(p, 0.0, m - 0.001); ivec2 i = ivec2(floor(p)); vec2 f = fract(p);
        return mix(mix(texelFetch(s,i,0), texelFetch(s,i+ivec2(1,0),0), f.x), mix(texelFetch(s,i+ivec2(0,1),0), texelFetch(s,i+ivec2(1,1),0), f.x), f.y); }
      float line(float v, float w){ float fw = fwidth(v); return (1.0 - smoothstep(w, w + fw*1.5, abs(v))) * clamp(w*3.0/(fw + 1e-4), 0.0, 1.0); }
      void main(){
        vec2 p = vW.xz; float depth = uLevel - bil(uTerrain, p, uMax).r;
        if (depth <= 0.0) discard;
        float t = uTime;
        vec3 F = bil(uFlow, p/uCell, float(textureSize(uFlow, 0).x - 1)).xyz;
        float run = smoothstep(0.05, 0.6, F.z);
        vec2 wp = p + (texture2D(uNoise, p*0.031 + vec2(t*0.006, -t*0.004)).rg - 0.5)*5.0;
        float d = depth + (texture2D(uNoise, p*0.11 + t*0.012).b - 0.5)*0.16;
        vec2 gr = vec2(bil(uTerrain, p+vec2(1.5,0.0), uMax).r - bil(uTerrain, p-vec2(1.5,0.0), uMax).r, bil(uTerrain, p+vec2(0.0,1.5), uMax).r - bil(uTerrain, p-vec2(0.0,1.5), uMax).r)/3.0;
        float off = depth/max(length(gr), 0.14), sh = min(off/3.4, depth/0.7);
        float wob = texture2D(uNoise, p*0.21 + vec2(t*0.03, -t*0.022)).g - 0.5;
        vec3 col = mix(vec3(0.085,0.51,0.66), vec3(0.022,0.31,0.69), smoothstep(0.08, 0.7, d));
        col = mix(col, vec3(0.009,0.125,0.47), smoothstep(0.75, 1.7, d));
        float open = smoothstep(0.18, 0.6, depth);

        vec2 drift = uWind.xz*t*0.35;
        float pool = texture2D(uNoise, (wp - drift)*0.022).r;
        vec3 still = mix(col, col*1.35 + vec3(0.0,0.02,0.03), smoothstep(0.52, 0.58, pool)*open);
        float squig = line(texture2D(uNoise, (wp - drift*1.6)*0.075).g - 0.5, 0.012) * smoothstep(0.58, 0.68, texture2D(uNoise, p*0.047 + vec2(t*0.015, t*0.01)).b);
        still = mix(still, vec3(0.5,0.78,0.9), squig*0.8*open);

        vec2 q = vec2(F.x, F.y + (texture2D(uNoise, vec2(F.x*0.012 - t*0.05, F.y*0.03)).r - 0.5)*2.6);
        float broad = texture2D(uNoise, vec2(q.x*0.017 - t*0.085, q.y*0.11)).g;
        float thin = texture2D(uNoise, vec2(q.x*0.04 - t*0.34, q.y*0.21) + 0.37).r;
        vec3 river = mix(col, col*0.72, smoothstep(0.47, 0.4, broad)*open);
        river = mix(river, col*1.3 + vec3(0.02,0.07,0.09), smoothstep(0.56, 0.61, broad)*open);
        river = mix(river, vec3(0.62,0.84,0.93), smoothstep(0.72, 0.77, thin)*smoothstep(0.3, 0.55, broad)*open*0.75);
        col = mix(still, river, run);

        float net = line(texture2D(uNoise, wp*0.09 + vec2(t*0.02, t*0.013)).r - texture2D(uNoise, wp*0.113 - vec2(t*0.017, -t*0.02)).g, 0.018);
        col = mix(col, vec3(0.155,0.64,0.78), 1.0 - smoothstep(0.15, 1.0, sh + wob*0.35));
        col = mix(col, vec3(0.62,0.86,0.8), net * (1.0 - smoothstep(0.35, 1.0, sh)) * 0.6);

        float edge = 1.0 - smoothstep(0.3, 0.44, off + wob*0.9);
        float ph = fract(t*mix(0.14, 0.26, run));
        float ring = line(off + wob*2.0 - mix(2.3, 0.45, ph), 0.11) * smoothstep(0.0, 0.25, ph) * (1.0 - ph*0.5) * (1.0 - smoothstep(2.8, 3.4, off)) * smoothstep(0.3, 0.5, texture2D(uNoise, p*0.13 - t*0.02).b);
        float spark = smoothstep(0.76, 0.82, texture2D(uNoise, wp*0.19 + vec2(t*0.05, t*0.021)).r) * smoothstep(0.62, 0.72, texture2D(uNoise, wp*0.27 - vec2(t*0.043, t*0.06)).g);
        col += uSunCol * spark * open * 0.9;
        float foam = clamp(edge + ring*0.85, 0.0, 1.0);
        col = mix(col, vec3(0.82,0.9,0.92), foam);

        float sunL = clamp(dot(uSunCol, vec3(0.333)), 0.0, 1.0);
        col = mix(col, vec3(dot(col, vec3(0.299,0.587,0.114))), uNight*0.5);
        col *= mix(vec3(0.08,0.15,0.17), vec3(0.3) + 0.7*uSunCol/max(sunL, 0.001)*sunL, 1.0 - uNight*0.85);
        float a = mix(0.34, 0.95, smoothstep(0.0, 1.0, sh));
        a = max(a, foam*0.95);
        gl_FragColor = vec4(col, a);
        gl_FragColor.rgb = applyFogOfWar(gl_FragColor.rgb, fogVis(vW.xz));
        #include <colorspace_fragment>
      }`,
  });
}

export function applyTeamUnit(m: THREE.MeshStandardMaterial) {
  m.metalness = 0.05; m.roughness = 0.7;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aTeam; attribute float aMask; varying vec4 vTeam; varying float vMask;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvTeam = aTeam; vMask = aMask;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTeam; varying float vMask;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vTeam.rgb, vMask) * vTeam.a;');
  };
  return m;
}

const HASH = /* glsl */ `
float h11(float n){ return fract(sin(n*127.1)*43758.5453); }
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
`;

const PANEL_VS = /* glsl */ `
attribute vec4 aA; attribute float aFace;
void winParams(float kind, float k, float floors, out float wx, out float wy, out float wc, out float wnd){
  wx = 0.36; wy = 0.13; wc = 0.6; wnd = 1.0;
  if (kind < 0.5) { wx = 0.34; wy = 0.16; }
  else if (kind > 3.5 && kind < 4.5) { wx = 0.16; wy = 0.19; wc = 0.58; }
  else if (kind > 7.5 && kind < 8.5) { wx = 0.4; wy = 0.28; wc = 0.46; if (k > 0.5) wnd = 0.0; }
  else if (kind > 5.5 && kind < 6.5) { wx = 0.17; wy = 0.24; wc = 0.56; }
  else if (kind > 6.5 && kind < 7.5) { wx = 0.46; wy = 0.34; wc = 0.62; }
  else if (kind > 4.5 && kind < 5.5) { wx = 0.14; wy = 0.3; wc = 0.55; }
  else if (kind > 9.5 && kind < 10.5) { wx = 0.44; wy = 0.1; wc = 0.66; if (k < 0.5) wnd = 0.0; }
  else if (kind > 10.5 && kind < 11.5) { wx = 0.46; wy = 0.15; wc = 0.56; }
  else if (kind > 1.5 && kind < 2.5 || kind > 8.5 && kind < 9.5) { wx = 0.44; wy = 0.09; wc = 0.8; if (k < floors - 1.5 && floors > 1.5) wnd = 0.0; }
  else if (kind > 2.5 && kind < 3.5) wnd = 0.0;
}
`;

const PANEL_BEGIN = /* glsl */ `
  float pk = aInfo.x, pkk = aInfo.z, pfl = aInfo.w, pseed = aTeam.a, set = aA.w;
  float wx, wy, wc, wnd; winParams(pk, pkk, pfl, wx, wy, wc, wnd);
  float mu = mod(aA.z, 2.0), mv = floor(aA.z * 0.5 + 0.01);
  float pu = 0.5 + aA.x * mix(0.5, wx, mu) + position.x, pv = mix(0.5 + aA.y * 0.5, wc + aA.y * wy, mv) + position.y;
  int pf = int(aFace + 0.5);
  float nB = pf < 2 ? aBlk.z : aBlk.w, bay = pf < 2 ? aBlk.x : aBlk.y;
  bool leftC = (pf == 0 || pf == 3) ? bay < 0.5 : bay > nB - 1.5, rightC = (pf == 0 || pf == 3) ? bay > nB - 1.5 : bay < 0.5;
  bool door = pf == int(floor(fract(pseed*7.31)*4.0)) && pkk < 0.5 && abs(bay - floor(nB*0.5)) < 0.5 && nB > 1.5;
  bool top = pkk > pfl - 1.5, punched = pk < 1.5 || (pk > 3.5 && pk < 6.5), bal = pk > 5.5 && pk < 6.5 && pkk > 0.5 && fract(sin(bay*12.9 + pkk*7.7 + pseed*91.0)*4375.5) > 0.45;
  bool show = pk < 11.5 && (
    (set == 1.0 && wnd > 0.5 && !door && pk != 7.0 && !bal) || (set == 2.0 && wnd > 0.5 && !door && punched) ||
    (set == 3.0 && pkk > 0.5 && (punched || pk == 7.0)) || (set == 4.0 && top && pk != 3.0) ||
    (set == 5.0 && pk == 7.0) || (set == 6.0 && (pk < 1.5 || pk == 5.0 || pk == 6.0) && (aA.x < 0.0 ? leftC : rightC)) ||
    (set == 7.0 && pk == 4.0 && !door) || (set == 8.0 && pk == 8.0 && pkk < 0.5) || (set == 10.0 && bal && !door) || (set == 11.0 && bal && !door));
  vec3 lp = vec3(pu - 0.5, pv - 0.5, 0.5 + position.z), ln = normal;
  if (pf == 1) { lp = vec3(-lp.x, lp.y, -lp.z); ln = vec3(-ln.x, ln.y, -ln.z); }
  else if (pf == 2) { lp = vec3(lp.z, lp.y, -lp.x); ln = vec3(ln.z, ln.y, -ln.x); }
  else if (pf == 3) { lp = vec3(-lp.z, lp.y, lp.x); ln = vec3(-ln.z, ln.y, ln.x); }
  if (!show) lp = vec3(0.0);
`;

export function panelDepthMaterial() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aTeam; attribute vec4 aInfo; attribute vec4 aBlk;\n${PANEL_VS}`)
      .replace('#include <begin_vertex>', `${PANEL_BEGIN}\nvec3 transformed = lp;`);
  };
  return m;
}

export function buildingMaterial(noise: THREE.Texture, panel = false) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0.02 });
  m.customProgramCacheKey = () => 'bld' + (panel ? 'P' : 'B');
  m.onBeforeCompile = (s) => {
    s.uniforms.uNoise = { value: noise }; s.uniforms.uNight = SHARED.uNight; s.uniforms.uTerrain = { value: SHARED.terrain }; s.uniforms.uMax = { value: (SHARED.terrain?.image.width ?? 2) - 1 }; s.uniforms.uWater = { value: SHARED.water };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aTeam; attribute vec4 aInfo; attribute vec4 aBlk; attribute vec3 aPc; varying vec4 vTeam; varying vec4 vInfo; varying vec4 vBlk; varying vec3 vPc; varying vec3 vP; varying vec3 vN0; varying vec3 vWP; varying float vSet;\n${panel ? PANEL_VS : ''}`)
      .replace('#include <beginnormal_vertex>', panel ? `${PANEL_BEGIN}\nvec3 objectNormal = ln;` : '#include <beginnormal_vertex>\nvec3 lp = position; vec3 ln = normal; float set = 0.0;')
      .replace('#include <begin_vertex>', 'vec3 transformed = lp;\nvTeam = aTeam; vInfo = aInfo; vBlk = aBlk; vPc = aPc; vP = lp; vN0 = ln; vSet = set; vWP = (modelMatrix * instanceMatrix * vec4(lp,1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uNoise; uniform float uNight, uWater; varying vec4 vTeam; varying vec4 vInfo; varying vec4 vBlk; varying vec3 vPc; varying vec3 vP; varying vec3 vN0; varying vec3 vWP; varying float vSet;\n${TERR_FETCH}\n${HASH}\nfloat gGlass = 0.0, gRough = 0.0; vec3 gEmit = vec3(0.0);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        float kind = vInfo.x; bool site = kind > 15.5; if (site) kind -= 16.0;
        float dmg = vInfo.y, k = vInfo.z, floors = vInfo.w, seed = vTeam.a;
        float bi = vBlk.x, bj = vBlk.y, iw = vBlk.z, idp = vBlk.w;
        vec3 wall = vTeam.rgb, N = normalize(vN0);
        vec3 nz = texture2D(uNoise, vWP.xz*0.09 + vWP.y*0.05).rgb;
        vec3 nf = texture2D(uNoise, vWP.xz*0.7 + vWP.y*0.7).rgb;
        vec3 base = wall;
        bool hasTeam = dot(vPc, vPc) > 0.0001;
        if (vSet > 0.5) {
          float st = vSet;
          vec3 trim = kind == 5.0 ? vec3(0.8,0.76,0.68) : kind == 6.0 ? vec3(0.76,0.73,0.67) : kind == 4.0 ? vec3(0.9,0.88,0.83) : kind == 7.0 ? vec3(0.3,0.33,0.36) : kind == 8.0 ? vec3(0.86,0.84,0.8) : (kind == 2.0 || kind == 9.0) ? vec3(0.42,0.44,0.46) : vec3(0.62,0.62,0.6);
          if (hasTeam) trim = mix(trim, wall, 0.8);
          base = trim * (0.88 + 0.18*nf.r);
          if (st == 6.0) base = mix(wall*1.1, trim, 0.45) * (0.88 + 0.16*step(0.5, fract(vWP.y*2.2)));
          else if (st == 7.0) { float hs = h11(seed*3.7); base = (hs < 0.33 ? vec3(0.16,0.3,0.2) : (hs < 0.66 ? vec3(0.45,0.22,0.16) : vec3(0.2,0.3,0.44))) * (0.8 + 0.3*step(0.5, fract(vWP.y*6.0))); }
          else if (st == 8.0) { vec3 ac = h11(seed*11.0) > 0.5 ? vec3(0.1,0.3,0.5) : vec3(0.75,0.15,0.12); base = mix(ac, vec3(0.93,0.92,0.88), step(0.5, fract((vWP.x + vWP.z)*1.1 + seed))); }
          else if (st == 5.0) base = vec3(0.27,0.3,0.33) * (0.9 + 0.2*nf.r);
          else if (st == 11.0) base = vec3(0.11,0.12,0.13);
          if (N.y < -0.5) base *= 0.5;
        }
        else if (N.y > 0.5 && kind > 11.5 && !site) base = wall * (0.8 + 0.3*nf.r);
        else if (N.y > 0.5) { base = mix(vec3(0.3,0.3,0.29), vec3(0.42,0.41,0.39), nf.r); if (site && floors < 0.995) { vec2 rg = abs(fract(vWP.xz*0.5) - 0.5); if (max(rg.x, rg.y) < 0.44 && min(rg.x, rg.y) > 0.03) discard; base = vec3(0.45,0.3,0.16) * (0.85 + 0.3*nf.g); } }
        else if (N.y < -0.5) { if (site && floors < 0.995) discard; base = wall*0.35; }
        else {
          int f = N.z > 0.5 ? 0 : (N.z < -0.5 ? 1 : (N.x > 0.5 ? 2 : 3));
          bool outer = (f == 2 && bi > iw - 1.5) || (f == 3 && bi < 0.5) || (f == 0 && bj > idp - 1.5) || (f == 1 && bj < 0.5);
          float u = f == 0 ? vP.x + 0.5 : f == 1 ? 0.5 - vP.x : f == 2 ? 0.5 - vP.z : vP.z + 0.5;
          float v = vP.y + 0.5;
          float nB = (f < 2) ? iw : idp, bay = (f < 2) ? ((f == 0) ? bi : bi) : bj;
          if (f >= 2) bay = bj;
          bool leftC = (f == 0 || f == 3) ? bay < 0.5 : bay > nB - 1.5;
          bool rightC = (f == 0 || f == 3) ? bay > nB - 1.5 : bay < 0.5;
          int front = int(floor(fract(seed*7.31)*4.0));
          bool isDoor = (f == front) && k < 0.5 && abs(bay - floor(nB*0.5)) < 0.5 && nB > 1.5 && kind != 10.0;
          bool topFloor = k > floors - 1.5;
          if (site && floors < 0.995) {
            float col = step(min(u, 1.0 - u), 0.07), beam = step(v, 0.07) + step(0.92, v), brace = step(abs(u - v), 0.035) * step(0.5, fract((bay + k) * 0.5));
            if (col + beam + brace < 0.5) discard;
            base = mix(vec3(0.5,0.34,0.18), vec3(0.62,0.58,0.5), col) * (0.8 + 0.35*nf.g);
          }
          else if (!outer && kind < 11.5) {
            float slab = step(v, 0.08) + step(0.92, v), bar = step(0.9, fract(u*7.0 + seed)) * (step(v, 0.14) + step(0.86, v));
            base = mix(vec3(0.5,0.47,0.41), vec3(0.4,0.42,0.4), step(0.5, h11(seed*5.3 + k))) * (0.55 + 0.4*nf.g) * mix(0.55, 1.0, smoothstep(0.0, 0.45, min(v, 1.0 - v)));
            base = mix(base, vec3(0.52,0.5,0.46)*(0.8 + 0.4*nf.r), clamp(slab, 0.0, 1.0));
            base = mix(base, vec3(0.22,0.12,0.07), clamp(bar, 0.0, 1.0)*(1.0 - slab*0.5));
          }
          else if (site) {
            float fp = floors, tarp = step(0.45, h21(vec2(bay*3.7 + float(f)*11.0, k*5.3 + seed*31.0))) * step(0.2, v);
            vec3 conc = vec3(0.54,0.52,0.48) * (0.8 + 0.35*nf.r) * (1.0 - 0.16*step(0.94, fract(u*2.0)) - 0.12*step(0.95, fract(v*3.0)));
            vec3 tc = (hasTeam ? mix(vPc, vec3(0.05), 0.35) : h11(seed*5.7) > 0.5 ? vec3(0.12,0.32,0.17) : vec3(0.13,0.24,0.44)) * (0.7 + 0.3*sin(u*6.2832*3.0 + nf.r*2.0)) * (0.9 + 0.2*nf.g);
            base = mix(conc, tc, tarp);
            if (fp < 0.995) { base = mix(vec3(0.56,0.4,0.22), vec3(0.42,0.29,0.15), step(0.5, fract(v*5.0 + nf.r*0.15))) * (0.85 + 0.3*nf.g); base = mix(base, vec3(0.15,0.1,0.06), step(0.88, fract(u*6.0))); }
            if (k < 0.5) base = mix(base, mix(vec3(0.95,0.72,0.08), vec3(0.05), step(0.5, fract((u + v)*4.0))), step(v, 0.12));
            if (hasTeam && fp > 0.995) base = mix(base, vPc, step(0.88, v) * step(v, 0.95));
          } else if (kind > 11.5) {
            float g = 0.88 + 0.18*nf.r;
            if (kind < 12.5) {
              base = wall * g * (1.0 - 0.22*step(0.965, fract(u*2.0)) - 0.12*step(0.96, fract(v*3.0)));
              base *= 1.0 - 0.35*step(length(fract(vec2(u*4.0, v*3.0)) - 0.5), 0.06);
              if (topFloor) base = mix(base, vec3(0.04), step(abs(v - 0.64), 0.045) * step(abs(u - 0.5), 0.36));
              if (k < 0.5) base = mix(base, mix(vec3(0.95,0.72,0.08), vec3(0.06), step(0.5, fract((u + v)*5.0))), step(v, 0.09));
              if (hasTeam && topFloor) base = mix(base, vPc, step(0.86, v) * step(v, 0.92));
            } else if (kind < 13.5) {
              base = wall * g * (0.86 + 0.14*step(0.5, fract(v*4.0 + nz.r*0.2)));
              if (topFloor) { base = mix(base, wall*1.25, step(abs(v - 0.72), 0.03) * step(abs(u - 0.5), 0.47)); base = mix(base, vec3(0.03), step(abs(v - 0.62), 0.07) * step(abs(u - 0.5), 0.42)); }
              base *= 1.0 - 0.3*smoothstep(0.25, 0.0, v);
              if (hasTeam && topFloor) base = mix(base, vPc, step(0.9, v) * step(v, 0.96));
            } else if (kind < 14.5) {
              float r = floor(v*7.0); vec2 bq = vec2(u*3.0 + 0.5*mod(r, 2.0), v*7.0), bf = fract(bq);
              float bag = smoothstep(0.0, 0.2, bf.y) * smoothstep(1.0, 0.72, bf.y) * smoothstep(0.0, 0.12, bf.x) * smoothstep(1.0, 0.88, bf.x);
              base = wall * (0.8 + 0.25*h21(floor(bq) + seed*13.0)) * (0.5 + 0.5*bag) * (0.92 + 0.12*nf.g);
              if (hasTeam && topFloor) base = mix(base, vPc, step(0.86, v) * step(v, 0.93) * step(0.6, fract(u*1.5 + seed)));
            } else {
              base = wall * (0.75 + 0.35*nz.g) * (0.9 + 0.15*nf.r);
              base = mix(base, vec3(0.3,0.2,0.12)*(0.8 + 0.3*nf.g), step(min(u, 1.0 - u), 0.07));
              base = mix(base, vec3(0.34,0.23,0.13)*(0.85 + 0.25*nf.r), step(0.84, v)*step(v, 0.95));
              if (f == front && k < 0.5 && abs(bay - floor(nB*0.5)) < 0.5) { float a = length(vec2((u - 0.5)*1.2, max(v - 0.45, 0.0))); base = mix(base, vec3(0.32,0.22,0.13), step(a, 0.43)*step(v, 0.86)); base = mix(base, vec3(0.02,0.015,0.01), step(a, 0.36)*step(v, 0.81)); }
              if (hasTeam) base = mix(base, vPc, step(0.95, v) * 0.8);
            }
          } else {
            float wx = 0.2, wy = 0.2, wc = 0.58; vec3 frameC = vec3(0.92,0.9,0.84), shut = vec3(0.0); float shutter = 0.0, sill = 1.0;
            vec3 glassHi = vec3(0.42,0.55,0.62), glassLo = vec3(0.04,0.07,0.1);
            bool curtain = false;
            float wnd = 1.0;
            if (kind > 3.5 && kind < 4.5) {
              base = wall * (0.93 + 0.12*nf.r);
              shutter = 1.0; float hs = h11(seed*3.7); shut = hs < 0.33 ? vec3(0.16,0.3,0.2) : (hs < 0.66 ? vec3(0.45,0.22,0.16) : vec3(0.2,0.3,0.44));
              wx = 0.16; wy = 0.19;
            } else if (kind > 7.5 && kind < 8.5) {
              base = wall * (0.93 + 0.1*nf.r); wx = 0.4; wy = 0.28; wc = 0.46; if (k > 0.5) wnd = 0.0;
            } else if (kind > 5.5 && kind < 6.5) {
              vec2 bk = vec2(u*5.0 + 0.5*mod(floor(v*11.0),2.0), v*11.0); vec2 bf = fract(bk); float bid = h21(floor(bk) + seed*40.0);
              base = wall * (0.84 + 0.3*bid) * (1.0 - 0.28*(step(0.9,bf.y) + step(0.93,bf.x)));
              wx = 0.17; wy = 0.24; wc = 0.56; frameC = vec3(0.86,0.85,0.8);
            } else if (kind > 6.5 && kind < 7.5) {
              curtain = true; base = vec3(0.55,0.58,0.6); wx = 0.46; wy = 0.34; wc = 0.62; frameC = vec3(0.5,0.54,0.58); glassHi = vec3(0.35,0.62,0.7); glassLo = vec3(0.05,0.13,0.17);
              if (!hasTeam) { base = wall; frameC = wall*0.85; float gt = h11(seed*13.7); if (gt > 0.66) { glassHi = vec3(0.62,0.46,0.3); glassLo = vec3(0.12,0.08,0.05); } else if (gt > 0.33) { glassHi = vec3(0.3,0.58,0.45); glassLo = vec3(0.04,0.13,0.1); } wx = 0.4; wy = 0.3; }
            } else if (kind > 4.5 && kind < 5.5) {
              vec2 bk = vec2(u*3.0 + 0.5*mod(floor(v*7.0),2.0), v*7.0); vec2 bf = fract(bk);
              base = wall * (0.9 + 0.14*h21(floor(bk) + seed*9.0)) * (1.0 - 0.2*(step(0.93,bf.y) + step(0.95,bf.x)));
              base = mix(base, wall*1.12, step(u,0.07) + step(0.93,u));
              wx = 0.14; wy = 0.3; wc = 0.55; frameC = vec3(0.75,0.72,0.66);
            } else if (kind > 9.5 && kind < 10.5) {
              base = wall * (0.9 + 0.1*nf.r) * (1.0 - 0.14*step(0.93, fract(v*3.0)));
              wx = 0.44; wy = 0.1; wc = 0.66; frameC = vec3(0.3,0.32,0.34);
              if (k < 0.5) {
                wnd = 0.0;
                if ((f < 2) == (iw >= idp)) { float dr = step(abs(u - 0.5), 0.4) * step(v, 0.78); base = mix(base, vec3(0.08,0.08,0.09), step(abs(u - 0.5), 0.43) * step(v, 0.81) * (1.0 - dr)); base = mix(base, vec3(0.5,0.52,0.54) * (0.82 + 0.18*step(0.5, fract(v*22.0))), dr); }
                base = mix(base, hasTeam ? vPc : vec3(0.85,0.6,0.1), step(0.85, v) * step(v, 0.93));
              }
            } else if (kind > 10.5 && kind < 11.5) {
              vec2 pg = fract(vec2(u*2.0, v*2.0)); base = wall * (0.95 + 0.06*nf.r) * (1.0 - 0.1*(step(0.965, pg.x) + step(0.965, pg.y)));
              wx = 0.46; wy = 0.15; wc = 0.56; frameC = vec3(0.62,0.66,0.7); glassHi = vec3(0.3,0.5,0.72); glassLo = vec3(0.03,0.07,0.13);
              if (hasTeam && topFloor) base = mix(base, vPc, step(0.86, v) * step(v, 0.93));
            } else if (kind > 1.5 && kind < 2.5 || kind > 8.5 && kind < 9.5) {
              float rib = 0.82 + 0.18*sin(u*6.2832*9.0); base = wall * rib * (0.92 + 0.1*nf.r);
              wx = 0.44; wy = 0.09; wc = 0.8; frameC = vec3(0.4,0.42,0.44); if (!topFloor && floors > 1.5) wnd = 0.0;
              if (k < 0.5) base = mix(base, vec3(0.42,0.42,0.4)*(0.8+0.3*nf.r), step(v,0.13));
            } else {
              base = wall * (0.9 + 0.12*nf.r); wx = 0.36; wy = 0.13; wc = 0.6; frameC = vec3(0.35,0.38,0.4);
              base *= 1.0 - 0.1*step(0.96, fract(u));
              if (kind < 0.5) { wx = 0.34; wy = 0.16; }
              if (hasTeam && (kind < 1.5) && topFloor) { base = mix(base, vPc, 0.9*step(0.82,v)*step(v,0.9)); }
              if (kind > 2.5 && kind < 3.5) { wnd = 0.0; base = mix(base, vec3(0.9,0.75,0.1), step(0.0,sin((u+v)*40.0))*step(v,0.08)); }
            }
            if (k < 0.5 && !curtain && kind > 0.5 && kind < 8.5 && kind != 4.0 && kind != 5.0 && kind != 6.0) base = mix(base, base*0.7, step(v,0.1));
            if (k < 0.5 && (kind == 4.0 || kind == 5.0 || kind == 6.0)) base = mix(base, vec3(0.36,0.35,0.33)*(0.8+0.4*nf.g), smoothstep(0.17,0.14,v));
            vec2 w = vec2(u - 0.5, v - wc);
            float inWin = step(abs(w.x), wx) * step(abs(w.y), wy) * wnd;
            float inFrm = step(abs(w.x), wx + 0.045) * step(abs(w.y), wy + 0.045) * wnd - inWin;
            float wr = h21(vec2(floor(vWP.x*0.5 + vWP.z*0.5) + bay*3.1, k + seed*17.0));
            float broken = step(dmg*0.9 + 0.02, nf.r + 0.1) < 0.5 ? 1.0 : 0.0;
            vec3 gl = mix(glassLo, glassHi, pow(clamp(1.0 - (w.y/wy)*0.5 - 0.5 + nz.r*0.35, 0.0, 1.0), 2.0)*0.85);
            if (curtain) gl = mix(gl, glassHi, 0.25 + 0.5*step(0.5, fract(sin(wr*91.0)*7.0)));
            else { if (wr > 0.8) gl = mix(gl, vec3(0.62,0.5,0.34), 0.7*step(w.y, wy*0.3)); if (wr < 0.12) gl = vec3(0.02,0.03,0.04); }
            gl *= mix(1.0, 0.6, smoothstep(-wy, wy, w.y));
            gl = mix(gl, vec3(0.015), broken);
            base = mix(base, frameC, clamp(inFrm,0.0,1.0)); base = mix(base, gl, inWin);
            if (curtain) {
              base = mix(base, frameC, inWin*(step(abs(w.x), 0.012) + step(abs(abs(w.x)-wx*0.5), 0.01)));
              base = mix(base, frameC*0.8, step(abs(w.y + wy + 0.1), 0.05)*step(abs(w.x), wx + 0.045)*0.8);
              base = mix(base, vec3(0.95,0.78,0.42), inWin*step(0.9, wr)*0.6);
            }
            if (!curtain && wnd > 0.5) {
              float sl = step(abs(w.x), wx + 0.1) * step(abs(w.y + wy + 0.06), 0.03); base = mix(base, vec3(0.8,0.78,0.72), sl);
              base = mix(base, shut, shutter * step(wx + 0.05, abs(w.x)) * step(abs(w.x), wx + 0.16) * step(abs(w.y), wy + 0.04));
            }
            gGlass = inWin * (1.0 - broken);
            float litH = h21(vec2(bay*7.13 + float(f)*31.0 + (curtain ? floor(u*3.0)*5.0 : 0.0), k*3.7 + seed*57.0));
            vec3 lc = mix(vec3(1.0,0.66,0.3), vec3(0.72,0.84,1.0), step(0.72, h21(vec2(seed*9.0, bay + k*2.0))));
            gEmit += lc * step(0.66 - 0.2*h11(seed*13.0), litH) * gGlass * uNight * (1.0 - dmg) * (curtain ? 0.38 : 0.55) * (0.7 + 0.6*litH);
            if (!curtain && wnd > 0.5) base *= 1.0 - 0.14*step(abs(w.x), wx*0.85)*smoothstep(-wy - 0.07, -wy - 0.4, w.y)*smoothstep(-0.9, -wy - 0.1, w.y)*(0.4 + 0.6*nf.b);
            if (isDoor) {
              vec2 d = vec2(u - 0.5, v - 0.36); float inD = step(abs(d.x), 0.19) * step(abs(d.y), 0.32);
              vec3 dc = (kind > 6.5 && kind < 7.5) ? mix(vec3(0.04,0.08,0.1), glassHi, 0.2) : ((kind > 8.5 && kind < 9.5) || (kind > 1.5 && kind < 2.5)) ? vec3(0.32,0.34,0.36)*(0.8 + 0.2*step(0.5,fract(v*18.0))) : mix(vec3(0.3,0.17,0.1), vec3(0.18,0.2,0.3), step(0.5, h11(seed*5.0)));
              if ((kind > 8.5 && kind < 9.5) || (kind > 1.5 && kind < 2.5)) inD = step(abs(d.x), 0.36) * step(abs(d.y + 0.0), 0.36);
              base = mix(base, vec3(0.88,0.86,0.8), step(abs(d.x), 0.23) * step(abs(d.y), 0.35) - inD > 0.0 ? 1.0 : 0.0);
              base = mix(base, dc, inD); gGlass = 0.0;
            }
            if (kind > 7.5 && kind < 8.5 && k < 0.5) {
              float aw = step(0.78, v); float st = step(0.5, fract(u*5.0 + seed));
              vec3 ac = mix(vec3(0.75,0.15,0.12), vec3(0.93,0.92,0.88), st); if (h11(seed*11.0) > 0.5) ac = mix(vec3(0.1,0.3,0.5), vec3(0.93,0.92,0.88), st);
              base = mix(base, ac*(0.8 + 0.2*v), aw); base = mix(base, base*0.55, step(0.7, v)*step(v, 0.78)*step(abs(u-0.5),0.46));
            }
            if (topFloor && !curtain && kind != 2.0 && kind < 8.5 && kind != 8.0) base = mix(base, wall*1.14 + 0.03, step(0.93, v)*0.9);
            if (topFloor) base *= 1.0 - 0.2*smoothstep(0.78, 0.92, v)*step(v, 0.925);
            float dl = leftC ? smoothstep(0.0, 0.06, u) : 1.0, dr = rightC ? smoothstep(0.0, 0.06, 1.0 - u) : 1.0;
            base *= mix(0.78, 1.0, dl*dr);
            if (k < 0.5) base = mix(base, vec3(0.44,0.42,0.39)*(0.85+0.3*nf.g), step(v,0.2)*0.85);
            if (k < 0.5) base *= 0.78 + 0.22*smoothstep(0.0, 0.28, v);
          }
        }
        float soot = smoothstep(site ? 0.04 : 0.1, 0.9, dmg) * (0.35 + 0.65*nz.g);
        base = mix(base, vec3(0.025,0.022,0.02), clamp(soot*1.1, 0.0, 0.9));
        float crack = step(1.0 - dmg*(site ? 0.95 : 0.55), nz.b) * step(site ? 0.05 : 0.25, dmg);
        if (site) gEmit += vec3(1.0,0.36,0.06) * step(0.2, dmg) * step(0.82 - dmg*0.25, nf.g) * (0.7 + 0.3*sin(vWP.x*5.0 + vWP.y*3.0));
        base = mix(base, vec3(0.04,0.03,0.03), crack*0.8);
        if (!site && abs(N.y) < 0.5 && dmg > 0.06) {
          vec2 hq = vec2((vWP.x + vWP.z)*1.7, vWP.y*1.7), hc = floor(hq), hf = fract(hq) - 0.5 - (vec2(h21(hc), h21(hc + 7.3)) - 0.5)*0.5;
          float on = step(h21(hc + seed*3.1), dmg*0.6), hr = length(hf);
          base = mix(base, base*1.3 + 0.07, on*step(hr, 0.17)*step(0.08, hr));
          base = mix(base, vec3(0.05,0.045,0.04), on*step(hr, 0.08)); gGlass *= 1.0 - on*step(hr, 0.17);
        }
        gEmit += vec3(1.0,0.32,0.06) * smoothstep(0.55, 1.0, dmg) * step(0.7, nz.r) * (0.6 + 0.4*sin(vWP.x*3.0 + vWP.z*2.0));
        {
          vec2 tp = clamp(vWP.xz, 0.0, uMax - 0.001); ivec2 ti = ivec2(floor(tp)); vec2 tf = fract(tp);
          float gh = mix(mix(tH(ti), tH(ti + ivec2(1, 0)), tf.x), mix(tH(ti + ivec2(0, 1)), tH(ti + ivec2(1, 1)), tf.x), tf.y);
          float dust = (1.0 - smoothstep(0.0, 1.3, vWP.y - gh + (nz.r - 0.5)*0.6)) * (1.0 - gGlass);
          base = mix(base, base*0.5 + vec3(0.2, 0.17, 0.12), dust*0.5);
          base *= mix(1.0, 0.55, 1.0 - smoothstep(0.3, 1.1, vWP.y - uWater + (nf.g - 0.5)*0.3));
        }
        diffuseColor.rgb = base;
      }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (gGlass < 0.5 && vSet < 0.5) {
          float h0 = texture2D(uNoise, vWP.xz * 0.65 + vWP.y * 0.72).r;
          vec3 dpdx = dFdx(vWP), dpdy = dFdy(vWP);
          float dhdx = dFdx(h0), dhdy = dFdy(h0);
          vec3 bump = (dpdx * dhdx + dpdy * dhdy) * 1.4;
          normal = normalize(normal - bump * 0.35);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor * (0.82 + 0.3*texture2D(uNoise, vWP.xz*0.31 + vWP.y*0.4).g), 0.1, gGlass);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gEmit * 1.6;');
  };
  return m;
}

export function roofMaterial(noise: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.0, vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNoise = { value: noise };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aTeam; attribute vec4 aRoof; attribute float aIn; attribute vec3 aPc; varying vec4 vTeam; varying vec4 vRoof; varying vec3 vL; varying vec3 vWP; varying vec3 vSc;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        transformed.xz -= sign(transformed.xz) * aIn * 0.34 / sc.xz;
        vTeam = aTeam; vRoof = aRoof; vSc = sc; vL = transformed * sc; vWP = (modelMatrix * instanceMatrix * vec4(transformed,1.0)).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uNoise; varying vec4 vTeam; varying vec4 vRoof; varying vec3 vL; varying vec3 vWP; varying vec3 vSc;\n${HASH}\nvec3 gEm = vec3(0.0);`)
      .replace('#include <color_fragment>', `
      {
        float style = floor(vRoof.a), dmg = fract(vRoof.a) * 1.0101;
        vec3 nz = texture2D(uNoise, vWP.xz*0.11).rgb, nf = texture2D(uNoise, vWP.xz*0.8).rgb;
        float wm = vColor.r; vec3 col;
        if (wm > 0.99) { col = vTeam.rgb * (0.92 + 0.14*nf.r); }
        else if (wm > 0.4 && wm < 0.6 && style < 1.5) { col = vRoof.rgb * 0.6 * (0.9 + 0.2*nf.g); }
        else if (style < 0.5) {
          float s = abs(vL.z) + vL.y; float row = floor(s/0.5), rf = fract(s/0.5);
          vec2 tc = vec2(vL.x/0.55 + 0.5*mod(row,2.0), row); float th = h21(floor(vec2(tc.x, row)) + vTeam.a*30.0);
          col = vRoof.rgb * (0.78 + 0.4*th) * (0.78 + 0.22*smoothstep(0.0, 0.35, rf));
          col *= 1.0 - 0.3*step(0.94, fract(tc.x));
          col = mix(col, vec3(0.2,0.3,0.14), smoothstep(0.62, 0.9, nz.g)*0.35);
        } else if (style < 1.5) {
          float rib = 0.78 + 0.22*sin(vL.x*7.0); col = vRoof.rgb * rib * (0.86 + 0.2*nf.r);
          col = mix(col, vec3(0.36,0.2,0.1), smoothstep(0.66, 0.95, nz.b)*0.5);
        } else if (style < 2.5) {
          vec2 e = 0.5*vSc.xz - abs(vL.xz); float edge = min(e.x, e.y);
          col = vRoof.rgb * (0.7 + 0.45*nf.g) * (0.85 + 0.3*nz.r);
          col = mix(col, vec3(0.6,0.6,0.58)*(0.85+0.2*nf.r), step(edge, 0.55) * step(0.0, 1.0));
          col = mix(col, vec3(0.46,0.45,0.43), step(0.34, edge)*step(edge, 0.48)*0.0);
        } else {
          vec2 q = vL.xz / min(vSc.x, vSc.z); vec2 e = 0.5*vSc.xz - abs(vL.xz);
          col = vec3(0.34,0.34,0.33) * (0.85 + 0.3*nf.r);
          float rr = length(q); col = mix(col, vec3(0.9,0.9,0.88), step(abs(rr-0.36),0.025));
          float H = step(abs(q.x+0.1), 0.03)*step(abs(q.y), 0.17) + step(abs(q.x-0.1), 0.03)*step(abs(q.y), 0.17) + step(abs(q.x), 0.1)*step(abs(q.y), 0.025);
          col = mix(col, vec3(0.93,0.93,0.9), clamp(H,0.0,1.0));
          col = mix(col, vTeam.rgb*0.0 + vRoof.rgb, step(min(e.x,e.y), 0.5));
        }
        col = mix(col, vec3(0.03,0.025,0.02), smoothstep(0.15, 0.95, dmg)*(0.4 + 0.6*nz.g));
        diffuseColor.rgb = col;
      }`);
  };
  return m;
}

// Sway is quantised ("on twos") so the cel ink on foliage changes in steps instead of boiling every frame; the shadow pass shares it so casters match.
const VEG_SWAY = /* glsl */ `
uniform float uTime; uniform vec3 uWind;
vec3 vegSway(vec3 p, mat4 inst){ float ph = inst[3].x*0.21 + inst[3].z*0.17, h = max(0.0, p.y - 1.0), t = floor(uTime*6.0)/6.0;
  float strength = 0.7 + length(uWind)*0.85;
  p.x += (sin(t*1.4 + ph)*0.035 + uWind.x*0.012)*h*strength; p.z += (cos(t*1.1 + ph*1.3)*0.025 + uWind.z*0.012)*h*strength; return p; }`;
// alpha is the ink weight the outline pass reads: scenery inks lighter than units and buildings so it stops competing with them
export const inkScenery = (s: { fragmentShader: string }) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 0.6;'); };
export function vegMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, vertexColors: true });
  (m as any).userData.uTime = { value: 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = (m as any).userData.uTime; s.uniforms.uWind = SHARED.uWind;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VEG_SWAY}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = vegSway(transformed, instanceMatrix);');
    inkScenery(s);
    // foliage is unit-sized: muted so it does not compete with them
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'if (diffuseColor.g > diffuseColor.r) diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.299,0.587,0.114))), diffuseColor.rgb, 0.78) * 0.94;\n#include <roughnessmap_fragment>');
  };
  return m;
}
export function vegDepthMaterial(uTime: { value: number }) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime; s.uniforms.uWind = SHARED.uWind;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VEG_SWAY}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = vegSway(transformed, instanceMatrix);');
  };
  return m;
}

export const PROP_TIME = { value: 0 };
export function propMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.18 });
  m.customProgramCacheKey = () => 'prop';
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = SHARED.uNight; s.uniforms.uTime = PROP_TIME;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aTeam; attribute float aMask; uniform float uTime; varying vec4 vTeam; varying float vMask; varying vec3 vPW;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvTeam = aTeam; vMask = aMask; vPW = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (aMask > 5.5) { float fu = max(position.x - 0.05, 0.0), fph = instanceMatrix[3].x*0.31 + instanceMatrix[3].z*0.17;
          transformed.z += (sin(fu*2.4 - uTime*6.5 + fph) + 0.35*sin(fu*5.1 - uTime*11.0 + fph*2.0))*0.2*fu*0.5; transformed.y -= fu*fu*0.025*(1.0 + 0.4*sin(uTime*1.3 + fph)); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight, uTime; varying vec4 vTeam; varying float vMask; varying vec3 vPW; vec3 gPEm = vec3(0.0);')
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float mk = vMask;
          if (mk <= 1.001) diffuseColor.rgb = mix(diffuseColor.rgb, vTeam.rgb, mk) * vTeam.a;
          else if (mk < 2.5) gPEm = diffuseColor.rgb * (0.2 + 1.4*uNight);
          else if (mk < 3.5) gPEm = diffuseColor.rgb * smoothstep(0.35, 0.5, abs(fract(uTime*0.55 + (vPW.x + vPW.z)*0.137) - 0.5)*2.0) * (1.2 + 2.5*uNight);
          else if (mk > 5.5) diffuseColor.rgb = vTeam.rgb * vTeam.a;
          else if (mk < 4.5) { float lit = step(0.35, fract(sin(dot(floor(vPW.xz*1.1 + vPW.y*1.7), vec2(12.9898,78.233)))*43758.5453)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.04,0.06,0.08), 0.5); gPEm = vec3(1.0,0.74,0.42) * lit * uNight * 0.6; }
          else { diffuseColor.rgb = vTeam.rgb; gPEm = vTeam.rgb * (0.2 + 1.5*uNight) * (0.7 + 0.3*sin(uTime*2.2 + vPW.x)); }
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gPEm;');
  };
  return m;
}

export function ghostify<T extends THREE.Material>(m: T, uGhost: { value: THREE.Vector4 }): T {
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.transparent = true; m.depthWrite = false;
  m.onBeforeCompile = (s, r) => {
    prev.call(m, s, r); s.uniforms.uGhost = uGhost;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uGhost;')
      .replace('#include <tonemapping_fragment>', 'gl_FragColor = vec4(mix(gl_FragColor.rgb, uGhost.rgb, 0.4) + uGhost.rgb*0.06, uGhost.a);\n#include <tonemapping_fragment>');
  };
  m.customProgramCacheKey = () => key + '|ghost';
  return m;
}
