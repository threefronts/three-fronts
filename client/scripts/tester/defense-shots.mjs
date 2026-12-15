import { chromium } from '/Users/stevengiesel/.npm/_npx/e41f203b7505f1fb/node_modules/playwright-core/index.mjs';
import { mkdirSync } from 'node:fs';

const [OUT, TAG = 'run', PORT = '5173'] = process.argv.slice(2);
if (!OUT) { console.error('usage: node defense-shots.mjs <outDir> [tag] [port]'); process.exit(1); }
mkdirSync(OUT, { recursive: true });
const TYPES = ['turret', 'bunker', 'rocketpit', 'flak', 'emplacement', 'tunnel'];
const exe = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const b = await chromium.launch({ headless: false, executablePath: exe, args: ['--use-angle=metal', '--mute-audio', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--window-size=1300,900'] });
const p = await b.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1 });
await p.routeWebSocket(/.*/, () => {});
const errs = [];
p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && errs.push(m.text()));

for (const fac of ['aegis', 'dominion', 'militia']) {
  await p.goto(`http://localhost:${PORT}/?auto=1&seed=3&q=high&map=dunes&fac=${fac}`); await p.waitForFunction(() => window.__game); await p.waitForTimeout(1500);
  const spots = await p.evaluate((types) => {
    const g = window.__game, c = g.client, st = g.stage, hq = c.buildings.find((x) => x.type === 'hq' && x.owner === 0);
    st.ratio = st.targetRatio; st.resize(); st.autoScale = false;
    const dx = hq.cx < c.size / 2 ? 1 : -1, dz = hq.cz < c.size / 2 ? 1 : -1;
    const out = types.map((type, i) => ({ type, x: hq.cx + dx * (24 + (i % 3) * 16), z: hq.cz + dz * (22 + Math.floor(i / 3) * 16) }));
    for (const s of out) c.send({ c: 'debug', op: 'place', pid: 0, type: s.type, x: s.x, z: s.z });
    c.send({ c: 'reveal', x: hq.cx + dx * 40, z: hq.cz + dz * 30, r: 90, secs: 9999 });
    c.send({ c: 'pause', v: true });
    const cv = st.renderer.domElement; for (const e of document.querySelectorAll('body *')) if (e !== cv && !e.contains(cv)) e.style.visibility = 'hidden';
    return out;
  }, TYPES);
  await p.waitForTimeout(1200);
  const look = (x, z, zoom, yaw) => p.evaluate(([x, z, zoom, yaw]) => { const st = window.__game.stage; st.target.x = x; st.target.z = z; st.zoomGoal = st.zoom = zoom; st.yawGoal = st.yaw = yaw; }, [x, z, zoom, yaw]);
  const mx = spots.reduce((a, s) => a + s.x, 0) / spots.length, mz = spots.reduce((a, s) => a + s.z, 0) / spots.length;
  await look(mx, mz, 58, Math.PI / 4); await p.waitForTimeout(900);
  await p.screenshot({ path: `${OUT}/${TAG}-${fac}-all.png` });
  for (const s of spots) {
    await look(s.x, s.z, 24, Math.PI / 4 + 0.35); await p.waitForTimeout(700);
    await p.screenshot({ path: `${OUT}/${TAG}-${fac}-${s.type}.png`, clip: { x: 300, y: 150, width: 600, height: 500 } });
  }
}
await b.close();
console.log(errs.length ? `ERRORS (${errs.length}):\n${[...new Set(errs)].slice(0, 10).join('\n')}` : 'no console errors');
