// Replaces the models in <target.glb> that <part.glb> also holds (matched by top-level node name) and adds its new ones, so one
// rebuilt model (e.g. ONLY=hq_aegis buildings_glb.py, then building_lods.py) lands in the shipped file without rebuilding the rest.
// node scripts/merge_glb.mjs public/models/buildings.glb <part.glb>   Needs the same global @gltf-transform/cli as compress_glb.mjs.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const cli = createRequire(join(execSync('npm root -g').toString().trim(), '@gltf-transform/cli/package.json'));
const load = (m) => import(pathToFileURL(cli.resolve(m)).href);
const [{ NodeIO }, { EXTMeshoptCompression, KHRONOS_EXTENSIONS }, { mergeDocuments, prune, reorder, unpartition }, { MeshoptEncoder, MeshoptDecoder }] = await Promise.all(['@gltf-transform/core', '@gltf-transform/extensions', '@gltf-transform/functions', 'meshoptimizer'].map(load));

const [target, part] = process.argv.slice(2);
if (!target || !part) { console.error('usage: node scripts/merge_glb.mjs <target.glb> <part.glb>'); process.exit(1); }
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions([...KHRONOS_EXTENSIONS, EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(target), add = await io.read(part);
const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
const names = new Set(add.getRoot().listScenes().flatMap((s) => s.listChildren().map((n) => n.getName())));
for (const n of scene.listChildren()) if (names.has(n.getName())) { console.log('replace', n.getName()); n.dispose(); }
const map = mergeDocuments(doc, add);
for (const s of add.getRoot().listScenes()) { const copy = map.get(s); for (const n of copy.listChildren()) scene.addChild(n); copy.dispose(); }
await doc.transform(unpartition(), prune(), reorder({ encoder: MeshoptEncoder }));
await io.write(target, doc); console.log('merged', [...names].join(', '), 'into', target);
