// Render/main-thread bench: node scripts/tester/perf_gpu.mjs [ports,comma-separated: A/B alternated] [out.json] [shots-dir]  (env ONLY=key-substrings, REPS=n)
// Uncapped frames (vsync off, DRS off, fixed ratio), GPU ms via EXT_disjoint_timer_query_webgl2 when exposed, per-system main-thread ms, heap, textures/RTs.
import { chromium } from '/Users/stevengiesel/.npm/_npx/e41f203b7505f1fb/node_modules/playwright-core/index.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
const ports = (process.argv[2] ?? '5321').split(','), reps = +(process.env.REPS ?? 1), out = process.argv[3], shots = process.argv[4], only = process.env.ONLY?.split(',');
const b = await chromium.launch({ headless: false, executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
  args: ['--mute-audio', '--use-angle=metal', '--enable-gpu-rasterization', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--enable-webgl-draft-extensions', '--window-position=0,0'] });
if (shots) mkdirSync(shots, { recursive: true });
const res = [];
const cases = [];
for (const [w, h] of [[1600, 900], [1920, 1080]]) for (const q of ['high', 'low']) for (const sc of ['idle', 'battle', 'spectate']) cases.push({ w, h, q, sc });
for (const c0 of cases) for (let rep = 0; rep < reps; rep++) for (const port of ports) {
  const c = { ...c0, port }, key = `${c.sc}-${c.q}-${c.w}`; if (only && !only.some((o) => key.includes(o))) continue;
  const ctx = await b.newContext({ viewport: { width: c.w, height: c.h }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); await p.routeWebSocket(/.*/, () => {});
  p.on('pageerror', (e) => console.log('ERR', e.message));
  const url = c.sc === 'spectate' ? `http://localhost:${port}/?auto=1&map=valley&allies=1&enemies=2&ai=hard&ally=hard&seed=7&q=${c.q}&spec=1` : `http://localhost:${port}/?auto=1&map=valley&allies=0&enemies=1&ai=hard&seed=7&q=${c.q}`;
  try { await p.goto(url); await p.waitForFunction(() => window.__game, null, { timeout: 120000 }); } catch (e) { console.log('SKIP', key, port, e.message.split('\n')[0]); await ctx.close(); continue; }
  await p.evaluate(async ({ sc }) => {
    const g = window.__game, c = g.client, st = g.stage; st.autoScale = false; st.ratio = 1; st.resize();
    if (g.spec) g.spec.directed = false;
    const hq = c.buildings.find((b) => b.type === 'hq' && b.owner === 0); st.target.set(c.size / 2, 0, c.size / 2); st.yawGoal = st.yaw = Math.PI / 4; st.zoomGoal = st.zoom = 70;
    if (sc === 'idle') { st.target.set(hq.cx + 6, 0, hq.cz + 6); return; }
    const x = c.size / 2, z = c.size / 2, n = sc === 'spectate' ? 150 : 80;
    const kinds = ['tank', 'squad', 'rpg', 'squad', 'heli', 'tank', 'jeep', 'squad'];
    for (const pid of [0, 1]) for (let k = 0; k < n; k += 10) c.send({ c: 'debug', op: 'spawn', pid, kind: kinds[(k / 10) % kinds.length], n: 10, x: x + (pid ? 22 : -36), z: z - 24 + (k / 10) * (sc === 'spectate' ? 2.6 : 4) });
    await new Promise((r) => setTimeout(r, 1500));
    for (const pid of [0, 1]) c.send({ c: 'move', ids: c.units.filter((u) => u.owner === pid && u.kind !== 'builder' && u.kind !== 'truck').map((u) => u.id), x: x + (pid ? -30 : 30), z, attack: true });
  }, c);
  await p.waitForTimeout(c.sc === 'idle' ? 3000 : 6000);
  const r = await p.evaluate(async () => {
    const g = window.__game, { stage, client, fx, view, ctx } = g, P = {}, r = stage.renderer, gl = r.getContext();
    const wrap = (o, n, k) => { if (!o?.[n]) return; const f = o[n].bind(o); o[n] = (...a) => { const t = performance.now(); const v = f(...a); (P[k] ??= []).push(performance.now() - t); return v; }; };
    wrap(client, 'interpolate', 'interp'); wrap(view, 'update', 'view'); wrap(fx, 'update', 'fx'); wrap(stage, 'render', 'renderCPU'); wrap(g.overlay, 'draw', 'overlay'); wrap(g.minimap, 'draw', 'minimap'); wrap(g.hud, 'update', 'hud'); wrap(g.spec, 'update', 'spec');
    const ov = ctx.controls && document.getElementById('ov'); void ov;
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), gpu = [];
    if (ext) { const f = stage.render.bind(stage); stage.render = (...a) => { const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); f(...a); gl.endQuery(ext.TIME_ELAPSED_EXT); const poll = () => { if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); } else setTimeout(poll, 5); }; setTimeout(poll, 5); }; }
    const longT = []; const po = new PerformanceObserver((l) => { for (const e of l.getEntries()) longT.push(e.duration); }); try { po.observe({ type: 'long-animation-frame', buffered: false }); } catch {}
    const h0 = performance.memory?.usedJSHeapSize ?? 0;
    const fr = await new Promise((res) => { const fr = []; let last = performance.now(); const t0 = last; const f = (t) => { fr.push(t - last); last = t; if (t - t0 > 4000) res(fr.slice(5)); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
    po.disconnect();
    const s = (a) => (a?.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(3) : null);
    fr.sort((a, b) => a - b);
    const tex = r.info.memory, progs = r.info.programs?.length;
    const rts = [];
    return { fps: +(1000 / s(fr)).toFixed(1), frameMs: s(fr), p95: +fr[Math.floor(fr.length * 0.95)].toFixed(2), gpuMs: s(gpu), gpuN: gpu.length, calls: r.info.render.calls, tris: r.info.render.triangles, programs: progs, textures: tex.textures, geometries: tex.geometries,
      interp: s(P.interp), overlay: s(P.overlay), minimap: s(P.minimap), hud: s(P.hud), spec: s(P.spec), view: s(P.view), fx: s(P.fx), renderCPU: s(P.renderCPU), heapMB: +((performance.memory?.usedJSHeapSize ?? 0) / 1048576).toFixed(1), heapGrowKB: +(((performance.memory?.usedJSHeapSize ?? 0) - h0) / 1024).toFixed(0),
      units: client.units.length, ratio: stage.ratio, drawBuf: [gl.drawingBufferWidth, gl.drawingBufferHeight], loafMs: s(longT), timerExt: !!ext, rts };
  });
  const row = { key, port, rep, ...r }; res.push(row); console.log(JSON.stringify(row));
  if (shots) { await p.evaluate(() => window.__game.client.send({ c: 'pause', v: true })); await p.waitForTimeout(400); await p.screenshot({ path: `${shots}/${key}-${port}-${rep}.png` }); }
  await ctx.close();
}
if (out) writeFileSync(out, JSON.stringify(res, null, 1));
await b.close();
