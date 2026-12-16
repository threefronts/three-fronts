import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Mesh names in vehicles.glb: tank_<faction>_hull, tank_<faction>_turret, heli_<faction>. Hull/heli userData carries turretY or tailX/tailY.
export interface Vehicles { geo(name: string): THREE.BufferGeometry; meta(name: string): Record<string, number> }

// team colour is never blended into the paint: it fills the up-facing faces in the top TEAM_BAND of each part (turret roof, deck, upper fuselage)
const TEAM_BAND = 0.22, TEAM_UP = 0.8;
const FACTIONS = ['aegis', 'dominion', 'militia'];
export const VEHICLE_MODELS = [
  ...FACTIONS.flatMap((f) => [`tank_${f}_hull`, `tank_${f}_turret`, `heli_${f}`]),
  'scud_hull', 'scud_gun', 'apc', 'jeep_aegis', 'jeep_militia', 'truck', 'chinook', 'bomber_aegis', 'bomber', 'drone', 'cargo',
];

let loading: Promise<Vehicles> | null = null, ready: Vehicles | null = null;
export const loadVehicles = () => (loading ??= build().then((r) => (ready = r)));
export function vehicles(): Vehicles {
  if (!ready) throw new Error('loadVehicles() must resolve before building the world view');
  return ready;
}

async function build(): Promise<Vehicles> {
  const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/vehicles.glb`);
  gltf.scene.updateMatrixWorld(true);
  const geos = new Map<string, THREE.BufferGeometry>(), metas = new Map<string, Record<string, number>>();
  for (const node of gltf.scene.children) {
    const parts: THREE.BufferGeometry[] = [];
    node.traverse((o) => { if ((o as THREE.Mesh).isMesh) parts.push(painted(o as THREE.Mesh)); });
    geos.set(node.name, teamTop(shadeByHeight(mergeGeometries(parts)!)));
    metas.set(node.name, node.userData as Record<string, number>);
  }
  const missing = VEHICLE_MODELS.filter((n) => !geos.has(n));
  if (missing.length) throw new Error(`vehicles.glb lacks ${missing.join(', ')}`);
  const get = <T>(m: Map<string, T>, name: string) => { const v = m.get(name); if (!v) throw new Error(`vehicles.glb lacks ${name}`); return v; };
  return { geo: (name) => get(geos, name).clone(), meta: (name) => get(metas, name) };
}

function painted(mesh: THREE.Mesh) {
  const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).toNonIndexed(), n = g.attributes.position.count;
  g.deleteAttribute('uv'); g.computeVertexNormals();
  const c = (mesh.material as THREE.MeshStandardMaterial).color;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMask', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aPiv', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  return g;
}

function shadeByHeight(g: THREE.BufferGeometry) {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!, p = g.attributes.position, c = g.attributes.color;
  for (let i = 0; i < p.count; i++) { const ao = 0.62 + 0.38 * Math.min(1, ((p.getY(i) - min.y) / Math.max(1e-3, max.y - min.y)) * 1.6); c.setXYZ(i, c.getX(i) * ao, c.getY(i) * ao, c.getZ(i) * ao); }
  return g;
}

export function teamTop(g: THREE.BufferGeometry, band = TEAM_BAND) {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!, p = g.attributes.position, nrm = g.attributes.normal, m = g.attributes.aMask, cut = max.y - band * (max.y - min.y);
  for (let i = 0; i < p.count; i += 3) {
    const up = nrm.getY(i) > TEAM_UP && nrm.getY(i + 1) > TEAM_UP && nrm.getY(i + 2) > TEAM_UP, high = Math.min(p.getY(i), p.getY(i + 1), p.getY(i + 2)) > cut;
    // the unit shader scales team colour by vertex brightness; 0.2158 is its neutral grey, so the team colour shows unshaded
    if (up && high) for (let k = 0; k < 3; k++) { m.setX(i + k, 1); g.attributes.color.setXYZ(i + k, 0.2158, 0.2158, 0.2158); }
  }
  return g;
}
