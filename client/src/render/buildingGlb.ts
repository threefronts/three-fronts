import * as THREE from 'three';
import { loadGlb } from './glb';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { withFog } from './fog';
import { teamRim, teamTop } from './vehicles';

// buildings.glb meshes are cut along the sim's cell grid; the _CELL vertex attribute is the sim cell index (j * W + i) * F + k.
// Each mesh draws all its buildings in one instanced call; a per-mesh state texture holds alive / damage per cell and instance row.
type Faction = 'aegis' | 'dominion' | 'militia';
type Biome = string;

const FACTION_MODEL: Record<string, Partial<Record<Faction, string>> & { any?: string }> = {
  hq: { aegis: 'hq_aegis', dominion: 'hq_dominion', militia: 'hq_militia' },
  radar: { militia: 'radar_militia' },
  barracks: { any: 'barracks' }, factory: { any: 'factory' }, bunker: { any: 'bunker' }, helipad: { any: 'helipad' }, flak: { any: 'flak' },
};
const CITY_POOL: Record<string, { count: number; biomes?: Biome[] }> = { house: { count: 5, biomes: ['desert'] }, apartment: { count: 3 }, shop: { count: 3 } };
const MAX_CELLS = 96, SLOPED_ROOF_UP = 0.5;
// [lo, hi, inset, deck] for teamRim: models whose team colour goes on the balcony parapet instead of the top band
const RIM: Record<string, [number, number, number, number]> = { hq_aegis: [0.4, 0.47, 0.06, 0.445] };
export const BUILDING_MODELS = [
  ...new Set(Object.values(FACTION_MODEL).flatMap((f) => Object.values(f))),
  ...Object.entries(CITY_POOL).flatMap(([t, p]) => (p.count === 1 ? [t] : Array.from({ length: p.count }, (_, i) => `${t}_${i}`))),
];

let loading: Promise<BuildingModels> | null = null, ready: BuildingModels | null = null;
export const loadBuildings = () => (loading ??= build().then((r) => (ready = r)));
export function buildingModels(): BuildingModels {
  if (!ready) throw new Error('loadBuildings() must resolve before building the world view');
  return ready;
}

export interface Footprint { w: number; d: number; floors: number }
export interface BuildingModels { names: string[]; geo(name: string): THREE.BufferGeometry; map(name: string): THREE.Texture | null; lod(name: string): THREE.BufferGeometry | undefined; foot(name: string): Footprint; pick(type: string, faction: Faction | null, biome: Biome, id: number): string | null }

async function build(): Promise<BuildingModels> {
  const gltf = await loadGlb('buildings');
  gltf.scene.updateMatrixWorld(true);
  const geos = new Map<string, THREE.BufferGeometry>(), feet = new Map<string, Footprint>(), maps = new Map<string, THREE.Texture>();
  for (const node of gltf.scene.children) {
    const parts: THREE.BufferGeometry[] = [];
    node.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const m = o as THREE.Mesh, map = (m.material as THREE.MeshStandardMaterial).map;
      parts.push(painted(m)); if (map) maps.set(node.name, map);
    });
    const g = mergeGeometries(parts)!, rim = RIM[node.name.replace(/_lod$/, '')];
    geos.set(node.name, rim ? teamRim(g, ...rim) : teamTop(g, 0.3, SLOPED_ROOF_UP)); feet.set(node.name, node.userData as Footprint);
  }
  const has = (n: string) => geos.has(n);
  return {
    names: [...geos.keys()].filter((n) => !n.endsWith('_lod')),
    geo: (name) => geos.get(name)!,
    map: (name) => maps.get(name) ?? null,
    lod: (name) => geos.get(`${name}_lod`),
    foot: (name) => feet.get(name)!,
    pick(type, faction, biome, id) {
      const f = FACTION_MODEL[type];
      if (f) { const n = (faction && f[faction]) ?? f.any; return n && has(n) ? n : null; }
      const pool = CITY_POOL[type];
      if (!pool || (pool.biomes && !pool.biomes.includes(biome))) return null;
      const n = pool.count === 1 ? type : `${type}_${Math.floor(hash(id * 7.31) * pool.count) % pool.count}`;
      return has(n) ? n : null;
    },
  };
}

const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

