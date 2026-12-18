import { chromium } from '/Users/stevengiesel/.npm/_npx/e41f203b7505f1fb/node_modules/playwright-core/index.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const [OUT, PORT = '5180', ONLY] = process.argv.slice(2);
if (!OUT) { console.error('usage: node trailer.mjs <workDir> [port] [clip]  (all clips also encode into website/public/media)'); process.exit(1); }
const MEDIA = new URL('../../../website/public/media/', import.meta.url).pathname, CLIP = 4.4, FADE = 0.5;
const W = 1600, H = 900, SECS = 6;
const exe = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';

const CLIPS = [
  { name: 'wide', map: 'twinrivers', seed: 2, at: 420, fac: 'aegis', zoom: 95, push: 0.9965 },
  { name: 'dunes', map: 'dunes', seed: 4, at: 300, daynight: 'day', fac: 'aegis', zoom: 34, army: [['tank', 6], ['heli', 3], ['squad', 6], ['jeep', 2]] },
  { name: 'city', map: 'city', seed: 7, at: 420, fac: 'dominion', zoom: 32, army: [['squad', 12], ['tank', 6], ['rpg', 4], ['apc', 2]] },
  { name: 'valley', map: 'valley', seed: 3, at: 360, daynight: 'day', fac: 'aegis', zoom: 30, army: [['heli', 4], ['tank', 4], ['apc', 2]] },
  { name: 'steppe', map: 'steppe', seed: 9, at: 420, fac: 'dominion', zoom: 36, army: [['tank', 8], ['howitzer', 3], ['hunter', 2], ['squad', 8]] },
  { name: 'night', map: 'highlands', seed: 5, at: 360, fac: 'militia', zoom: 32, night: true, army: [['squad', 10], ['rpg', 6], ['jeep', 4], ['tank', 3]] },
].filter((c) => !ONLY || c.name === ONLY);

