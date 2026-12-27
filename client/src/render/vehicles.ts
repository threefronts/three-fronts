import * as THREE from 'three';
import { loadGlb, shareGeometry, indexVertices } from './glb';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface Vehicles { geo(name: string): THREE.BufferGeometry; meta(name: string): Record<string, number> }

const TEAM_BAND = 0.22, TEAM_UP = 0.8, STRIPE_SIDE = 0.35, STRIPE_FLAT = 0.75, STRIPE_FROM = 0.4, STRIPE_TO = 0.9, STRIPE_H = 0.18, STRIPE_MIN = 0.3, STRIPE_MAX = 0.45;
const FACTIONS = ['aegis', 'dominion', 'militia'];
const SEEN_FROM_ABOVE = ['bomber_aegis', 'bomber', 'drone', 'cargo'];
const ROUNDED_TURRET = /_turret$|_gun$|_missile$/, BARREL = /_turret$|_gun$/, LOD_SUFFIX = /_lod$/;
export const VEHICLE_MODELS = [
  ...FACTIONS.flatMap((f) => [`tank_${f}_hull`, `tank_${f}_turret`, `heli_${f}`]),
  'scud_hull', 'scud_gun', 'scud_missile', 'apc', 'jeep_aegis', 'jeep_militia', 'truck', 'dozer', 'chinook', 'bomber_aegis', 'bomber', 'drone', 'cargo',
  ...['how_aegis', 'aa_dominion', 'hunter'].flatMap((k) => [`${k}_hull`, `${k}_turret`]), 'how_dominion_hull', 'how_dominion_gun', 'jeep_dominion', 'apc_dominion', 'vbied',
];

// vehicles whose side stripe is hidden from the front get player colour on the bonnet or rear deck too: x from, x to, half width
const TOP_PATCH: Record<string, [number, number, number]> = { jeep_aegis: [0.9, 1.7, 0.5], apc: [0.2, 1.1, 0.5], how_aegis_turret: [-1.3, -0.5, 0.5] };
const TEAM_PATCH_PART = 20;

let loading: Promise<Vehicles> | null = null, ready: Vehicles | null = null;
export const loadVehicles = () => (loading ??= build().then((r) => (ready = r)));
export function vehicles(): Vehicles {
  if (!ready) throw new Error('loadVehicles() must resolve before building the world view');
  return ready;
}

async function build(): Promise<Vehicles> {
  const gltf = await loadGlb('vehicles');
  gltf.scene.updateMatrixWorld(true);
  const geos = new Map<string, THREE.BufferGeometry>(), metas = new Map<string, Record<string, number>>();
  for (const node of gltf.scene.children) {
    const meshes: THREE.Mesh[] = [];
    node.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    const g = shadeByHeight(mergeGeometries(meshes.map(painted))!), base = node.name.replace(LOD_SUFFIX, '');
    if (node.userData.barrelX !== undefined) markBarrel(g, meshes, node.userData.barrelX, node.userData.barrelY);
    if (markSourceTeam(g, meshes)) geos.set(node.name, g);
    else { const striped = SEEN_FROM_ABOVE.includes(base) ? teamTop(g) : teamStripe(g, ROUNDED_TURRET.test(base) ? Infinity : node.userData.turretY); geos.set(node.name, BARREL.test(base) ? teamMuzzle(striped) : striped); }
    const patch = TOP_PATCH[base]; if (patch) teamPatch(geos.get(node.name)!, ...patch);
    metas.set(node.name, node.userData as Record<string, number>);
  }
  for (const [name, g] of geos) geos.set(name, indexVertices(g));
  const missing = VEHICLE_MODELS.filter((n) => !geos.has(n));
  if (missing.length) throw new Error(`vehicles.glb lacks ${missing.join(', ')}`);
  const get = <T>(m: Map<string, T>, name: string) => { const v = m.get(name); if (!v) throw new Error(`vehicles.glb lacks ${name}`); return v; };
  const withLod = (name: string) => { const g = shareGeometry(get(geos, name)), low = geos.get(name + '_lod'); g.userData = low ? { lod: shareGeometry(low) } : {}; return g; };
  return { geo: withLod, meta: (name) => get(metas, name) };
}

function painted(mesh: THREE.Mesh) {
  const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).toNonIndexed(), n = g.attributes.position.count;
  g.deleteAttribute('uv'); g.computeVertexNormals();
  const c = (mesh.material as THREE.MeshStandardMaterial).color, baked = g.attributes.color;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set(baked ? [c.r * baked.getX(i), c.g * baked.getY(i), c.b * baked.getZ(i)] : [c.r, c.g, c.b], i * 3);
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

const UNIT_SHADER_NEUTRAL_GREY = 0.2158;
const faceLum = (g: THREE.BufferGeometry, i: number) => { const c = g.attributes.color; let s = 0; for (let k = 0; k < 3; k++) s += 0.299 * c.getX(i + k) + 0.587 * c.getY(i + k) + 0.114 * c.getZ(i + k); return s / 3; };
// keeps each face's paint/AO brightness relative to the painted area's mean, so team colour shades like the model instead of a flat decal
function markTeam(g: THREE.BufferGeometry, faces: number[]) {
  const mean = faces.reduce((s, i) => s + faceLum(g, i), 0) / Math.max(1, faces.length);
  for (const i of faces) {
    const v = UNIT_SHADER_NEUTRAL_GREY * Math.min(1.2, Math.max(0.65, faceLum(g, i) / Math.max(1e-3, mean)));
    for (let k = 0; k < 3; k++) { g.attributes.aMask.setX(i + k, 1); g.attributes.color.setXYZ(i + k, v, v, v); }
  }
}

