import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { withFog } from './fog';
import { teamTop } from './vehicles';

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
const MAX_CELLS = 64;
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

export interface BuildingModels { names: string[]; geo(name: string): THREE.BufferGeometry; pick(type: string, faction: Faction | null, biome: Biome, id: number): string | null }

async function build(): Promise<BuildingModels> {
  const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/buildings.glb`);
  gltf.scene.updateMatrixWorld(true);
  const geos = new Map<string, THREE.BufferGeometry>();
  for (const node of gltf.scene.children) {
    const parts: THREE.BufferGeometry[] = [];
    node.traverse((o) => { if ((o as THREE.Mesh).isMesh) parts.push(painted(o as THREE.Mesh)); });
    geos.set(node.name, teamTop(mergeGeometries(parts)!, 0.3));
  }
  const has = (n: string) => geos.has(n);
  return {
    names: [...geos.keys()],
    geo: (name) => geos.get(name)!,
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
  for (const k of Object.keys(g.attributes)) if (!['position', '_cell'].includes(k)) g.deleteAttribute(k);
  g.computeVertexNormals();
  const c = (mesh.material as THREE.MeshStandardMaterial).color, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMask', new THREE.BufferAttribute(new Float32Array(n), 1));
  return g;
}

const STATE_GLSL = `
  uniform highp sampler2D uState; attribute float _cell; attribute float aMask; attribute vec3 aTeamB;
  varying float vDmg; varying float vMaskB; varying vec3 vTeamB; varying vec3 vObjB;
  bool cellAlive(out float dmg) { vec4 s = texelFetch(uState, ivec2(int(_cell + 0.5), gl_InstanceID), 0); dmg = s.g; return s.r > 0.5; }`;

function material(state: THREE.DataTexture) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uState = { value: state };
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

export interface BuildingInstance { cx: number; cz: number; baseY: number; yaw: number; alive: Uint8Array; dmg: Uint8Array; hpd: number; team: [number, number, number] | null }

class Layer {
  mesh: THREE.InstancedMesh; state: Uint8Array; tex: THREE.DataTexture; team: THREE.InstancedBufferAttribute; n = 0;
  constructor(scene: THREE.Scene, geo: THREE.BufferGeometry, cap: number) {
    this.state = new Uint8Array(MAX_CELLS * cap * 4);
    this.tex = new THREE.DataTexture(this.state, MAX_CELLS, cap, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter;
    const g = geo.clone(); this.team = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); g.setAttribute('aTeamB', this.team);
    this.mesh = new THREE.InstancedMesh(g, material(this.tex), cap); this.mesh.customDepthMaterial = depthMaterial(this.tex);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; scene.add(this.mesh);
  }
}

export class BuildingLayers {
  private layers = new Map<string, Layer>(); private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0);
  constructor(scene: THREE.Scene, models: BuildingModels) {
    for (const name of models.names) this.layers.set(name, new Layer(scene, models.geo(name), name.startsWith('house') || name.startsWith('apartment') || name.startsWith('shop') ? 160 : 64));
  }
  begin() { for (const l of this.layers.values()) l.n = 0; }
  add(name: string, b: BuildingInstance): boolean {
    const l = this.layers.get(name);
    if (!l || l.n >= l.mesh.instanceMatrix.count) return false;
    const i = l.n++, row = i * MAX_CELLS * 4;
    this.q.setFromAxisAngle(this.up, -b.yaw); this.m.compose(new THREE.Vector3(b.cx, b.baseY, b.cz), this.q, new THREE.Vector3(1, 1, 1)); l.mesh.setMatrixAt(i, this.m);
    for (let c = 0; c < MAX_CELLS; c++) {
      const on = c < b.alive.length && b.alive[c] === 1;
      l.state[row + c * 4] = on ? 255 : 0; l.state[row + c * 4 + 1] = on ? Math.round(255 * Math.max(b.dmg[c] / 255, b.hpd)) : 0;
    }
    const t = b.team ?? [0, 0, 0]; l.team.setXYZ(i, t[0], t[1], t[2]);
    return true;
  }
  end() {
    for (const l of this.layers.values()) { l.mesh.count = l.n; l.mesh.instanceMatrix.needsUpdate = true; l.tex.needsUpdate = true; l.team.needsUpdate = true; }
  }
}