function painted(mesh: THREE.Mesh) {
  const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).toNonIndexed(), n = g.attributes.position.count;
  const baked = g.attributes.color;
  for (const k of Object.keys(g.attributes)) if (!['position', '_cell', 'uv'].includes(k)) g.deleteAttribute(k);
  g.computeVertexNormals();
  const c = (mesh.material as THREE.MeshStandardMaterial).color, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set(baked ? [c.r * baked.getX(i), c.g * baked.getY(i), c.b * baked.getZ(i)] : [c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMask', new THREE.BufferAttribute(new Float32Array(n), 1));
  return g;
}

const STATE_GLSL = `
  uniform highp sampler2D uState; attribute float _cell; attribute float aMask; attribute vec3 aTeamB;
  varying float vDmg; varying float vMaskB; varying vec3 vTeamB; varying vec3 vObjB;
  bool cellAlive(out float dmg) { vec4 s = texelFetch(uState, ivec2(int(_cell + 0.5), gl_InstanceID), 0); dmg = s.g; return s.r > 0.5; }`;

function material(state: THREE.DataTexture, map: THREE.Texture | null) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05, side: THREE.DoubleSide, map });
  m.onBeforeCompile = (s) => {
    s.uniforms.uState = { value: state };
    // the floor slab under textured models carries UV (-4, -4): no texture there
    if (map) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'if (vMapUv.x > -2.0) {\n#include <map_fragment>\n}');
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${STATE_GLSL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float d; bool ok = cellAlive(d); vDmg = d; vMaskB = aMask; vTeamB = aTeamB; vObjB = position; if (!ok) transformed = vec3(0.0); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDmg; varying float vMaskB; varying vec3 vTeamB; varying vec3 vObjB;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 c = diffuseColor.rgb;
          c = mix(c, vTeamB * 0.85, vMaskB * step(0.01, dot(vTeamB, vec3(1.0))));
          float n = fract(sin(dot(floor(vObjB * 3.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          c = mix(c, vec3(0.05, 0.045, 0.04), clamp(vDmg * 1.2 - n * 0.5, 0.0, 0.85));
          if (!gl_FrontFacing) c = vec3(0.09, 0.08, 0.07);
          diffuseColor.rgb = c;
        }`);
  };
  return withFog(m);
}

function depthMaterial(state: THREE.DataTexture) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uState = { value: state };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${STATE_GLSL}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float d; if (!cellAlive(d)) transformed = vec3(0.0); }');
  };
  return m;
}

export interface BuildingInstance extends Footprint { cx: number; cz: number; baseY: number; yaw: number; alive: Uint8Array; dmg: Uint8Array; hpd: number; team: [number, number, number] | null }

class Layer {
  mesh: THREE.InstancedMesh; state: Uint8Array; tex: THREE.DataTexture; team: THREE.InstancedBufferAttribute; n = 0;
  constructor(scene: THREE.Scene, readonly full: THREE.BufferGeometry, readonly low: THREE.BufferGeometry | undefined, cap: number, readonly foot: Footprint, map: THREE.Texture | null) {
    this.state = new Uint8Array(MAX_CELLS * cap * 4);
    this.tex = new THREE.DataTexture(this.state, MAX_CELLS, cap, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter;
    this.team = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); full.setAttribute('aTeamB', this.team); low?.setAttribute('aTeamB', this.team);
    this.mesh = new THREE.InstancedMesh(full, material(this.tex, map), cap); this.mesh.customDepthMaterial = depthMaterial(this.tex);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; scene.add(this.mesh);
  }
}

export class BuildingLayers {
  private layers = new Map<string, Layer>(); private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private turn = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0);
  private at = new THREE.Vector3(); private size = new THREE.Vector3();
  constructor(scene: THREE.Scene, models: BuildingModels) {
    for (const name of models.names) this.layers.set(name, new Layer(scene, models.geo(name), models.lod(name), name.startsWith('house') || name.startsWith('apartment') || name.startsWith('shop') ? 160 : 64, models.foot(name), models.map(name)));
  }
  begin() { for (const l of this.layers.values()) l.n = 0; }
  setLod(far: boolean) { for (const l of this.layers.values()) if (l.low) l.mesh.geometry = far ? l.low : l.full; }
  // lots come in any size (2x3 house, six-floor apartment, rotated barracks): stretch the model onto the lot and give each model cell the state of the sim cell under it
  add(name: string, b: BuildingInstance): boolean {
    const l = this.layers.get(name);
    if (!l || l.n >= l.mesh.instanceMatrix.count) return false;
    const m = l.foot, turned = Math.abs(b.w - m.d) + Math.abs(b.d - m.w) < Math.abs(b.w - m.w) + Math.abs(b.d - m.d);
    const i = l.n++, row = i * MAX_CELLS * 4;
    this.q.setFromAxisAngle(this.up, -b.yaw).multiply(this.turn.setFromAxisAngle(this.up, turned ? -Math.PI / 2 : 0));
    this.m.compose(this.at.set(b.cx, b.baseY, b.cz), this.q, this.size.set((turned ? b.d : b.w) / m.w, b.floors / m.floors, (turned ? b.w : b.d) / m.d)); l.mesh.setMatrixAt(i, this.m);
    l.state.fill(0, row, row + MAX_CELLS * 4);
    for (let mj = 0; mj < m.d; mj++) for (let mi = 0; mi < m.w; mi++) for (let mk = 0; mk < m.floors; mk++) {
      const u = (mi + 0.5) / m.w, v = (mj + 0.5) / m.d;
      const si = Math.floor((turned ? 1 - v : u) * b.w), sj = Math.floor((turned ? u : v) * b.d), sk = Math.floor(((mk + 0.5) / m.floors) * b.floors);
      const s = (sj * b.w + si) * b.floors + sk, c = row + ((mj * m.w + mi) * m.floors + mk) * 4;
      if (b.alive[s] === 1) { l.state[c] = 255; l.state[c + 1] = Math.round(255 * Math.max(b.dmg[s] / 255, b.hpd)); }
    }
    const t = b.team ?? [0, 0, 0]; l.team.setXYZ(i, t[0], t[1], t[2]);
    return true;
  }
  end() {
    for (const l of this.layers.values()) { l.mesh.count = l.n; l.mesh.instanceMatrix.needsUpdate = true; l.tex.needsUpdate = true; l.team.needsUpdate = true; }
  }
}
