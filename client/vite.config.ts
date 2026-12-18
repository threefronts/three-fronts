import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const gitVersion = () => { try { return execSync('git describe --tags --match "v*"', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return 'dev'; } };
const OFFLINE_SKIP = /(^|\/)(\.DS_Store|sw\.js|.*\.md)$/;
const filesUnder = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(join(dir, e.name)) : [join(dir, e.name)]));

const offlineServiceWorker = (): Plugin => {
  let outDir = '';
  return {
    name: 'offline-service-worker',
    apply: 'build',
    configResolved: (c) => void (outDir = c.build.outDir),
    closeBundle() {
      copyFileSync('../CHANGELOG.md', join(outDir, 'CHANGELOG.md'));
      const assets = filesUnder(outDir).map((f) => relative(outDir, f).split('\\').join('/')).filter((f) => !OFFLINE_SKIP.test(f)).sort();
      const version = createHash('sha256').update(assets.map((f) => f + readFileSync(join(outDir, f)).length).join()).digest('hex').slice(0, 12);
      const sw = readFileSync('src/sw.js', 'utf8').replace('__VERSION__', version).replace('__ASSETS__', JSON.stringify(['./', ...assets].map((f) => { const b = readFileSync(join(outDir, f === './' ? 'index.html' : f)); return [f, b.length, createHash('sha256').update(b).digest('hex').slice(0, 16)]; })));
      writeFileSync(join(outDir, 'sw.js'), sw);
    },
  };
};

export default defineConfig({ base: './', server: { port: 5173 }, build: { target: 'es2022' }, define: { __APP_VERSION__: JSON.stringify(process.env.APP_VERSION ?? gitVersion()) }, plugins: [offlineServiceWorker()] });
