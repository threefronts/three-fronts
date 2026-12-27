import * as THREE from 'three';
import { loadGlb, shareGeometry, indexVertices } from './glb';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type InfantryKind = 'rifle' | 'rpg' | 'sniper' | 'medic' | 'worker';
type Faction = 'aegis' | 'dominion' | 'militia';
export interface Skin { glsl: string; uniforms: Record<string, THREE.IUniform> }
export interface Infantry { geo(kind: InfantryKind, faction: Faction): THREE.BufferGeometry; skin(kind: InfantryKind): Skin }

const RIFLE: Record<Faction, string> = { aegis: 'W_M4', dominion: 'W_QBZ', militia: 'W_AK' };
const ARMOUR = ['G_Helmet', 'G_Vest'];
const gearFor = (kind: InfantryKind, faction: Faction) =>
  kind === 'worker' ? ['G_Wrap'] : kind === 'medic' ? [...ARMOUR, 'G_Bag', 'W_Pistol'] : [...ARMOUR, kind === 'rpg' ? (faction === 'aegis' ? 'W_JAV' : 'W_RPG') : kind === 'sniper' ? 'W_Sniper' : RIFLE[faction]];
const SLOTS = { soldier: ['Idle', 'Shoot', 'Run', 'RunShoot', 'Crouch', 'Death'], launcher: ['L_Idle', 'L_Shoot', 'L_Run', 'L_RunShoot', 'L_Crouch', 'Death'], medic: ['P_Idle', 'P_Shoot', 'U_Run', 'U_Run', 'Work', 'Death'], worker: ['U_Idle', 'Work', 'U_Run', 'U_Run', 'Work', 'Death'] };
export const INFANTRY_CLIPS = [...new Set(Object.values(SLOTS).flat())];
export const INFANTRY_PARTS = [...new Set(['W_Sniper', 'W_RPG', 'W_JAV', ...Object.values(RIFLE), ...ARMOUR, 'G_Wrap', 'G_Bag', 'W_Pistol'])];
const clipSet = (kind: InfantryKind) => (kind === 'medic' || kind === 'worker' ? kind : kind === 'rpg' ? 'launcher' : 'soldier');
const FPS = 60, HEIGHT = 1.25, PHASE_PER_M = 2.4, LOD_CELL = 0.05;
// drawn well above true scale next to vehicles, as in C&C Generals, so soldiers stay readable at game zoom
export const UNIT_SCALE = 1.37;
// camo parts are re-greyed so the camo shader sets their hue; mask 1 = pure team colour
type Paint = Record<string, [mask: number, greyOrColour: number]>;
const SOLDIER_PAINT: Paint = { Uniform_Top: [0.55, 0x8e8e8e], Uniform_Pants: [0.3, 0x747474], Helmet: [1, 0xb4b4b4], Vest: [1, 0xa0a0a0] };
const PAINT: Record<InfantryKind, Paint> = {
  rifle: SOLDIER_PAINT, rpg: SOLDIER_PAINT, sniper: SOLDIER_PAINT,
  medic: { ...SOLDIER_PAINT, Vest: [0, 0xdedbd2] },
  worker: { Uniform_Top: [0, 0xc4ad84], Uniform_Pants: [0, 0x7e705a] },
};

let loading: Promise<Infantry> | null = null, ready: Infantry | null = null;
export const loadInfantry = () => (loading ??= bake().then((r) => (ready = r)));
export function infantry(): Infantry {
  if (!ready) throw new Error('loadInfantry() must resolve before building the world view');
  return ready;
}

type Part = { g: THREE.BufferGeometry; tag: string; mat: string; color: THREE.Color };