const b = await chromium.launch({ headless: false, executablePath: exe, args: ['--use-angle=metal', '--mute-audio', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', `--window-size=${W},${H + 100}`] });
const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
await p.routeWebSocket(/.*/, () => {});
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
const cdp = await p.context().newCDPSession(p);

for (const clip of CLIPS) {
  const dir = `${OUT}/${clip.name}`; mkdirSync(dir, { recursive: true });
  await p.goto(`http://localhost:${PORT}/?auto=1&spec=1&map=${clip.map}&fac=${clip.fac}&allies=2&enemies=3&ai=hard&seed=${clip.seed}&q=high${clip.daynight ? '&daynight=' + clip.daynight : ''}`);
  await p.waitForFunction(() => window.__game);
  await p.evaluate((night) => {
    const g = window.__game, st = g.stage;
    st.renderer.domElement.classList.add('trailer-gl');
    const s = document.createElement('style');
    s.textContent = 'body *{visibility:hidden!important} canvas.trailer-gl{visibility:visible!important}';
    document.head.appendChild(s);
    if (night) st.cycle = { ...st.cycle, enabled: true, start: 0.74 };
    g.client.send({ c: 'speed', v: 12 });
  }, !!clip.night);
  await p.waitForFunction((t) => window.__game.client.time >= t, clip.at, { timeout: 300000, polling: 500 });
  await p.evaluate(() => window.__game.client.send({ c: 'speed', v: 1 }));

  const spawned = await p.evaluate(async ({ army, zoom, push }) => {
    const g = window.__game, cl = g.client, st = g.stage;
    const hqOf = (pid) => cl.buildings.find((b) => b.type === 'hq' && b.owner === pid && b.state === 0) ?? cl.buildings.find((b) => b.owner === pid && b.state === 0);
    const me = hqOf(0), foePid = cl.players.find((p) => p.team !== cl.players[0].team && hqOf(p.id))?.id ?? 1, foe = hqOf(foePid);
    st.zoom = st.zoomGoal = zoom;
    if (!army) { st.target.x = me.cx; st.target.z = me.cz; window.__trailerCam = setInterval(() => { st.yawGoal += 0.0016; st.zoomGoal *= push; }, 16); return; }
    const dx = me.cx - foe.cx, dz = me.cz - foe.cz, d = Math.hypot(dx, dz), sx = foe.cx + dx / d * 38, sz = foe.cz + dz / d * 38;
    const before = new Set(cl.units.map((u) => u.id));
    for (const [kind, n] of army) cl.send({ c: 'debug', op: 'spawn', pid: 0, kind, n, x: sx + (Math.random() - 0.5) * 8, z: sz + (Math.random() - 0.5) * 8 });
    await new Promise((r) => setTimeout(r, 400));
    const ids = cl.units.filter((u) => !before.has(u.id) && u.owner === 0).map((u) => u.id);
    cl.send({ c: 'move', ids, x: foe.cx, z: foe.cz, attack: true });
    st.target.x = sx - dx / d * 8; st.target.z = sz - dz / d * 8;
    window.__trailerCam = setInterval(() => {
      const us = cl.units.filter((u) => ids.includes(u.id));
      if (us.length) { const cx = us.reduce((a, u) => a + u.x, 0) / us.length, cz = us.reduce((a, u) => a + u.z, 0) / us.length; st.target.x += (cx - dx / d * 6 - st.target.x) * 0.02; st.target.z += (cz - dz / d * 6 - st.target.z) * 0.02; }
      st.yawGoal += 0.0008; st.zoomGoal *= push;
    }, 16);
    return ids.length;
  }, { army: clip.army, zoom: clip.zoom, push: clip.push ?? 0.9997 });
  await p.waitForTimeout(clip.army ? 3500 : 1500);

  const times = [];
  const onFrame = ({ data, metadata, sessionId }) => {
    writeFileSync(`${dir}/${String(times.length).padStart(5, '0')}.jpg`, Buffer.from(data, 'base64'));
    times.push(metadata.timestamp);
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  };
  cdp.on('Page.screencastFrame', onFrame);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  await p.waitForTimeout(SECS * 500);
  await p.screenshot({ path: `${OUT}/${clip.name}.png` });
  await p.waitForTimeout(SECS * 500);
  await cdp.send('Page.stopScreencast');
  cdp.off('Page.screencastFrame', onFrame);
  await p.evaluate(() => clearInterval(window.__trailerCam));

  const lines = times.map((t, i) => `file '${String(i).padStart(5, '0')}.jpg'\nduration ${((times[i + 1] ?? t + 1 / 30) - t).toFixed(4)}`);
  writeFileSync(`${dir}/frames.txt`, lines.join('\n') + `\nfile '${String(times.length - 1).padStart(5, '0')}.jpg'\n`);
  console.log(`${clip.name}: ${times.length} frames, ${(times.length / ((times.at(-1) - times[0]) || 1)).toFixed(1)} fps, spawned ${spawned ?? 0}`);
}

await b.close();
console.log(errs.length ? `ERRORS:\n${[...new Set(errs)].slice(0, 10).join('\n')}` : 'no page errors');

if (ONLY) process.exit(0);
const ff = (...a) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a], { stdio: 'inherit' });
mkdirSync(MEDIA, { recursive: true });
for (const c of CLIPS) {
  ff('-f', 'concat', '-safe', '0', '-i', `${OUT}/${c.name}/frames.txt`, '-vf', `fps=30,scale=1280:720:flags=lanczos,trim=start=0.6:duration=${CLIP},setpts=PTS-STARTPTS`, '-an', '-c:v', 'libx264', '-crf', '14', '-preset', 'fast', '-pix_fmt', 'yuv420p', `${OUT}/${c.name}.mp4`);
  ff('-i', `${OUT}/${c.name}.png`, '-c:v', 'libwebp', '-quality', '80', `${MEDIA}${c.name}.webp`);
}
const total = CLIPS.length * CLIP - (CLIPS.length - 1) * FADE;
const chain = CLIPS.slice(1).map((_, i) => `${i ? `[x${i - 1}]` : '[0]'}[${i + 1}]xfade=fade:duration=${FADE}:offset=${((i + 1) * (CLIP - FADE)).toFixed(2)}${i < CLIPS.length - 2 ? `[x${i}]` : ''}`).join(';');
ff(...CLIPS.flatMap((c) => ['-i', `${OUT}/${c.name}.mp4`]), '-filter_complex', `${chain},fade=in:d=0.4,fade=out:st=${(total - 0.4).toFixed(2)}:d=0.4[v]`, '-map', '[v]', '-an', '-c:v', 'libx264', '-crf', '31', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${MEDIA}trailer.mp4`);
ff('-i', `${OUT}/${CLIPS[0].name}.mp4`, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '70', `${MEDIA}poster.webp`);
console.log(`media written to ${MEDIA}`);
