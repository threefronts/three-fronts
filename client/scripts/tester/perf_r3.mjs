import { chromium } from '/Users/stevengiesel/.npm/_npx/e41f203b7505f1fb/node_modules/playwright-core/index.mjs';
const OUT = process.argv[2] ?? '/private/tmp/claude-501/s/849082627367/scratchpad';
const b = await chromium.launch({ headless: false, executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', args: ['--use-angle=metal', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--window-size=1600,1000'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));
await p.goto('http://localhost:5173/?auto=1&map=city&allies=1&enemies=2&ai=hard&ally=hard&seed=7&q=high&fac=aegis');
await p.waitForFunction(() => window.__game);
for (;;) { const t = await p.evaluate(() => { const g = window.__game; g.stage.autoScale = false; if (g.client.speed !== 8 && g.client.time < 300) g.client.send({ c: 'speed', v: 8 }); return g.client.time; }); if (t > 300) break; await p.waitForTimeout(1500); }
await p.evaluate(() => {
  const g = window.__game, c = g.client, hq = c.buildings.find((x) => x.type === 'hq' && x.owner === 0), x = hq.cx + 40, z = hq.cz + 40;
  g.stage.target.x = x; g.stage.target.z = z; g.stage.zoomGoal = 60;
  const sp = (pid, kind, n, dx) => c.send({ c: 'debug', op: 'spawn', pid, kind, n, x: x + dx, z: z + 4 });
  sp(0, 'tank', 12, -16); sp(0, 'squad', 10, -20); sp(2, 'rpg', 6, -18); sp(0, 'heli', 3, -12); sp(1, 'tank', 12, 12); sp(1, 'squad', 10, 16); sp(3, 'rpg', 6, 14); sp(3, 'howitzer', 4, 26);
  c.send({ c: 'speed', v: 1 });
  setTimeout(() => { c.send({ c: 'move', ids: c.units.filter((u) => u.owner === 0 || u.owner === 2).map((u) => u.id), x: x + 10, z: z + 4, attack: true }); c.send({ c: 'move', ids: c.units.filter((u) => u.owner === 1 || u.owner === 3).map((u) => u.id), x: x - 10, z: z + 4, attack: true }); c.send({ c: 'power', pid: 0, kind: 'barrage', x: x + 14, z: z + 4, x2: x + 14, z2: z + 4 }); }, 1500);
});
await p.waitForTimeout(9000);
const res = await p.evaluate(async () => {
  const { stage, client, fx } = window.__game;
  const meas = () => new Promise((res) => { const fr = []; let last = performance.now(); const t0 = last; const f = (t) => { fr.push(t - last); last = t; if (t - t0 > 3000) { fr.shift(); fr.sort((a, b) => a - b); res({ fps: +(1000 / (fr.reduce((a, b) => a + b, 0) / fr.length)).toFixed(1), med: +fr[fr.length >> 1].toFixed(1), p95: +fr[Math.floor(fr.length * 0.95)].toFixed(1) }); } else requestAnimationFrame(f); }; requestAnimationFrame(f); });
  stage.ratio = stage.targetRatio; stage.resize(); await new Promise((r) => setTimeout(r, 500));
  const r = await meas(); const i = stage.renderer.info.render;
  stage.grade.enabled = false; const noGrade = await meas(); stage.grade.enabled = true;
  stage.bloom.enabled = false; const noBloom = await meas(); stage.bloom.enabled = true;
  const again = await meas();
  return { noGrade, noBloom, again, ...r, ratio: stage.ratio, units: client.units.length, fx: fx.particleCount, calls: i.calls, tris: i.triangles, simMs: +client.stepMs.toFixed(2) };
});
console.log(JSON.stringify(res));
await p.screenshot({ path: OUT + '/battle.png' });
await b.close();