async function bake(): Promise<Infantry> {
  const gltf = await loadGlb('infantry'), root = gltf.scene;
  const skinned: THREE.SkinnedMesh[] = [], rigid: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned.push(o as THREE.SkinnedMesh); else if ((o as THREE.Mesh).isMesh) rigid.push(o as THREE.Mesh); });
  const skeleton = skinned[0].skeleton, bones = skeleton.bones;
  skeleton.pose(); root.updateMatrixWorld(true);

  const boneOf = (o: THREE.Object3D) => { let p = o.parent; while (p && !(p as THREE.Bone).isBone) p = p.parent; return p ? bones.indexOf(p as THREE.Bone) : 0; };
  const tagOf = (o: THREE.Object3D | null): string => (!o ? '' : /^[WG]_[A-Za-z0-9]+/.exec(o.name)?.[0] ?? tagOf(o.parent));
  const parts: Part[] = [];
  const add = (mesh: THREE.Mesh, toWorld: THREE.Matrix4, bone: number | null) => {
    const src = mesh.geometry, g = new THREE.BufferGeometry(), n = src.attributes.position.count;
    g.setAttribute('position', src.attributes.position.clone().applyMatrix4(toWorld));
    g.setAttribute('normal', src.attributes.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(toWorld)));
    if (src.index) g.setIndex(src.index.clone());
    const bi = new Float32Array(n * 4), bw = new Float32Array(n * 4);
    if (bone === null) {
      const si = src.attributes.skinIndex, sw = src.attributes.skinWeight, own = (mesh as THREE.SkinnedMesh).skeleton.bones;
      for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { bi[i * 4 + k] = bones.indexOf(own[si.getComponent(i, k)]); bw[i * 4 + k] = sw.getComponent(i, k); }
    } else for (let i = 0; i < n; i++) { bi[i * 4] = bone; bw[i * 4] = 1; }
    g.setAttribute('aBone', new THREE.BufferAttribute(bi, 4)); g.setAttribute('aWeight', new THREE.BufferAttribute(bw, 4));
    const mat = mesh.material as THREE.MeshStandardMaterial;
    parts.push({ g: g.index ? g.toNonIndexed() : g, tag: tagOf(mesh), mat: mat.name.replace(/\.\d+$/, ''), color: mat.color.clone() });
  };
  for (const m of skinned) add(m, m.bindMatrix, null);
  for (const m of rigid) add(m, m.matrixWorld, boneOf(m));

  const box = new THREE.Box3();
  for (const p of parts) if (!p.tag) { p.g.computeBoundingBox(); box.union(p.g.boundingBox!); }
  const s = HEIGHT / (box.max.y - box.min.y), ctr = box.getCenter(new THREE.Vector3());
  const G = new THREE.Matrix4().makeRotationY(Math.PI / 2).multiply(new THREE.Matrix4().makeScale(s, s, s)).multiply(new THREE.Matrix4().makeTranslation(-ctr.x, -box.min.y, -ctr.z)), Gi = G.clone().invert();
  for (const p of parts) p.g.applyMatrix4(G);

  const geos = new Map<string, THREE.BufferGeometry>(), lods = new Map<string, THREE.BufferGeometry>();
  const geo = (kind: InfantryKind, faction: Faction) => {
    const gear = gearFor(kind, faction), key = `${kind}:${gear.join()}`;
    if (!geos.has(key)) { const g = mergeGeometries(parts.filter((p) => !p.tag || gear.includes(p.tag)).map((p) => painted(p, PAINT[kind])))!; geos.set(key, indexVertices(g)); lods.set(key, indexVertices(clustered(g, LOD_CELL))); }
    const g = shareGeometry(geos.get(key)!); g.userData = { lod: shareGeometry(lods.get(key)!) }; return g;
  };

  const mixer = new THREE.AnimationMixer(root), names = INFANTRY_CLIPS;
  const clips = names.map((n) => { const c = gltf.animations.find((a) => a.name === n); if (!c) throw new Error(`infantry.glb lacks clip ${n}`); return c; });
  const rows = clips.reduce((a, c) => a + Math.max(2, Math.round(c.duration * FPS)), 0), W = bones.length * 4;
  const data = new Float32Array(W * rows * 4), table = new Map<string, THREE.Vector4>(), M = new THREE.Matrix4(), foot = bones.findIndex((b) => b.name === 'foot_l');
  let row = 0, stride = 1;
  for (const c of clips) {
    const frames = Math.max(2, Math.round(c.duration * FPS)), action = mixer.clipAction(c);
    mixer.stopAllAction(); action.reset().play();
    let fMin = Infinity, fMax = -Infinity;
    for (let f = 0; f < frames; f++, row++) {
      mixer.setTime(f / FPS); root.updateMatrixWorld(true);
      for (let b = 0; b < bones.length; b++) {
        M.multiplyMatrices(G, bones[b].matrixWorld).multiply(skeleton.boneInverses[b]).multiply(Gi);
        data.set(M.elements, (row * W + b * 4) * 4);
      }
      if (c.name === 'Run' && foot >= 0) { const x = new THREE.Vector3().setFromMatrixPosition(bones[foot].matrixWorld).applyMatrix4(G).x; fMin = Math.min(fMin, x); fMax = Math.max(fMax, x); }
    }
    if (c.name === 'Run' && fMax > fMin) stride = 2 * (fMax - fMin) * UNIT_SCALE;
    table.set(c.name, new THREE.Vector4(row - frames, frames, FPS, c.name === 'Death' ? 0 : 1));
  }
  const tex = new THREE.DataTexture(Uint16Array.from(data, (x) => THREE.DataUtils.toHalfFloat(x)), W, rows, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const shared = { uBones: { value: tex }, uRunK: { value: clips[names.indexOf('Run')].duration / (PHASE_PER_M * stride) } };
  const skins = new Map<string, Skin>();
  const skin = (kind: InfantryKind) => {
    const set = clipSet(kind);
    if (!skins.has(set)) skins.set(set, { glsl: SKIN_GLSL, uniforms: { ...shared, uClip: { value: SLOTS[set].map((n) => table.get(n)!) } } });
    return skins.get(set)!;
  };
  return { geo, skin };
}

