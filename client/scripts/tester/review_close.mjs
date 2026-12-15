import { chromium } from '/Users/stevengiesel/.npm/_npx/e41f203b7505f1fb/node_modules/playwright-core/index.mjs';
const OUT = process.argv[2];
const b = await chromium.launch({ headless: false, executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', args: ['--use-angle=metal', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--window-size=1600,1000'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('ERR', e.message));
for (const [map, fac, night, zoom] of [['ridge', 'aegis', false, 30], ['valley', 'dominion', true, 30], ['city', 'militia', false, 170]]) {
  await p.goto(`http://localhost:5173/?auto=1&map=${map}&fac=${fac}&seed=3`);
  await p.waitForFunction(() => window.__game); await p.waitForTimeout(1500);
  await p.evaluate(([night, zoom]) => {
    const g = window.__game, c = g.client, hq = c.buildings.find((x) => x.type === 'hq' && x.owner === 0), x = hq.cx + 26, z = hq.cz + 26;
    if (night) g.stage.cycle = { ...g.stage.cycle, start: 0.74 };
    g.stage.autoScale = false; g.stage.target.x = x - 4; g.stage.target.z = z - 2; g.stage.zoomGoal = zoom;
    const sp = (pid, kind, n, dx, dz) => c.send({ c: 'debug', op: 'spawn', pid, kind, n, x: x + dx, z: z + dz });
    sp(0, 'tank', 3, -6, 0); sp(0, 'squad', 3, -8, 4); sp(0, 'rpg', 2, -4, -4); sp(0, 'howitzer', 1, -9, -3); sp(1, 'tank', 3, 8, 3); sp(1, 'squad', 3, 10, -2); sp(1, 'heli', 1, 6, 0);
    setTimeout(() => c.send({ c: 'move', ids: c.units.filter((u) => u.owner === 0 && u.kind !== 'builder').map((u) => u.id), x: x + 2, z, attack: true }), 800);
  }, [night, zoom]);
  await p.waitForTimeout(5500);
  await p.screenshot({ path: `${OUT}/rc-${map}-${night ? 'n' : 'd'}-${zoom}.png` });
}
await b.close();
