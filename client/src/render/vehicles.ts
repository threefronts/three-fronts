import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Mesh names in vehicles.glb: tank_<faction>_hull, tank_<faction>_turret, heli_<faction>. Hull/heli userData carries turretY or tailX/tailY.
export interface Vehicles { geo(name: string): THREE.BufferGeometry; meta(name: string): Record<string, number> }

const BODY_MASK = 0.3, BODY_GREY = 0x7c7c7c;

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
    geos.set(node.name, shadeByHeight(mergeGeometries(parts)!));
    metas.set(node.name, node.userData as Record<string, number>);
  }
  const get = <T>(m: Map<string, T>, name: string) => { const v = m.get(name); if (!v) throw new Error(`vehicles.glb lacks ${name}`); return v; };
  return { geo: (name) => get(geos, name).clone(), meta: (name) => get(metas, name) };
}

function painted(mesh: THREE.Mesh) {
  const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).toNonIndexed(), n = g.attributes.position.count;
  g.deleteAttribute('uv'); g.computeVertexNormals();
  const mat = mesh.material as THREE.MeshStandardMaterial, body = mat.name.endsWith('_Body'), c = body ? new THREE.Color(BODY_GREY) : mat.color;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMask', new THREE.BufferAttribute(new Float32Array(n).fill(body ? BODY_MASK : 0), 1));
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
