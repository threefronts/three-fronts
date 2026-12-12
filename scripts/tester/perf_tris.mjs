import { chromium } from '/Users/stevengiesel/.npm/_npx/e41f203b7505f1fb/node_modules/playwright-core/index.mjs';
const b = await chromium.launch({ headless: false, executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', args: ['--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.goto('http://localhost:5173/?auto=1&map=city&allies=1&enemies=2&ai=hard&ally=hard&seed=7&q=high');
await p.waitForFunction(() => window.__game?.client.time > 3);
await p.waitForTimeout(1500);
console.log(JSON.stringify(await p.evaluate(() => { const g = window.__game, r = []; g.stage.scene.traverse((o) => { if (!o.geometry || !o.visible) return; const ge = o.geometry, n = (ge.index ? ge.index.count : ge.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); if (n > 5000) r.push([o.name || o.type, o.isInstancedMesh ? o.count : 1, Math.round(n), o.castShadow]); }); return r.sort((a, b) => b[2] - a[2]); })));
await b.close();
