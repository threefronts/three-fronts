import { chromium } from '/Users/stevengiesel/.npm/_npx/e41f203b7505f1fb/node_modules/playwright-core/index.mjs';
import { mkdirSync } from 'node:fs';

const [OUT, PORT = '5173', TAG = 'run'] = process.argv.slice(2);
if (!OUT) { console.error('usage: node judge-shots.mjs <outDir> [port] [tag]'); process.exit(1); }
mkdirSync(OUT, { recursive: true });
const URL = (q) => `http://localhost:${PORT}/?auto=1&seed=3&q=high&${q}`;
const exe = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const b = await chromium.launch({ headless: false, executablePath: exe, args: ['--use-angle=metal', '--mute-audio', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--window-size=1600,1000'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
await p.routeWebSocket(/.*/, () => {});
const errs = [];
p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && errs.push(m.text()));
const shot = (name) => p.screenshot({ path: `${OUT}/${TAG}-${name}.png` });

async function open(q, night = false) {
  await p.goto(URL(q)); await p.waitForFunction(() => window.__game); await p.waitForTimeout(1500);
  await p.evaluate((n) => { const g = window.__game, st = g.stage; if (n) st.cycle = { ...st.cycle, start: 0.74 }; st.ratio = st.targetRatio; st.resize(); st.autoScale = false; }, night);
}
const frame = (dx, dz, zoom) => p.evaluate(([dx, dz, zoom]) => {
  const g = window.__game, c = g.client, hq = c.buildings.find((x) => x.type === 'hq' && x.owner === 0);
  g.stage.target.x = hq.cx + dx; g.stage.target.z = hq.cz + dz; g.stage.zoomGoal = zoom; return [hq.cx, hq.cz];
}, [dx, dz, zoom]);
const send = (cmd) => p.evaluate((c) => window.__game.client.send(c), cmd);

// 1. construction time-lapse: place a barracks, capture at 0/25/50/75/100% build progress
for (const fac of ['aegis', 'dominion', 'militia']) {
  await open(`map=valley&fac=${fac}`);
  const [hx, hz] = await frame(14, 4, 40);
  await send({ c: 'debug', op: 'money', pid: 0, v: 5000 });
  await send({ c: 'build', pid: 0, type: 'barracks', x: hx + 18, z: hz });
  await send({ c: 'speed', v: 2 });
  for (const t of [0.02, 0.25, 0.5, 0.75, 1]) {
    await p.waitForFunction((t) => { const bs = window.__game.client.buildings.filter((x) => x.owner === 0 && x.type === 'barracks'); return bs.length && bs[0].construct >= t; }, t, { timeout: 120000 }).catch(() => {});
    await shot(`construct-${fac}-${Math.round(t * 100)}`);
  }
  await send({ c: 'speed', v: 1 });
}

// 2. animation strips: 4 frames 250 ms apart of units that must visibly move parts (rotors, turrets, walk cycles, dishes)
await open('map=valley&fac=aegis');
const [hx, hz] = await frame(30, 12, 34);
for (const [pid, kind, n, dx, dz] of [[0, 'heli', 2, 4, 0], [0, 'tank', 2, 10, 4], [0, 'howitzer', 1, 10, -4], [0, 'squad', 4, 16, 2], [0, 'jeep', 1, 18, 8], [0, 'aa', 1, 6, 10]]) await send({ c: 'debug', op: 'spawn', pid, kind, n, x: hx + dx + 30, z: hz + dz + 24 });
await send({ c: 'debug', op: 'spawn', pid: 1, kind: 'tank', n: 2, x: hx + 46, z: hz + 14 });
await p.waitForTimeout(500);
await p.evaluate(() => { const c = window.__game.client; c.send({ c: 'move', ids: c.units.filter((u) => u.owner === 0 && u.kind !== 'builder').map((u) => u.id), x: window.__game.stage.target.x + 22, z: window.__game.stage.target.z, attack: true }); });
for (let i = 0; i < 4; i++) { await p.waitForTimeout(250); await shot(`anim-${i}`); }

// 3. base overviews per faction, day and night
for (const night of [false, true]) for (const [map, fac] of [['valley', 'dominion'], ['city', 'aegis'], ['dunes', 'militia']]) {
  await open(`map=${map}&fac=${fac}`, night);
  await frame(26, 26, 62);
  await p.evaluate(() => { const g = window.__game, h = g.client.buildings.find((x) => x.type === 'hq' && x.owner === 0); g.client.send({ c: 'debug', op: 'spawn', pid: 0, kind: 'tank', n: 4, x: h.cx + 24, z: h.cz + 20 }); });
  await p.waitForTimeout(3500); await shot(`base-${map}-${fac}-${night ? 'night' : 'day'}`);
}

await b.close();
console.log(errs.length ? `ERRORS (${errs.length}):\n${[...new Set(errs)].slice(0, 10).join('\n')}` : 'no console errors');
