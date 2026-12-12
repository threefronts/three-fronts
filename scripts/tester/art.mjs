import { chromium } from '/Users/stevengiesel/.npm/_npx/e41f203b7505f1fb/node_modules/playwright-core/index.mjs';
const OUT = process.argv[2], TAG = process.argv[3] ?? 'art', NIGHT = process.argv[4] === 'night';
const b = await chromium.launch({ headless: false, executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', args: ['--use-angle=metal', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--window-size=1600,1000'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && console.log('CONSOLE', m.text()));
await p.goto('http://localhost:5173/'); await p.waitForTimeout(1800); await p.screenshot({ path: `${OUT}/${TAG}-title.png` });
await p.click('[data-a=play]'); await p.waitForTimeout(1200); await p.screenshot({ path: `${OUT}/${TAG}-lobby.png` });
for (const [map, fac] of [['valley', 'dominion'], ['city', 'aegis'], ['dunes', 'militia']]) {
  await p.goto(`http://localhost:5173/?auto=1&map=${map}&fac=${fac}&seed=3`);
  await p.waitForFunction(() => window.__game); await p.waitForTimeout(1500);
  if (NIGHT) await p.evaluate(() => { const st = window.__game.stage; st.cycle = { ...st.cycle, start: 0.74 }; });
  await p.evaluate(() => {
    const g = window.__game, c = g.client, hq = c.buildings.find((x) => x.type === 'hq' && x.owner === 0), x = hq.cx + 26, z = hq.cz + 26;
    g.stage.ratio = g.stage.targetRatio; g.stage.resize(); g.stage.autoScale = false;
    g.stage.target.x = x - 6; g.stage.target.z = z - 6; g.stage.zoomGoal = 58;
    const sp = (pid, kind, n, dx, dz) => c.send({ c: 'debug', op: 'spawn', pid, kind, n, x: x + dx, z: z + dz });
    sp(0, 'tank', 5, -8, 0); sp(0, 'squad', 4, -10, 6); sp(0, 'rpg', 3, -6, -6); sp(1, 'tank', 5, 14, 4); sp(1, 'squad', 4, 16, -4); sp(1, 'heli', 2, 12, 0);
    setTimeout(() => { c.send({ c: 'move', ids: c.units.filter((u) => u.owner === 0 && u.kind !== 'builder').map((u) => u.id), x: x + 4, z, attack: true }); }, 800);
  });
  await p.waitForTimeout(6500);
  await p.screenshot({ path: `${OUT}/${TAG}-${map}-${fac}.png` });
}
await b.close(); console.log('done');