// ponytail: vertex clustering per dominant bone (so limbs never weld across joints); crude, but a soldier is ~20 px tall at LOD zoom. meshoptimizer's simplifier if it ever shows.
function clustered(g: THREE.BufferGeometry, cell: number) {
  const p = g.attributes.position, bone = g.attributes.aBone, rep = new Map<string, number>(), ids = new Int32Array(p.count), keep: number[] = [];
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) / cell)},${Math.round(p.getY(i) / cell)},${Math.round(p.getZ(i) / cell)},${bone.getX(i)}`; let r = rep.get(k); if (r === undefined) rep.set(k, (r = i)); ids[i] = r; }
  for (let i = 0; i < p.count; i += 3) { const a = ids[i], b = ids[i + 1], c = ids[i + 2]; if (a !== b && b !== c && a !== c) keep.push(a, b, c); }
  const out = new THREE.BufferGeometry();
  for (const [k, at] of Object.entries(g.attributes)) {
    const n = at.itemSize, src = at.array as Float32Array, dst = new Float32Array(keep.length * n);
    keep.forEach((v, j) => { for (let c = 0; c < n; c++) dst[j * n + c] = src[v * n + c]; });
    out.setAttribute(k, new THREE.BufferAttribute(dst, n));
  }
  return out;
}

function painted(p: Part, paint: Paint) {
  const g = p.g.clone(), n = g.attributes.position.count, [mask, hex] = paint[p.mat] ?? [0, -1], c = hex < 0 ? p.color : new THREE.Color(hex);
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const t = Math.min(1, Math.max(0, g.attributes.position.getY(i) / HEIGHT)), ao = 0.72 + 0.28 * t * t * (3 - 2 * t); col.set([c.r * ao, c.g * ao, c.b * ao], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMask', new THREE.BufferAttribute(new Float32Array(n).fill(mask), 1));
  g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aPiv', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  return g;
}

// uClip follows SLOTS. aAnim = (walk phase | death seconds, move 0..1 | -1 dying, seed, aim 0..1); aPose > 0 crouches (prone has no clip yet).
export const SKIN_GLSL = `
  uniform highp sampler2D uBones; uniform vec4 uClip[6]; uniform float uRunK;
  attribute vec4 aBone; attribute vec4 aWeight;
  mat4 boneAt(float row, float b) { ivec2 p = ivec2(int(b) * 4, int(row)); return mat4(texelFetch(uBones, p, 0), texelFetch(uBones, p + ivec2(1, 0), 0), texelFetch(uBones, p + ivec2(2, 0), 0), texelFetch(uBones, p + ivec2(3, 0), 0)); }
  float clipRow(vec4 c, float t) { float f = t * c.z; return c.x + floor(c.w > 0.5 ? mod(f, c.y) : min(f, c.y - 1.0)); }
  void addPose(inout mat4 s, float w, float row) {
    if (w < 0.002) return;
    s += w * (aWeight.x * boneAt(row, aBone.x) + aWeight.y * boneAt(row, aBone.y) + aWeight.z * boneAt(row, aBone.z) + aWeight.w * boneAt(row, aBone.w));
  }
  mat4 skinMatrix(vec4 anim, float pose) {
    mat4 s = mat4(0.0);
    if (anim.y < -0.5) { addPose(s, 1.0, clipRow(uClip[5], anim.x)); return s; }
    float mv = clamp(anim.y, 0.0, 1.0), aim = clamp(anim.w, 0.0, 1.0), crouch = clamp(pose, 0.0, 1.0) * (1.0 - mv);
    float idle = uTime + fract(anim.z * 7.31) * 9.0, run = anim.x * uRunK;
    float still = (1.0 - mv) * (1.0 - crouch);
    addPose(s, still * (1.0 - aim), clipRow(uClip[0], idle));
    addPose(s, still * aim, clipRow(uClip[1], idle * 1.0));
    addPose(s, crouch, clipRow(uClip[4], idle));
    addPose(s, mv * (1.0 - aim), clipRow(uClip[2], run));
    addPose(s, mv * aim, clipRow(uClip[3], run));
    return s;
  }`;

export function skinnedDepthMaterial(skin: Skin, time: THREE.IUniform) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, skin.uniforms, { uTime: time });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; attribute vec4 aAnim; attribute float aPose;\n${skin.glsl}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = (skinMatrix(aAnim, aPose) * vec4(position, 1.0)).xyz;');
  };
  return m;
}
