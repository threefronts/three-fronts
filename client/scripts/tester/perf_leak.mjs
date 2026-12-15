import { chromium } from '/Users/stevengiesel/.npm/_npx/e41f203b7505f1fb/node_modules/playwright-core/index.mjs';
const port = process.argv[2] ?? '5321', mins = +(process.argv[3] ?? 10);
const b = await chromium.launch({ headless: false, executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', args: ['--mute-audio', '--use-angle=metal', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }); const p = await ctx.newPage(); await p.routeWebSocket(/.*/, () => {});
await p.goto(`http://localhost:${port}/?auto=1&map=dunes&allies=2&enemies=3&ai=hard&ally=hard&seed=7&q=high&spec=1&ffa=1`); await p.waitForFunction(() => window.__game, null, { timeout: 120000 });
await p.evaluate(() => { const g = window.__game; g.client.send({ c: 'speed', v: 4 }); g.stage.autoScale = false; });
const cdp = await ctx.newCDPSession(p);
for (let i = 0; i <= mins * 2; i++) {
  if (i) await p.waitForTimeout(30000);
  await p.evaluate(() => window.gc?.());
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');
  const r = await p.evaluate(() => { const g = window.__game, c = g.client, r = g.stage.renderer.info.memory; return { t: Math.round(c.time), units: c.units.length, wrecks: c.wrecks.length, events: c.events.length, bld: c.buildings.length, unitById: c.unitById.size, dom: document.getElementsByTagName('*').length, fx: g.fx.particleCount, tex: r.textures, geo: r.geometries, chat: c.chat.length }; });
  console.log(JSON.stringify({ min: i / 2, heapMB: +(usedSize / 1048576).toFixed(1), ...r }));
}
await b.close();
