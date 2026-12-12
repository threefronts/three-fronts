import { SimClient } from './client/client';
import { createDebug, loadBalance } from './debug/panel';
import { Fx } from './render/fx';
import { Sfx } from './render/audio';
import { Stage } from './render/stage';
import { WorldView } from './render/worldView';
import { DEFENSES } from './sim/config';
import { factionOf } from './ui/ctx';
import type { Ctx } from './ui/ctx';
import { Hud, buildBlock } from './ui/hud';
import { seatsFromParams, showLobby, type LobbyResult } from './ui/lobby';
import { showTitle } from './ui/title';
import { showBootLoading, showLoading } from './ui/loading';
import { getMap } from './sim/maps';
import { Controls } from './ui/input';
import { Minimap, Overlay } from './ui/overlay';
import { Spectate } from './ui/spectate';
import { Director } from './ui/director';
import { startAttract } from './ui/attract';
import { layout, launch, takeLaunch, takeMenuFlag, backToMenu } from './ui/session';
import { dayNightCycle, gameSettings, saveGameSettings, storedQuality } from './ui/settings';

async function boot() {
  const q = new URLSearchParams(location.search), stored = takeLaunch(), toMenu = takeMenuFlag();
  let menu: LobbyResult;
  if (stored) menu = stored;
  else if (q.has('auto') && !toMenu) { const map = q.get('map') ?? 'valley'; menu = { map, seed: +(q.get('seed') ?? 3), seats: seatsFromParams(q, getMap(map).maxPlayers), quality: (q.get('q') as LobbyResult['quality']) ?? storedQuality() ?? 'high', ...gameSettings(q), spectate: q.has('spec') }; }
  else {
    const boot = showBootLoading(), screen = document.getElementById('screen')!;
    await Promise.race([startAttract(document.getElementById('gl') as HTMLCanvasElement, (p, s) => void boot.set(p, s)).catch(() => {}), new Promise((r) => setTimeout(r, 40000))]);
    await boot.fadeOut(); document.body.classList.add('attract');
    const title = showTitle(); screen.style.opacity = ''; await title; launch(await showLobby()); return;
  }
  const load = showLoading(menu); await load.set(0.08, 'Generating terrain and cities…');

  const cfg = loadBalance(), { specs, ai } = layout(menu), cycleBase = { ...cfg.cycle };
  cfg.cycle = dayNightCycle(cycleBase, menu.daynight);
  const client = new SimClient();
  const firstSnap = new Promise<void>((r) => (client.onSnap = r));
  client.send({ c: 'init', specs, seed: menu.seed, cfg, ai, map: menu.map }); client.send({ c: 'speed', v: menu.speed });
  await client.ready; await load.set(0.45, 'Deploying forces…'); await firstSnap; client.onSnap = null;
  client.interpolate(performance.now() + 100);

  const canvas = document.getElementById('gl') as HTMLCanvasElement, ovc = document.getElementById('ov') as HTMLCanvasElement;
  const stage = new Stage(canvas); stage.renderer.info.autoReset = false; stage.setQuality(menu.quality);
  await load.set(0.6, 'Building the battlefield…');
  const view = new WorldView(stage, client), fx = new Fx(stage, client), sfx = new Sfx();
  let pushT = 0;
  const ctx: Ctx = {
    client, stage, view, fx, sfx, me: 0, spectate: !!menu.spectate, cfg, sel: new Set(), selB: null, mode: null, hint: '', menuOpen: false,
    hover: { x: 0, z: 0, ok: false, unit: null, bld: null, pt: null }, cursor: null, debug: { showAI: false, showRange: true, showPerf: false, clickSpawn: false, spawnKind: 'tank', spawnN: 5, spawnOwner: 1, showHeight: false },
    pings: [], box: null, carpet: null, buildType: null, ghost: null, buildRot: false,
    startBuild(t) { if (DEFENSES.includes(t)) t = factionOf(ctx)?.defense ?? t; const why = buildBlock(ctx, t); if (why) { ctx.controls?.flash(why); return; } ctx.buildType = t; ctx.mode = 'build'; ctx.ghost = null; },
    pushCfg() { clearTimeout(pushT); pushT = window.setTimeout(() => client.setCfg(ctx.cfg), 80); },
    quit() { backToMenu(); },
    setDayNight(m) { saveGameSettings({ daynight: m }); ctx.cfg.cycle = dayNightCycle(cycleBase, m); stage.cycle = ctx.cfg.cycle; ctx.pushCfg(); },
    menu(open = true) { hud.setMenu(open); },
  };
  stage.cycle = ctx.cfg.cycle;
  document.body.dataset.fac = client.setup[0]?.faction ?? '';
  const controls = ctx.controls = new Controls(ctx, canvas), overlay = new Overlay(ctx, ovc), minimap = new Minimap(ctx, document.createElement('canvas'));
  const hud = new Hud(ctx), spec = ctx.spectate ? new Spectate(ctx) : null, director = new Director(stage);
  document.body.classList.toggle('spec', ctx.spectate);
  const mmHost = hud.mmCanvas; mmHost.replaceWith(minimap.canvas); minimap.canvas.style.cssText = 'position:static;width:236px;height:236px;border-radius:2px;cursor:pointer';
  overlay.resize(); addEventListener('resize', () => overlay.resize());
  createDebug(ctx);
  controls.centerBase();
  await load.set(0.85, 'Compiling shaders…'); stage.renderer.compile(stage.scene, stage.camera); await load.set(1, 'Ready'); load.done();
  stage.target.y = 0; (window as any).__game = { client, stage, view, fx, ctx, controls, spec };

  let lastInfo = { calls: 0, triangles: 0 }; let last = performance.now(), gy = client.terrain.heightAt(stage.target.x, stage.target.z), fps = 60, frameAvg = 16;
  const frame = (t: number) => {
    requestAnimationFrame(frame);
    const raw = t - last, dt = Math.min(0.1, raw / 1000); last = t;
    stage.renderer.info.reset();
    client.interpolate(t); if (spec?.directed) director.update(dt, client); else controls.update(dt);
    gy += (client.terrain.heightAt(stage.target.x, stage.target.z) - gy) * Math.min(1, dt * 4);
    stage.updateCamera(dt, gy); view.update(t, dt); if (!ctx.spectate) sfx.handle(client.events, stage.target.x, stage.target.z, stage.zoom, (o) => client.players[o]?.team === client.players[ctx.me]?.team, ctx.me, client.players[ctx.me]?.team, stage.yaw); if (!ctx.spectate) sfx.ambient(client, ctx.me, stage.target.x, stage.target.z, stage.zoom); fx.update(dt);
    view.setGhost(ctx.mode === 'build' && ctx.ghost && ctx.buildType ? { type: ctx.buildType, gx: ctx.ghost.gx, gz: ctx.ghost.gz, w: ctx.buildRot ? cfg.buildings[ctx.buildType].d : cfg.buildings[ctx.buildType].w, d: ctx.buildRot ? cfg.buildings[ctx.buildType].w : cfg.buildings[ctx.buildType].d, ok: ctx.ghost.ok } : null);
    overlay.draw(t); minimap.draw(t);
    fps += (1000 / Math.max(1, raw) - fps) * 0.05; frameAvg += (raw - frameAvg) * 0.05;
    const i = lastInfo;
    if (spec) spec.update(t); else hud.update(t, fps, ctx.debug.showPerf ? `FPS ${fps.toFixed(0)} · frame ${frameAvg.toFixed(1)}ms<br>render scale ${stage.ratio.toFixed(2)} · ${stage.quality}<br>SIM ${client.stepMs.toFixed(2)}ms/tick · ${client.stepsPerSec.toFixed(0)} tps · snap ${client.snapRate.toFixed(0)}/s<br>draw ${i.calls} · tris ${(i.triangles / 1000).toFixed(0)}k<br>units ${client.units.length} · blocks ${view.stats.blocks} · fx ${fx.particleCount}<br>proj ${client.counts.proj} · wrecks ${client.wrecks.length}` : '', raw);
    stage.render(raw, t); lastInfo = { calls: stage.renderer.info.render.calls, triangles: stage.renderer.info.render.triangles };
  };
  requestAnimationFrame(frame);
}
boot();
