// Meshopt-compresses public/models/*.glb in place without quantizing, so loaders keep reading float attributes (about half the download).
// node scripts/compress_glb.mjs [files...]   Needs a global `npm i -g @gltf-transform/cli`; run it after the Blender scripts.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const cli = createRequire(join(execSync('npm root -g').toString().trim(), '@gltf-transform/cli/package.json'));
const load = (m) => import(pathToFileURL(cli.resolve(m)).href);
const [{ NodeIO }, { EXTMeshoptCompression, KHRONOS_EXTENSIONS }, { reorder }, { MeshoptEncoder, MeshoptDecoder }] = await Promise.all(['@gltf-transform/core', '@gltf-transform/extensions', '@gltf-transform/functions', 'meshoptimizer'].map(load));

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions([...KHRONOS_EXTENSIONS, EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const files = process.argv.slice(2);
for (const f of files.length ? files : ['buildings', 'infantry', 'vehicles'].map((n) => `public/models/${n}.glb`)) {
  const doc = await io.read(f);
  if (doc.getRoot().listExtensionsUsed().some((e) => e.extensionName === EXTMeshoptCompression.EXTENSION_NAME)) { console.log('already compressed', f); continue; }
  await doc.transform(reorder({ encoder: MeshoptEncoder }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(f, doc); console.log('compressed', f);
}
