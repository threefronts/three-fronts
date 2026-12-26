import * as THREE from 'three';
import { Rng } from '../sim/rng';

export function makeNoiseTexture(size = 256): THREE.DataTexture {
  const rng = new Rng(1234), data = new Uint8Array(size * size * 4);
  const lat = (p: number) => { const a = new Float32Array(p * p); for (let i = 0; i < a.length; i++) a[i] = rng.next(); return a; };
  const sample = (a: Float32Array, p: number, x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const s = (u: number) => u * u * (3 - 2 * u), u = s(fx), v = s(fy);
    const g = (i: number, j: number) => a[(((j % p) + p) % p) * p + (((i % p) + p) % p)];
    return (g(xi, yi) * (1 - u) + g(xi + 1, yi) * u) * (1 - v) + (g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u) * v;
  };
  const chans = [[4, 3], [8, 3], [16, 3], [32, 2]].map(([p, o]) => ({ p, o, l: Array.from({ length: o }, (_, k) => lat(p * 2 ** k)) }));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let c = 0; c < 4; c++) {
    const { p, o, l } = chans[c]; let v = 0, amp = 1, tot = 0;
    for (let k = 0; k < o; k++) { const pk = p * 2 ** k; v += amp * sample(l[k], pk, x / size * pk, y / size * pk); tot += amp; amp *= 0.5; }
    data[(y * size + x) * 4 + c] = Math.min(255, Math.max(0, ((v / tot - 0.5) * 1.8 + 0.5) * 255));
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export function makePuffTexture(size = 128): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d')!, img = g.createImageData(size, size), rng = new Rng(99);
  const lat = new Float32Array(17 * 17).map(() => rng.next());
  const n = (x: number, y: number) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi; const a = lat[yi * 17 + xi], b = lat[yi * 17 + xi + 1], cc = lat[(yi + 1) * 17 + xi], d = lat[(yi + 1) * 17 + xi + 1]; return (a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + d * fx) * fy; };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x / size - 0.5) * 2, dy = (y / size - 0.5) * 2, r = Math.hypot(dx, dy);
    const noise = n(x / size * 6, y / size * 6) * 0.6 + n(x / size * 12, y / size * 12) * 0.4;
    const a = Math.max(0, 1 - r) ** 2.2 * (0.6 + noise * 0.7);
    const i = (y * size + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.min(255, a * 255);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}

// RG: normal of a cluster of overlapping billows, B: height (erodes first where low), A: silhouette.
export function makeSmokeTexture(size = 128): THREE.DataTexture {
  const rng = new Rng(7), lobes = [[0, 0, 0.55]];
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283 + rng.next() * 0.5, d = 0.38 + rng.next() * 0.2; lobes.push([Math.cos(a) * d, Math.sin(a) * d, 0.2 + rng.next() * 0.14]); }
  for (let i = 0; i < 7; i++) lobes.push([(rng.next() - 0.5) * 0.8, (rng.next() - 0.5) * 0.8, 0.18 + rng.next() * 0.16]);
  for (let i = 0; i < 26; i++) { const a = rng.next() * 6.283, d = 0.3 + rng.next() * 0.52; lobes.push([Math.cos(a) * d, Math.sin(a) * d, 0.07 + rng.next() * 0.09]); }
  const height = (x: number, y: number) => { let s = 0; for (const [cx, cy, r] of lobes) { const q = r * r - (x - cx) ** 2 - (y - cy) ** 2; if (q > 0) s += Math.sqrt(q) ** 4; } return s ** 0.25; };
  const data = new Uint8Array(size * size * 4), e = 2 / size;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i + 0.5) * e - 1, y = (j + 0.5) * e - 1, h = height(x, y), nx = (height(x - e, y) - height(x + e, y)) / (2 * e), ny = (height(x, y - e) - height(x, y + e)) / (2 * e), l = Math.hypot(nx, ny, 1);
    data.set([(nx / l * 0.5 + 0.5) * 255, (ny / l * 0.5 + 0.5) * 255, Math.min(1, h / 0.6) * 255, Math.min(1, h * 12) * 255], (j * size + i) * 4);
  }
  const t = new THREE.DataTexture(data, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

const DETAIL_FS = `varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f);
  return mix(mix(hash(mod(i, per)), hash(mod(i + vec2(1,0), per)), f.x), mix(hash(mod(i + vec2(0,1), per)), hash(mod(i + vec2(1,1), per)), f.x), f.y); }
float fbm(vec2 p, float per){ float v = 0.0, a = 0.5; for (int k = 0; k < 5; k++) { v += a*vn(p, per); p *= 2.0; per *= 2.0; a *= 0.5; } return v / 0.97; }
vec3 voro(vec2 p, float per){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), c = mod(i + g, per), r = g + vec2(hash(c), hash(c + 17.3)) - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = hash(c + 5.1); } else if (d < d2) d2 = d; }
  return vec3(sqrt(d1), sqrt(d2) - sqrt(d1), id); }
void main(){
  vec2 p = vUv; float warp = fbm(p*6.0, 6.0) - 0.5;
  vec3 tuft = voro(p*18.0 + warp*0.8, 18.0);
  float blades = fbm(vec2(p.x*96.0 + warp*6.0, p.y*96.0), 96.0);
  float clump = fbm(p*24.0 + warp, 24.0), grass = smoothstep(0.35, 0.9, smoothstep(0.8, 0.1, tuft.x)*(0.4 + 0.6*tuft.z)*0.5 + clump*0.5 + blades*0.3);
  vec3 pv = voro(p*30.0 + vec2(fbm(p*20.0, 20.0), fbm(p*20.0 + 7.7, 20.0))*0.9, 30.0); float pr = 0.12 + 0.22*hash(vec2(pv.z*91.0, 3.0));
  float peb = smoothstep(pr + 0.06, pr, pv.x)*step(0.6, pv.z)*smoothstep(0.42, 0.62, fbm(p*5.0 + 1.9, 5.0));
  float pebShade = peb*(0.55 + 0.45*smoothstep(pr, 0.0, pv.x));
  vec3 cv = voro(p*7.0 + warp*1.5, 7.0); float crack = (1.0 - smoothstep(0.0, 0.045, cv.y))*smoothstep(0.42, 0.6, fbm(p*12.0 + 3.1, 12.0));
  float h = clamp(fbm(p*8.0, 8.0)*0.55 + smoothstep(0.75, 0.05, tuft.x)*0.45 - crack*0.3, 0.0, 1.0);
  gl_FragColor = vec4(grass, pebShade, crack, h);
}`;

export function bakeDetailTexture(renderer: THREE.WebGLRenderer, size = 512): THREE.Texture {
  const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
  const mat = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: DETAIL_FS, depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), cam = new THREE.Camera(), prev = renderer.getRenderTarget(), tm = renderer.toneMapping;
  quad.frustumCulled = false; renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(rt); renderer.render(quad, cam); renderer.setRenderTarget(prev); renderer.toneMapping = tm;
  mat.dispose(); quad.geometry.dispose(); rt.texture.colorSpace = THREE.NoColorSpace;
  return rt.texture;
}
