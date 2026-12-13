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
import { dayNightCycle, gameSettings, storedQuality } from './ui/settings';
import { missionLobby, mountMission, showCampaign } from './campaign/ui';
import { missionSetup } from './campaign/mission';
import { campCtx } from './campaign/progress';
import { mountVoice } from './campaign/voice';
import { mountSaves, slotBytes } from './ui/saves';
import { Weather } from './render/weather';

async function boot() {
  const q = new URLSearchParams(location.search), stored = takeLaunch(), toMenu = takeMenuFlag();
  let menu: LobbyResult;
  if (stored) menu = stored;
  else if (q.has('mission') && !toMenu) menu = missionLobby(q.get('mission')!);
  else if (q.has('auto') && !toMenu) { const map = q.get('map') ?? 'valley'; menu = { map, seed: +(q.get('seed') ?? 3), seats: seatsFromParams(q, getMap(map).maxPlayers), quality: (q.get('q') as LobbyResult['quality']) ?? storedQuality() ?? 'high', ...gameSettings(q), ...(!q.has('daynight') && getMap(map).daynight ? { daynight: getMap(map).daynight! } : {}), spectate: q.has('spec') }; }
  else {
    const boot = showBootLoading(), screen = document.getElementById('screen')!;
    await Promise.race([startAttract(document.getElementById('gl') as HTMLCanvasElement, (p, s) => void boot.set(p, s)).catch(() => {}), new Promise((r) => setTimeout(r, 40000))]);
    await boot.fadeOut(); document.body.classList.add('attract');
    screen.style.opacity = '';
    for (let toCamp = sessionStorage.getItem('bf.toCampaign') !== null; ; toCamp = false) { sessionStorage.removeItem('bf.toCampaign'); const r = toCamp || (await showTitle()) === 'campaign' ? await showCampaign() : await showLobby(); if (r) { launch(r); return; } }
  }
  const load = showLoading(menu); await load.set(0.08, 'Generating terrain and cities…');

  const cfg = loadBalance(), { specs, ai } = menu.mission ? missionSetup(menu.mission, campCtx(menu.mission)) : layout(menu);
  cfg.cycle = dayNightCycle(cfg.cycle, menu.daynight); cfg.economy.startMoney = menu.money;
  const client = new SimClient();
  const firstSnap = new Promise<void>((r) => (client.onSnap = r));
  const saved = menu.load ? await slotBytes(menu.load).catch(() => null) : null;
  if (saved) client.load(saved); else client.send({ c: 'init', specs, seed: menu.seed, cfg, ai, map: menu.map, mission: menu.mission, camp: menu.mission ? campCtx(menu.mission) : undefined });
  client.send({ c: 'speed', v: menu.speed });
  try { await client.ready; } catch (e) { alert((e as Error).message); backToMenu(); return; } await load.set(0.45, 'Deploying forces…'); await firstSnap; client.onSnap = null;
  client.interpolate(performance.now() + 100);

  const canvas = document.getElementById('gl') as HTMLCanvasElement, ovc = document.getElementById('ov') as HTMLCanvasElement;
  const stage = new Stage(canvas); stage.renderer.info.autoReset = false; stage.setQuality(menu.quality);
  await load.set(0.6, 'Building the battlefield…');
  const view = new WorldView(stage, client), fx = new Fx(stage, client), weather = new Weather(stage, client, menu.weather ?? 'dynamic'), sfx = new Sfx();
  let pushT = 0;
  const ctx: Ctx = {
    client, stage, view, fx, sfx, me: 0, spectate: !!menu.spectate, cfg, sel: new Set(), selB: null, mode: null, hint: '', menuOpen: false,
    hover: { x: 0, z: 0, ok: false, unit: null, bld: null, pt: null }, cursor: null, debug: { showAI: false, showRange: true, showPerf: false, clickSpawn: false, spawnKind: 'tank', spawnN: 5, spawnOwner: 1, showHeight: false },
    pings: [], box: null, carpet: null, unpack: null, alerts: [], buildType: null, ghost: null, buildRot: false, buildYaw: 0, buildDir: null, buildAnchor: null, rosterOpen: false,
    startBuild(t) { if (DEFENSES.includes(t)) t = factionOf(ctx)?.defense ?? t; ctx.unpack = null; const why = buildBlock(ctx, t); if (why) { ctx.controls?.flash(why); return; } ctx.buildType = t; ctx.mode = 'build'; ctx.ghost = null; ctx.buildAnchor = null; ctx.buildDir = null; ctx.buildYaw = 0; },
    pushCfg() { clearTimeout(pushT); pushT = window.setTimeout(() => client.setCfg(ctx.cfg), 80); },
    quit() { backToMenu(); },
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
  if (menu.mission) mountMission(ctx); else mountVoice(ctx, false);
  controls.centerBase();
  await load.set(0.85, 'Compiling shaders…'); stage.renderer.compile(stage.scene, stage.camera); await load.set(1, 'Ready'); load.done();
  stage.target.y = 0; (window as any).__game = { client, stage, view, fx, ctx, controls, spec, overlay, minimap, hud };
  mountSaves(ctx, menu);

  let lastInfo = { calls: 0, triangles: 0 }; let last = performance.now(), gy = client.terrain.heightAt(stage.target.x, stage.target.z), fps = 60, frameAvg = 16;
  const frame = (t: number) => {
    requestAnimationFrame(frame);
    const raw = t - last, dt = Math.min(0.1, raw / 1000); last = t;
    stage.renderer.info.reset();
    client.interpolate(t); if (spec?.directed) director.update(dt, client); else controls.update(dt);
    gy += (client.terrain.heightAt(stage.target.x, stage.target.z) - gy) * Math.min(1, dt * 4);
    stage.updateCamera(dt, gy); view.update(t, dt); weather.update(client.time, dt); if (!ctx.spectate) { sfx.handle(client.events, stage.target.x, stage.target.z, stage.zoom, (o) => client.players[o]?.team === client.players[ctx.me]?.team, ctx.me, client.players[ctx.me]?.team, stage.yaw); hud.handleEvents(client.events); } if (!ctx.spectate) sfx.ambient(client, ctx.me, stage.target.x, stage.target.z, stage.zoom); fx.update(dt);
    view.setGhost(ctx.mode === 'build' && ctx.ghost && ctx.buildType ? { type: ctx.buildType, gx: ctx.ghost.gx, gz: ctx.ghost.gz, cx: ctx.ghost.cx, cz: ctx.ghost.cz, w: cfg.buildings[ctx.buildType].w, d: cfg.buildings[ctx.buildType].d, yaw: ctx.ghost.yaw, ok: ctx.ghost.ok } : null);
    overlay.draw(t); minimap.draw(t);
    fps += (1000 / Math.max(1, raw) - fps) * 0.05; frameAvg += (raw - frameAvg) * 0.05;
    const i = lastInfo;
    if (spec) spec.update(t); else hud.update(t, fps, ctx.debug.showPerf ? `FPS ${fps.toFixed(0)} · frame ${frameAvg.toFixed(1)}ms<br>render scale ${stage.ratio.toFixed(2)} · ${stage.quality}<br>SIM ${client.stepMs.toFixed(2)}ms/tick · ${client.stepsPerSec.toFixed(0)} tps · snap ${client.snapRate.toFixed(0)}/s<br>draw ${i.calls} · tris ${(i.triangles / 1000).toFixed(0)}k<br>units ${client.units.length} · blocks ${view.stats.blocks} · fx ${fx.particleCount}<br>proj ${client.counts.proj} · wrecks ${client.wrecks.length}` : '', raw);
    stage.render(raw, t); lastInfo = { calls: stage.renderer.info.render.calls, triangles: stage.renderer.info.render.triangles };
  };
  requestAnimationFrame(frame);
}
boot();
