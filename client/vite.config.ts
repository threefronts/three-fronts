import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const OFFLINE_SKIP = /(^|\/)(\.DS_Store|sw\.js|.*\.md)$/;
const filesUnder = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(join(dir, e.name)) : [join(dir, e.name)]));

const offlineServiceWorker = (): Plugin => {
  let outDir = '';
  return {
    name: 'offline-service-worker',
    apply: 'build',
    configResolved: (c) => void (outDir = c.build.outDir),
    closeBundle() {
      const assets = filesUnder(outDir).map((f) => relative(outDir, f).split('\\').join('/')).filter((f) => !OFFLINE_SKIP.test(f)).sort();
      const version = createHash('sha256').update(assets.map((f) => f + readFileSync(join(outDir, f)).length).join()).digest('hex').slice(0, 12);
      const sw = readFileSync('src/sw.js', 'utf8').replace('__VERSION__', version).replace('__ASSETS__', JSON.stringify(['./', ...assets]));
      writeFileSync(join(outDir, 'sw.js'), sw);
    },
  };
};

export default defineConfig({ base: './', server: { port: 5173 }, build: { target: 'es2022' }, plugins: [offlineServiceWorker()] });
