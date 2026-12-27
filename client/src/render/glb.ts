import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export const loadGlb = (name: string) => loader.loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`);

// own attribute slots over the same arrays: each mesh adds its instance attributes without copying the model
export function shareGeometry(base: THREE.BufferGeometry) {
  const g = new THREE.BufferGeometry().setIndex(base.index);
  for (const name in base.attributes) g.setAttribute(name, base.attributes[name]);
  return g;
}

// three's mergeVertices with numeric instead of string keys: the string version doubled the load time
export function indexVertices(g: THREE.BufferGeometry) {
  const names = Object.keys(g.attributes), attrs = names.map((k) => g.attributes[k] as THREE.BufferAttribute), count = attrs[0].count;
  const width = attrs.reduce((sum, a) => sum + a.itemSize, 0), keys = new Int32Array(count * width), index = new Uint32Array(count), first = new Uint32Array(count);
  let size = 1; while (size < count * 2) size *= 2;
  const table = new Int32Array(size).fill(-1);
  let unique = 0;
  for (let i = 0; i < count; i++) {
    const at = unique * width; let k = at, hash = 0x811c9dc5;
    for (const a of attrs) for (let c = 0; c < a.itemSize; c++) { const v = Math.round(a.array[i * a.itemSize + c] * 1e4); keys[k++] = v; hash = Math.imul(hash ^ v, 0x01000193); }
    let slot = (hash >>> 0) & (size - 1);
    for (;;) {
      const found = table[slot];
      if (found < 0) { table[slot] = unique; first[unique] = i; index[i] = unique++; break; }
      let c = 0; while (c < width && keys[found * width + c] === keys[at + c]) c++;
      if (c === width) { index[i] = found; break; }
      slot = (slot + 1) & (size - 1);
    }
  }
  const out = new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(unique > 65535 ? index : new Uint16Array(index), 1));
  attrs.forEach((a, n) => {
    const Type = a.array.constructor as new (length: number) => THREE.TypedArray, array = new Type(unique * a.itemSize);
    for (let i = 0; i < unique; i++) for (let c = 0; c < a.itemSize; c++) array[i * a.itemSize + c] = a.array[first[i] * a.itemSize + c];
    out.setAttribute(names[n], new THREE.BufferAttribute(array, a.itemSize, a.normalized));
  });
  return out;
}