// the shader colours only the aPiv.xy height band of these faces, so stripe edges stay straight across coarse faces
const TEAM_STRIPE_PART = 19;
export function teamStripe(g: THREE.BufferGeometry, hullDeckY = Infinity) {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!, p = g.attributes.position, nrm = g.attributes.normal, H = Math.min(max.y, hullDeckY) - min.y, bins = 40, area = new Float32Array(bins);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), side: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    if (Math.abs(nrm.getZ(i)) < STRIPE_SIDE || Math.abs(nrm.getY(i)) > STRIPE_FLAT) continue;
    const facesOutward = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) * nrm.getZ(i) > 0;
    if (!facesOutward) continue;
    side.push(i);
    const h = ((p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3 - min.y) / H;
    if (h < STRIPE_FROM || h > STRIPE_TO) continue;
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    area[Math.min(bins - 1, Math.floor(h * bins))] += b.sub(a).cross(c.sub(a)).length();
  }
  const span = Math.max(1, Math.round((Math.min(STRIPE_MAX, Math.max(STRIPE_MIN, STRIPE_H * H)) / H) * bins));
  let best = 0, at = 0;
  for (let s = 0; s + span <= bins; s++) { let sum = 0; for (let k = s; k < s + span; k++) sum += area[k]; if (sum > best) { best = sum; at = s; } }
  if (!best) return g;
  const y0 = min.y + (at / bins) * H, y1 = min.y + ((at + span) / bins) * H;
  for (const i of side) {
    if (Math.max(p.getY(i), p.getY(i + 1), p.getY(i + 2)) < y0 || Math.min(p.getY(i), p.getY(i + 1), p.getY(i + 2)) > y1) continue;
    for (let k = 0; k < 3; k++) { g.attributes.aPart.setX(i + k, TEAM_STRIPE_PART); g.attributes.aPiv.setXYZ(i + k, y0, y1, 0); }
  }
  return g;
}

// barrels point along x; the muzzle is the far end of whichever side reaches further from the pivot
function teamMuzzle(g: THREE.BufferGeometry, tip = 0.07) {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!, p = g.attributes.position, d = max.x > -min.x ? 1 : -1, end = d > 0 ? max.x : min.x, from = end - d * tip * (max.x - min.x), faces: number[] = [];
  for (let i = 0; i < p.count; i += 3) if (Math.min(d * p.getX(i), d * p.getX(i + 1), d * p.getX(i + 2)) >= d * from) faces.push(i);
  markTeam(g, faces);
  return g;
}

// only faces that see the sky; the shader trims the patch to a straight-edged rectangle
function teamPatch(g: THREE.BufferGeometry, x0: number, x1: number, halfWidth: number) {
  const p = g.attributes.position, nrm = g.attributes.normal, { aPart, aPiv } = g.attributes;
  for (let i = 0; i < p.count; i += 3) {
    const xs = [p.getX(i), p.getX(i + 1), p.getX(i + 2)], zs = [p.getZ(i), p.getZ(i + 1), p.getZ(i + 2)];
    if (nrm.getY(i) < 0.6 || aPart.getX(i) !== 0 || Math.max(...xs) < x0 || Math.min(...xs) > x1 || Math.min(...zs) > halfWidth || Math.max(...zs) < -halfWidth) continue;
    for (let k = 0; k < 3; k++) { aPart.setX(i + k, TEAM_PATCH_PART); aPiv.setXYZ(i + k, x0, x1, halfWidth); }
  }
}

export function teamTop(g: THREE.BufferGeometry, band = TEAM_BAND, minUp = TEAM_UP) {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!, p = g.attributes.position, nrm = g.attributes.normal, cut = max.y - band * (max.y - min.y), faces: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    const up = nrm.getY(i) > minUp && nrm.getY(i + 1) > minUp && nrm.getY(i + 2) > minUp, high = Math.min(p.getY(i), p.getY(i + 1), p.getY(i + 2)) > cut;
    if (up && high) faces.push(i);
  }
  markTeam(g, faces);
  return g;
}

function facesOf(meshes: THREE.Mesh[], material: string) {
  const faces: number[] = []; let o = 0;
  for (const m of meshes) {
    const n = m.geometry.index?.count ?? m.geometry.attributes.position.count;
    if ((m.material as THREE.Material).name.includes(material)) for (let i = 0; i < n; i += 3) faces.push(o + i);
    o += n;
  }
  return faces;
}

// faces of meshes whose material name holds "team" (team*, team_barrel; marked in the source model, see scripts/blender/team.py); false when there are none
export function markSourceTeam(g: THREE.BufferGeometry, meshes: THREE.Mesh[]) {
  const faces = facesOf(meshes, 'team');
  if (faces.length) markTeam(g, faces);
  return faces.length > 0;
}

// barrel* faces recoil and elevate around the trunnion (x, y) in the shader, like the procedural barrels (aPart 5)
function markBarrel(g: THREE.BufferGeometry, meshes: THREE.Mesh[], x: number, y: number) {
  for (const i of facesOf(meshes, 'barrel')) for (let k = 0; k < 3; k++) { g.attributes.aPart.setX(i + k, 5); g.attributes.aPiv.setXYZ(i + k, x, y, 0); }
}
