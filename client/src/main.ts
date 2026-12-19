import { SimClient } from './client/client';
import { createDebug, loadBalance } from './debug/panel';
import { Fx } from './render/fx';
import { Sfx } from './render/audio';
import { Stage } from './render/stage';
import { WorldView } from './render/worldView';
import { loadInfantry } from './render/infantry';
import { loadVehicles } from './render/vehicles';
import { loadBuildings } from './render/buildingGlb';
import { DEFENSES, type Balance } from './sim/config';
import { factionOf, idleBuild, type Ctx } from './ui/ctx';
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
import { layout, launch, takeLaunch, takeMenuFlag, backToMenu, takeCampaignFlag } from './ui/session';
import { showCampaign } from './ui/campaign/map';
import { mountMission } from './ui/campaign/mission';
import { loadProgress } from './campaign/progress';
import { gameSettings, gfx, storedQuality } from './ui/settings';
import { dayNightCycle } from './sim/daycycle';
import { mountVoice } from './ui/voice';
import { playMusic, preloadMusic } from './render/music';
import { mountSaves, slotBytes } from './ui/saves';
import { afterFrames, raiseCurtain } from './ui/curtain';
import { announceUpdates, installPendingUpdate } from './ui/updates';

type Loading = ReturnType<typeof showLoading>;
const NOT_A_PLAYER = -2, ATTRACT_TIMEOUT_MS = 40000, CFG_PUSH_DEBOUNCE_MS = 80, MINIMAP_PX = 236, SFX_TIMEOUT_MS = 8000, WARMUP_FRAMES = 10;

function matchFromUrl(q: URLSearchParams): LobbyResult {
  const map = q.get('map') ?? 'valley', def = getMap(map);
  return {
    map, seats: seatsFromParams(q, def.maxPlayers), quality: (q.get('q') as LobbyResult['quality']) ?? storedQuality() ?? 'high',
    ...gameSettings(q), ...(!q.has('daynight') && def.daynight ? { daynight: def.daynight } : {}), spectate: q.has('spec'),
  };
}

const menuChoice = async (campaign = false): Promise<LobbyResult | null> => ((campaign || (await showTitle()) === 'campaign') ? showCampaign() : showLobby());

async function runMenus(): Promise<LobbyResult | null> {
  const music = preloadMusic('title'), boot = showBootLoading(), screen = document.getElementById('screen')!;
  if (await installPendingUpdate((s, f) => boot.set(f ?? 0.02, s))) { location.reload(); return null; }
  const attract = startAttract(document.getElementById('gl') as HTMLCanvasElement, (p, s) => void boot.set(p, s));
  await Promise.race([Promise.all([attract.ready.catch((e) => console.error('menu battle failed', e)), music]), new Promise((r) => setTimeout(r, ATTRACT_TIMEOUT_MS))]);
  await boot.fadeOut(); document.body.classList.add('attract');
  attract.play(); playMusic('title');
  screen.style.opacity = ''; raiseCurtain();
  let r = await menuChoice(takeCampaignFlag());
  while (!r) r = await menuChoice();
  return r;
}

async function chooseMatch(): Promise<LobbyResult | null> {
  const q = new URLSearchParams(location.search), stored = takeLaunch(), toMenu = takeMenuFlag();
  if (stored) return stored;
  if (q.has('auto') && !toMenu) return matchFromUrl(q);
  const r = await runMenus(); if (r) launch(r);
  return null;
}

async function startSim(menu: LobbyResult, load: Loading): Promise<{ client: SimClient; cfg: Balance } | null> {
  const cfg = loadBalance(), { specs, ai } = layout(menu);
  cfg.cycle = dayNightCycle(cfg.cycle, menu.daynight); cfg.economy.startMoney = menu.money;
  const client = new SimClient(), firstSnap = new Promise<void>((r) => (client.onSnap = r));
  const saved = menu.load ? await slotBytes(menu.load).catch(() => null) : null, film = menu.replay ? await slotBytes(menu.replay).catch(() => null) : null;
  if (film) client.play(film); else if (saved) client.load(saved); else client.send({ c: 'init', specs, cfg, ai, map: menu.map, ...(menu.mission ? { mission: menu.mission, camp: loadProgress().flags } : {}) });
  client.send({ c: 'speed', v: menu.speed });
  try { await client.ready; } catch (e) { alert((e as Error).message); backToMenu(); return null; }
  await load.set(0.45, 'Deploying forces…'); await firstSnap; client.onSnap = null;
  client.interpolate(performance.now() + 100);
  return { client, cfg };
}

