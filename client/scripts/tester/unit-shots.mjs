import { chromium } from '/Users/stevengiesel/.npm/_npx/e41f203b7505f1fb/node_modules/playwright-core/index.mjs';
import { mkdirSync } from 'node:fs';

// A row of each faction's vehicles next to its HQ, for comparing models and their player-colour marks.
const [OUT, TAG = 'run', PORT = '5173', MAP = 'dunes', ZOOM = '26'] = process.argv.slice(2);
if (!OUT) { console.error('usage: node unit-shots.mjs <outDir> [tag] [port] [map] [zoom]'); process.exit(1); }
mkdirSync(OUT, { recursive: true });
const KINDS = {
  aegis: ['tank', 'howitzer', 'aa', 'apc', 'jeep', 'truck'],
  dominion: ['tank', 'howitzer', 'aa', 'hunter', 'apc', 'jeep'],
  militia: ['tank', 'howitzer', 'aa', 'vbied', 'apc', 'jeep'],
};
const exe = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const b = await chromium.launch({ headless: false, executablePath: exe, args: ['--use-angle=metal', '--mute-audio', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--window-size=1300,900'] });
const p = await b.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1 });
await p.routeWebSocket(/.*/, () => {});
const errs = [];
p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && errs.push(m.text()));

for (const [fac, kinds] of Object.entries(KINDS)) {
  await p.goto(`http://localhost:${PORT}/?auto=1&seed=3&q=high&map=${MAP}&fac=${fac}&daynight=day`); await p.waitForFunction(() => window.__game); await p.waitForTimeout(1500);
  const spot = await p.evaluate((kinds) => {
    const g = window.__game, c = g.client, st = g.stage, hq = c.buildings.find((x) => x.type === 'hq' && x.owner === 0);
    st.ratio = st.targetRatio; st.resize(); st.autoScale = false;
    const dx = hq.cx < c.size / 2 ? 1 : -1, dz = hq.cz < c.size / 2 ? 1 : -1, x = hq.cx + dx * 34, z = hq.cz + dz * 34;
    kinds.forEach((kind, i) => c.send({ c: 'debug', op: 'spawn', pid: 0, kind, n: 1, x: x + (i - (kinds.length - 1) / 2) * 5, z: z - (i - (kinds.length - 1) / 2) * 5 }));
    const cv = st.renderer.domElement; for (const e of document.querySelectorAll('body *')) if (e !== cv && !e.contains(cv)) e.style.visibility = 'hidden';
    return { x, z };
  }, kinds);
  await p.waitForTimeout(1500);
  const look = (x, z, zoom, yaw) => p.evaluate(([x, z, zoom, yaw]) => { const st = window.__game.stage; st.target.x = x; st.target.z = z; st.zoomGoal = st.zoom = zoom; st.yawGoal = st.yaw = yaw; }, [x, z, zoom, yaw]);
  for (const [k, yaw] of [[0, Math.PI / 4], [1, Math.PI / 4 + Math.PI]]) {
    await look(spot.x, spot.z, +ZOOM, yaw); await p.waitForTimeout(900);
    await p.screenshot({ path: `${OUT}/${TAG}-${fac}-${k}.png` });
  }
}
await b.close();
console.log(errs.length ? `ERRORS (${errs.length}):\n${[...new Set(errs)].slice(0, 10).join('\n')}` : 'no console errors');
