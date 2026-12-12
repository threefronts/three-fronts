import { chromium } from '/Users/stevengiesel/.npm/_npx/e41f203b7505f1fb/node_modules/playwright-core/index.mjs';
const OUT = process.argv[2];
const b = await chromium.launch({ headless: false, executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', args: ['--use-angle=metal', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--window-size=1600,1000'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
p.on('pageerror', (e) => console.log('ERR', e.message));
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });

await p.goto('http://localhost:5173/'); await p.waitForTimeout(1500);
await p.locator('.seat').nth(0).locator('.csel').nth(1).click(); await p.waitForTimeout(300); await shot('01-lobby-faction-dropdown');
await p.keyboard.press('Escape');

for (const fac of ['aegis', 'dominion', 'militia']) {
  await p.goto(`http://localhost:5173/?auto=1&map=valley&fac=${fac}&efac=dominion&seed=3`);
  await p.waitForFunction(() => window.__game); await p.waitForTimeout(1500);
  await p.evaluate(async (fac) => {
    const g = window.__game, c = g.ctx, cl = c.client, hq = cl.buildings.find((x) => x.type === 'hq' && x.owner === 0);
    const { checkPlacement } = await import('/src/sim/placement.ts');
    cl.send({ c: 'debug', op: 'money', pid: 0, v: 9000 }); cl.send({ c: 'debug', op: 'spawn', pid: 0, kind: 'builder', n: 3, x: hq.cx + 14, z: hq.cz + 14 });
    await new Promise((r) => setTimeout(r, 400));
    const bs = cl.units.filter((u) => u.owner === 0 && u.kind === 'builder').map((u) => u.id), used = [];
    const place = (t, r0, k) => { const env = cl.placeEnv(c.cfg), d = c.cfg.buildings[t]; env.rects.push(...used); for (let r = r0; r < r0 + 40; r += 3) for (let a = 0.3; a < 6.28; a += 0.35) { const x = hq.cx + Math.cos(a) * r, z = hq.cz + Math.sin(a) * r, res = checkPlacement(env, d.w, d.d, x, z); if (res.ok) { used.push({ x0: res.gx - 4, z0: res.gz - 4, x1: res.gx + d.w * 2 + 4, z1: res.gz + d.d * 2 + 4 }); cl.send({ c: 'build', pid: 0, type: t, x, z, ids: [bs[k % bs.length]] }); return; } } };
    place('barracks', 18, 0); place(fac === 'aegis' ? 'turret' : fac === 'dominion' ? 'bunker' : 'rocketpit', 22, 1);
    if (fac === 'militia') { place('tunnel', 26, 2); place('tunnel', 40, 3); }
    cl.send({ c: 'speed', v: 8 }); await new Promise((r) => setTimeout(r, 6000)); cl.send({ c: 'speed', v: 1 });
    const bu = cl.units.find((u) => u.owner === 0 && u.kind === 'builder'); c.sel = new Set([bu.id]); c.selB = null;
    g.stage.target.x = hq.cx + 8; g.stage.target.z = hq.cz + 8; g.stage.zoomGoal = 62;
  }, fac);
  await p.waitForTimeout(1200); await shot(`02-${fac}-builder-command-card`);
  await p.evaluate(() => {
    const g = window.__game, c = g.ctx, cl = c.client, bar = cl.buildings.find((x) => x.type === 'barracks' && x.owner === 0);
    c.sel.clear(); c.selB = bar.id; for (const k of ['squad', 'rpg', 'rpg']) cl.send({ c: 'queue', pid: 0, kind: k, bid: bar.id });
    cl.send({ c: 'rally', pid: 0, bid: bar.id, x: bar.cx + 18, z: bar.cz - 14 });
  });
  await p.waitForTimeout(1200);
  const btn = p.locator('#prod button:visible').nth(1); await btn.hover(); await p.waitForTimeout(300); await shot(`03-${fac}-barracks-queue-rally-tooltip`);
  if (fac === 'militia') {
    await p.evaluate(async () => {
      const g = window.__game, c = g.ctx, cl = c.client, [t1, t2] = cl.buildings.filter((x) => x.type === 'tunnel' && x.owner === 0);
      cl.send({ c: 'debug', op: 'spawn', pid: 0, kind: 'squad', n: 6, x: t1.cx + 8, z: t1.cz + 8 }); cl.send({ c: 'debug', op: 'spawn', pid: 0, kind: 'tank', n: 4, x: t1.cx + 10, z: t1.cz - 6 });
      await new Promise((r) => setTimeout(r, 400));
      const ids = cl.units.filter((u) => u.owner === 0 && (u.kind === 'squad' || u.kind === 'tank')).map((u) => u.id);
      cl.send({ c: 'garrison', ids, bid: t1.id }); cl.send({ c: 'speed', v: 4 }); await new Promise((r) => setTimeout(r, 5000)); cl.send({ c: 'speed', v: 1 });
      c.sel.clear(); c.selB = t2.id; g.stage.target.x = t2.cx; g.stage.target.z = t2.cz; g.stage.zoomGoal = 50;
    });
    await p.waitForTimeout(1200); await shot('04-militia-tunnel-selected');
    await p.keyboard.press('u'); await p.waitForTimeout(900); await shot('05-militia-tunnel-unloaded');
  }
  await p.keyboard.press('Escape'); await p.waitForTimeout(600); await shot(`06-${fac}-pause-menu`);
}
await b.close();
console.log('done');