function createCtx(client: SimClient, cfg: Balance, stage: Stage, spectate: boolean, setMenu: (open: boolean) => void): Ctx {
  let pushT = 0;
  const ctx: Ctx = {
    client, stage, view: new WorldView(stage, client), fx: new Fx(stage, client), sfx: new Sfx(), me: 0, spectate, cfg, sel: new Set(), groups: new Map(), selB: null, mode: null, hint: '', menuOpen: false,
    hover: { x: 0, z: 0, ok: false, unit: null, bld: null, pt: null }, cursor: null, debug: { showAI: false, showRange: true, showPerf: false, clickSpawn: false, spawnKind: 'tank', spawnN: 5, spawnOwner: 1, showHeight: false },
    pings: [], box: null, carpet: null, recentAlerts: [], build: idleBuild(), rosterOpen: false,
    startBuild(t) {
      if (DEFENSES.includes(t)) t = factionOf(ctx)?.defense ?? t;
      const why = buildBlock(ctx, t); if (why) { ctx.controls?.flash(why); return; }
      ctx.build = { ...idleBuild(), type: t }; ctx.mode = 'build';
    },
    pushCfg() { clearTimeout(pushT); pushT = window.setTimeout(() => client.setCfg(ctx.cfg), CFG_PUSH_DEBOUNCE_MS); },
    quit() { backToMenu(); },
    menu(open = true) { setMenu(open); },
  };
  return ctx;
}

function ghostOf(ctx: Ctx) {
  const { type, ghost } = ctx.build;
  if (ctx.mode !== 'build' || !ghost || !type) return null;
  const { w, d } = ctx.cfg.buildings[type];
  return { type, gx: ghost.gx, gz: ghost.gz, cx: ghost.cx, cz: ghost.cz, w, d, yaw: ghost.yaw, ok: ghost.ok };
}

const perfText = (ctx: Ctx, fps: number, frameAvg: number, info: { calls: number; triangles: number }) => {
  const { client, stage, view, fx } = ctx;
  return `FPS ${fps.toFixed(0)} · frame ${frameAvg.toFixed(1)}ms<br>render scale ${stage.ratio.toFixed(2)} · ${stage.quality}<br>SIM ${client.stepMs.toFixed(2)}ms/tick · ${client.stepsPerSec.toFixed(0)} tps · snap ${client.snapRate.toFixed(0)}/s<br>draw ${info.calls} · tris ${(info.triangles / 1000).toFixed(0)}k<br>units ${client.units.length} · blocks ${view.stats.blocks} · fx ${fx.particleCount}<br>proj ${client.counts.proj} · wrecks ${client.wrecks.length}`;
};

function playerAudio(ctx: Ctx) {
  const { client, stage, sfx } = ctx, me = ctx.spectate ? NOT_A_PLAYER : ctx.me, team = client.players[me]?.team ?? NOT_A_PLAYER;
  sfx.handle(client.events, stage.target.x, stage.target.z, stage.zoom, (o) => client.players[o]?.team === team, me, team, stage.yaw);
  sfx.ambient(client, stage.target.x, stage.target.z, stage.zoom);
}

