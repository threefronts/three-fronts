import GUI from 'lil-gui';
import { DEFAULT_BALANCE, type Balance, type Difficulty, type UnitKind } from '../sim/config';
import type { Quality } from '../render/stage';
import type { Ctx } from '../ui/ctx';

export const STORE = 'bf.balance.v2';

export function loadBalance(): Balance {
  const base = structuredClone(DEFAULT_BALANCE);
  try { const s = localStorage.getItem(STORE); if (s) merge(base, JSON.parse(s)); } catch { /* ignore corrupt */ }
  return base;
}
function merge(a: any, b: any) { for (const k in b) if (k in a) { if (Array.isArray(a[k])) { if (Array.isArray(b[k])) a[k] = b[k]; } else if (typeof a[k] === 'object' && a[k]) merge(a[k], b[k]); else if (typeof a[k] === typeof b[k]) a[k] = b[k]; } }

export function createDebug(ctx: Ctx): GUI {
  const gui = new GUI({ title: 'Debug · Balance · Perf  (F2)' });
  gui.close(); gui.domElement.style.display = 'none';
  window.addEventListener('keydown', (e: KeyboardEvent) => { if (e.key === 'F2') { e.preventDefault(); gui.domElement.style.display = gui.domElement.style.display === 'none' ? '' : 'none'; } });
  const push = () => ctx.pushCfg();
  const cl = ctx.client, st = ctx.stage;

  const t = gui.addFolder('Time');
  const time = { speed: 1, paused: false };
  t.add(time, 'speed', [0.25, 0.5, 1, 2, 4, 8]).onChange((v: number) => cl.send({ c: 'speed', v }));
  t.add(time, 'paused').onChange((v: boolean) => cl.send({ c: 'pause', v }));

  const r = gui.addFolder('Render');
  const rs = { quality: st.quality as Quality, auto: st.autoScale, scale: 1, vignette: 0.35, bloom: 0.5, fog: 0.0004 };
  r.add(rs, 'quality', ['low', 'medium', 'high', 'ultra']).onChange((q: Quality) => st.setQuality(q));
  r.add(rs, 'auto').name('dynamic resolution').onChange((v: boolean) => (st.autoScale = v));
  r.add(rs, 'scale', 0.4, 2, 0.05).name('pixel ratio (manual)').onChange((v: number) => { st.autoScale = false; st.ratio = v; st.resize(); });
  r.add(rs, 'bloom', 0, 1.5, 0.05).onChange((v: number) => st.bloom && (st.bloom.strength = v));
  r.add(rs, 'vignette', 0, 1, 0.05).onChange((v: number) => st.grade && (st.grade.uniforms.uVig.value = v));
  r.add(rs, 'fog', 0, 0.006, 0.0001).onChange((v: number) => ((st.scene.fog as any).density = v));
  r.add(ctx.debug, 'showPerf').name('perf panel');

  const o = gui.addFolder('Overlays');
  o.add(ctx.debug, 'showRange').name('range / viewshed'); o.add(ctx.debug, 'showAI').name('AI intent'); o.add(ctx.debug, 'showHeight').name('height at cursor');

  const ch = gui.addFolder('Cheats / Test');
  const act = { money: () => cl.send({ c: 'debug', op: 'money', pid: ctx.me, v: 2000 }), killMine: () => cl.send({ c: 'debug', op: 'kill', pid: ctx.me }) };
  ch.add(act, 'money').name('+$2000'); ch.add(act, 'killMine').name('kill my units');
  ch.add(ctx.debug, 'clickSpawn').name('click-to-spawn'); ch.add(ctx.debug, 'spawnKind', ['squad', 'tank', 'howitzer', 'heli', 'jeep', 'aa', 'sniper']);
  ch.add(ctx.debug, 'spawnN', 1, 40, 1); ch.add(ctx.debug, 'spawnOwner', cl.players.map((p) => p.id));
  const ai = ch.addFolder('AI difficulty (live)');
  for (const a of cl.ai) { const o2 = { d: a.diff as Difficulty }; ai.add(o2, 'd', ['easy', 'medium', 'hard']).name(cl.players[a.pid].name).onChange((v: Difficulty) => cl.send({ c: 'debug', op: 'ai', pid: a.pid, diff: v })); }

  const b = gui.addFolder('Balance (live, saved in browser)'); b.close();
  const build = (parent: GUI, obj: any, path: string) => {
    for (const k of Object.keys(obj)) {
      const v = obj[k];
      if (k === 'tickRate') continue;
      if (typeof v === 'number') { const s = Math.abs(v) >= 100 ? 5 : Math.abs(v) >= 10 ? 0.5 : Math.abs(v) >= 1 ? 0.05 : 0.01; parent.add(obj, k).step(s).onChange(push); }
      else if (typeof v === 'boolean') parent.add(obj, k).onChange(push);
      else if (v && typeof v === 'object' && !Array.isArray(v)) { const f = parent.addFolder(k); f.close(); build(f, v, `${path}.${k}`); }
    }
  };
  build(b, ctx.cfg, 'cfg');
  const io = {
    save: () => { localStorage.setItem(STORE, JSON.stringify(ctx.cfg)); },
    export: () => { const s = JSON.stringify(ctx.cfg, null, 2); navigator.clipboard?.writeText(s); console.log(s); },
    import: () => { const s = prompt('Paste balance JSON'); if (!s) return; merge(ctx.cfg, JSON.parse(s)); push(); gui.controllersRecursive().forEach((c) => c.updateDisplay()); },
    reset: () => { localStorage.removeItem(STORE); merge(ctx.cfg, DEFAULT_BALANCE); push(); gui.controllersRecursive().forEach((c) => c.updateDisplay()); },
  };
  b.add(io, 'save').name('💾 save to browser'); b.add(io, 'export').name('📋 copy JSON'); b.add(io, 'import').name('📥 import JSON'); b.add(io, 'reset').name('↺ reset defaults');
  void (null as unknown as UnitKind);
  return gui;
}