function runFrameLoop(ctx: Ctx, controls: Controls, hud: Hud, overlay: Overlay, minimap: Minimap, spec: Spectate | null, director: Director) {
  const { client, stage, view, fx } = ctx;
  let info = { calls: 0, triangles: 0 }, last = performance.now(), groundY = client.terrain.heightAt(stage.target.x, stage.target.z), fps = 60, frameAvg = 16;
  const frame = (t: number) => {
    requestAnimationFrame(frame);
    const raw = t - last, dt = Math.min(0.1, raw / 1000); last = t;
    stage.renderer.info.reset();
    client.interpolate(t);
    if (spec?.directed) director.update(dt, client); else controls.update(dt);
    groundY += (client.terrain.heightAt(stage.target.x, stage.target.z) - groundY) * Math.min(1, dt * 4);
    stage.updateCamera(dt, groundY); view.update(t, dt);
    playerAudio(ctx); if (!ctx.spectate) hud.handleEvents(client.events);
    view.setGhost(ghostOf(ctx));
    overlay.draw(t); minimap.draw(t); fx.update(dt);
    fps += (1000 / Math.max(1, raw) - fps) * 0.05; frameAvg += (raw - frameAvg) * 0.05;
    if (spec) spec.update(t); else hud.update(t, fps, ctx.debug.showPerf ? perfText(ctx, fps, frameAvg, info) : '', raw);
    stage.render(raw, t); info = { calls: stage.renderer.info.render.calls, triangles: stage.renderer.info.render.triangles };
  };
  requestAnimationFrame(frame);
}

async function boot() {
  void announceUpdates();
  const menu = await chooseMatch(); if (!menu) return;
  const load = showLoading(menu), models = Promise.all([loadInfantry(), loadVehicles(), loadBuildings()]);
  if (await installPendingUpdate((s, f) => load.set(f ?? 0.02, s))) { launch(menu); return; }
  await load.set(0.08, 'Generating terrain and cities…');
  const sim = await startSim(menu, load); if (!sim) return;
  const { client, cfg } = sim;

  const canvas = document.getElementById('gl') as HTMLCanvasElement, ovc = document.getElementById('ov') as HTMLCanvasElement;
  const stage = new Stage(canvas, gfx); stage.renderer.info.autoReset = false; stage.setQuality(menu.quality);
  await load.set(0.6, 'Building the battlefield…'); await models;
  const ctx = createCtx(client, cfg, stage, !!menu.spectate, (open) => hud.setMenu(open));
  stage.setLook(client.biome);
  stage.cycle = ctx.cfg.cycle;
  document.body.dataset.fac = client.setup[0]?.faction ?? '';
  const controls = ctx.controls = new Controls(ctx, canvas), overlay = new Overlay(ctx, ovc), minimap = new Minimap(ctx, document.createElement('canvas'));
  const hud = new Hud(ctx), spec = ctx.spectate ? new Spectate(ctx) : null, director = new Director(stage);
  document.body.classList.toggle('spec', ctx.spectate);
  hud.mmCanvas.replaceWith(minimap.canvas); minimap.canvas.style.cssText = `position:static;width:${MINIMAP_PX}px;height:${MINIMAP_PX}px;border-radius:2px;cursor:pointer`;
  overlay.resize(); addEventListener('resize', () => overlay.resize());
  createDebug(ctx);
  mountVoice(ctx);
  mountMission(ctx);
  controls.centerBase(); if (!ctx.spectate) controls.selectStart();
  await load.set(0.8, 'Compiling shaders…'); stage.renderer.compile(stage.scene, stage.camera);
  stage.target.y = 0; (window as any).__game = { client, stage, view: ctx.view, fx: ctx.fx, ctx, controls, spec, overlay, minimap, hud };
  mountSaves(ctx, menu);
  runFrameLoop(ctx, controls, hud, overlay, minimap, spec, director);
  await load.set(0.9, 'Loading sound…'); void preloadMusic(factionOf(ctx)?.id ?? 'title'); await Promise.race([ctx.sfx.ready, new Promise((r) => setTimeout(r, SFX_TIMEOUT_MS))]);
  await load.set(1, 'Ready'); await afterFrames(WARMUP_FRAMES);
  await load.finish(); stage.settle(); raiseCurtain(); playMusic(factionOf(ctx)?.id ?? 'title');
}
boot();
