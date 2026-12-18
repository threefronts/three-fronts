/// <reference lib="webworker" />
import { installAI, AIPlayer } from '../ai/brain';
import { BTYPES, KINDS, P_STRIDE, PT_STRIDE, U_AUX_SLOT, U_FLAGS_SLOT, U_LOCK_SLOT, U_STRIDE, UF, W_STRIDE, BI_STRIDE, WEAPONS, type Cmd, type InitReply, type Snap } from './protocol';
import { World } from '../sim/world';
import { Building, Unit } from '../sim/entities';
import { deployed, lockedOn, stealthed } from '../sim/abilities';
import { BOLT, dugIn, hiddenCache, painted, recoverable } from '../sim/habits';
import { loadWorld, pack, primeSave, saveWorld, unpack } from './save';
import { getMission, missionInfo, sidesOf, startMission } from '../campaign/missions';
import { Recorder } from './report';

let w: World | null = null, viewer = -1, fogSent = -1, rec = new Recorder();
const sent = new Set<number>(), ptSeen = new Map<number, number[]>();
const staticB = (b: Building) => ({ id: b.id, type: b.type, owner: b.owner, team: b.team, gx: b.gx, gz: b.gz, cx: b.cx, cz: b.cz, w: b.w, d: b.d, floors: b.floors, baseY: b.baseY, capacity: b.capacity, yaw: b.yaw });
let speed = 1, paused = false, lastPost = 0, lastTerrain = 0, stepMsAvg = 0, steps = 0, stepsT = 0, sps = 0;
const DT = 1 / 30;

const hidden = (world: World, x: number, z: number) => viewer >= 0 && !world.visible(viewer, x, z);
const ownTeam = (o: { team: number }) => viewer < 0 || o.team === viewer;
const ownView = (b: Building) => viewer < 0 || b.team === viewer || (b.owner < 0 && b.gTeam === viewer);
const seen = (world: World, b: Building) => ownView(b) || ((world.visible(viewer, b.cx, b.cz) || world.visible(viewer, b.gx, b.gz) || world.visible(viewer, b.gx + b.w * 2, b.gz + b.d * 2)) && !hiddenCache(world, b, viewer));
const shown = (b: Building) => b.owner < 0 || seen(w!, b);

function packTerrain(world: World, full = true) {
  const t = world.terrain, N = t.n, r = t.snapshotRect, x0 = full ? 0 : Math.max(0, r[0]), z0 = full ? 0 : Math.max(0, r[1]), x1 = full ? N - 1 : Math.min(N - 1, r[2]), z1 = full ? N - 1 : Math.min(N - 1, r[3]);
  const W = x1 - x0 + 1, out = new Float32Array(W * (z1 - z0 + 1) * 4);
  for (let j = z0, o = 0; j <= z1; j++) for (let k = j * N + x0, e = k + W; k < e; k++, o += 4) { out[o] = t.h[k]; out[o + 1] = t.scorch[k]; out[o + 2] = t.rubble[k]; out[o + 3] = t.paved[k]; }
  r[0] = r[1] = Infinity; r[2] = r[3] = -Infinity; t.dirty = false;
  return { data: out, rect: [x0, z0, W, z1 - z0 + 1] };
}

function init(c: Extract<Cmd, { c: 'init' }>) {
  const m = c.mission ? getMission(c.mission) : undefined;
  if (c.mission && !m) { postMessage({ m: 'error', text: `Unknown mission ${c.mission}` }); return; }
  const specs = m ? sidesOf(m).map((s, i) => ({ name: s.name, human: i === 0, team: s.team, faction: s.faction, sub: s.sub, slot: s.slot, bare: true })) : c.specs;
  const nw = new World(specs, 1, c.cfg, m?.map ?? c.map);
  if (m) startMission(nw, m.id, c.camp ?? {}); else installAI(nw, c.ai);
  begin(nw, true);
}

function load(data: Uint8Array) {
  unpack(data).then(loadWorld).then((r) => { for (const b of r.w.buildings) b.dirty = true; begin(r.w, false); })
    .catch((e) => postMessage({ m: 'error', text: `Could not load save: ${e?.message ?? e}` }));
}

function save() {
  if (!w) return;
  const d = saveWorld(w);
  pack(d).then((data) => postMessage({ m: 'saved', data, time: d.time }, [data.buffer]), (e) => postMessage({ m: 'error', text: `Save failed: ${e?.message ?? e}` }));
}

function begin(nw: World, fresh: boolean) {
  w = nw; rec = new Recorder();
  viewer = w.players.find((p) => p.human)?.team ?? -1; fogSent = -1; sent.clear(); ptSeen.clear();
  if (viewer >= 0 && fresh) w.stepVision(1);
  primeSave(w);
  const r: InitReply = {
    m: 'init', match: w.id, setup: w.players.map((p) => ({ faction: p.faction, sub: p.sub, slot: p.slot, eff: p.eff })), size: w.size, biome: w.map.biome, mapName: w.map.name, terrain: packTerrain(w).data,
    buildings: w.buildings.filter(shown).map(staticB),
    points: w.points.map((p) => ({ id: p.id, kind: p.kind, x: p.x, z: p.z, baseY: p.baseY })), players: playerInfo(w), bridges: w.bridges,
  };
  w.buildings.filter(shown).forEach((b) => sent.add(b.id));
  postMessage(r, [r.terrain.buffer]);
}

function playerInfo(world: World) {
  const pop = new Map<number, number>(); for (const u of world.units) pop.set(u.owner, (pop.get(u.owner) ?? 0) + 1);
  return world.players.map((p) => ({ id: p.id, team: p.team, name: p.name, human: p.human, color: p.color, money: p.money, income: p.income, defeated: p.defeated, cdB: p.cd.barrage, cdC: p.cd.carpet, cd: { ...p.cd }, ups: [...p.upgrades], heroCd: p.heroCd, heroLost: p.heroLost, kills: p.kills, lost: p.lost, spent: p.spent, made: p.made, earned: Math.round(p.earned), pop: pop.get(p.id) ?? 0, tally: p.tally, reqT: p.reqT, reqLost: p.reqLost, morale: p.morale, surgeT: p.surgeT, scrap: p.scrap, cp: p.cp, gen: p.gen, picks: [...p.picks] }));
}

function snapshot(world: World): Snap {
  rec.record(world);
  const us = viewer < 0 ? world.units : world.units.filter((u) => u.team === viewer || (!u.garrison && !u.ride && !hidden(world, u.x, u.z) && !stealthed(world, u))), units = new Float32Array(us.length * U_STRIDE);
  const targeted = new Set(world.units.filter((u) => u.lockT > 0).map((u) => u.lockId)), locked = new Set(world.units.filter((u) => u.lockT >= world.cfg.abilities.lock.time).map((u) => u.lockId));
  us.forEach((u, i) => {
    const o = i * U_STRIDE;
    units[o] = u.id; units[o + 1] = KINDS.indexOf(u.kind); units[o + 2] = u.owner; units[o + 3] = u.x; units[o + 4] = u.z; units[o + 5] = u.y;
    units[o + 6] = u.heading; units[o + 7] = u.turret; units[o + 8] = u.hp; units[o + 9] = u.maxHp; units[o + 10] = u.garrison ? u.garrison.id : u.ride ? u.ride.id : 0;
    units[o + 11] = u.flash > 0 ? 1 : 0; units[o + 12] = u.target ? (u.target as any).id : 0; units[o + 13] = u.rank; units[o + 14] = u.order.type === 'idle' && !u.garrison ? 1 : 0;
    units[o + 15] = u.deployT < 0 ? 0 : deployed(world, u) ? 2 : 1;
    units[o + U_FLAGS_SLOT] = (u.horde ? UF.horde : 0) | (u.buffT > 0 ? UF.frenzy : 0) | (stealthed(world, u) ? UF.stealth : 0) | (u.kind === 'medic' && world.time - u.firedT < 0.7 ? UF.heal : 0)
      | (u.paintT > world.time && (viewer < 0 || painted(world, u, viewer)) ? UF.painted : 0) | (dugIn(world, u) ? UF.dug : 0) | (world.inCraterCover(u) ? UF.cover : 0)
      | (u.bolts & BOLT.armor ? UF.armor : 0) | (u.bolts & BOLT.rockets ? UF.rockets : 0) | (u.bolts & BOLT.turbo ? UF.turbo : 0) | (u.riders.length ? UF.manned : 0) | (u.locked ? UF.locked : 0) | (u.cd > 0 ? UF.reload : 0) | (targeted.has(u.id) ? UF.lockedOn : 0) | (locked.has(u.id) ? UF.lockDone : 0) | (u.tandem && (viewer < 0 || u.team === viewer) ? UF.tandem : 0);
    units[o + U_AUX_SLOT] = u.packed ? BTYPES.indexOf(u.packed as never) : -1;
    units[o + U_LOCK_SLOT] = lockedOn(world, u) ? Math.min(1, u.lockT / world.cfg.abilities.lock.time) : -1;
  });
  const ws = viewer < 0 ? world.wrecks : world.wrecks.filter((u) => !hidden(world, u.x, u.z)), wrecks = new Float32Array(ws.length * W_STRIDE);
  ws.forEach((u, i) => { const o = i * W_STRIDE; wrecks[o] = u.id; wrecks[o + 1] = KINDS.indexOf(u.kind); wrecks[o + 2] = u.owner; wrecks[o + 3] = u.x; wrecks[o + 4] = u.z; wrecks[o + 5] = u.y; wrecks[o + 6] = u.heading; wrecks[o + 7] = u.wreckT; wrecks[o + 8] = recoverable(world, u) ? u.recover / world.cfg.fx.recovery.time : -1; wrecks[o + 9] = u.scrap ?? 0; });
  const ps = viewer < 0 ? world.projectiles : world.projectiles.filter((p) => !hidden(world, p.x, p.z)), projs = new Float32Array(ps.length * P_STRIDE);
  ps.forEach((p, i) => { const o = i * P_STRIDE; projs[o] = p.x; projs[o + 1] = p.y; projs[o + 2] = p.z; projs[o + 3] = p.vx; projs[o + 4] = p.vy; projs[o + 5] = p.vz; projs[o + 6] = WEAPONS.indexOf(p.weapon); projs[o + 7] = p.guided ? 2 : p.heavy ? 3 : p.src?.kind === 'howitzer' && world.players[p.owner]?.faction === 'militia' ? 1 : 0; });
  const newB = world.buildings.filter((b) => !sent.has(b.id) && shown(b)); newB.forEach((b) => sent.add(b.id));
  const bs = world.buildings.filter((b) => sent.has(b.id) && seen(world, b)), binfo = new Float32Array(bs.length * BI_STRIDE), bdirty: Snap['bdirty'] = [], queues: Snap['queues'] = [], research: Snap['research'] = [];
  bs.forEach((b: Building, i) => {
    const o = i * BI_STRIDE; binfo[o] = b.id; binfo[o + 1] = b.frac; binfo[o + 2] = b.type === 'tunnel' ? (b.team === viewer ? world.tunnelUnits(b.owner).length : 0) : b.garrison.length; binfo[o + 3] = b.collapsed ? 2 : b.collapseT >= 0 ? 1 : 0;
    binfo[o + 4] = b.garrison.length ? b.gTeam : -1; binfo[o + 5] = b.lastHit; binfo[o + 6] = b.construct;
    binfo[o + 7] = b.aim; binfo[o + 8] = b.rally && b.team === viewer ? b.rally.x : -1; binfo[o + 9] = b.rally && b.team === viewer ? b.rally.z : -1;
    binfo[o + 10] = b.health;
    binfo[o + 11] = b.owner >= 0 && b.done ? world.buildingIncome(b) : 0;
    binfo[o + 12] = (b.repeat && ownView(b) ? 1 : 0) | (b.charges > 0 && ownView(b) ? 2 : 0) | (viewer >= 0 && painted(world, b, viewer) ? 4 : 0) | (b.forted || b.packed ? 8 : 0) | (b.scrap > 0 ? 16 : 0);
    if (b.queue.length && ownView(b)) queues.push({ id: b.id, q: b.queue.map((q) => ({ kind: q.kind, t: q.t })) });
    if (b.research && ownView(b)) research.push({ id: b.id, r: b.research.id, t: b.research.t });
    if (b.dirty) {
      b.dirty = false;
      const L = b.level, dmg = new Uint8Array(b.total); for (let k = 0; k < b.total; k++) dmg[k] = Math.round(255 * Math.min(1, Math.max(0, 1 - b.hp[k] / L)));
      bdirty.push({ id: b.id, alive: b.alive.slice(), dmg });
    }
  });
  const pts = new Float32Array(world.points.length * PT_STRIDE);
  world.points.forEach((p, i) => {
    const live = [p.id, p.owner, p.ownerPlayer, p.capTeam, p.prog, p.stock, p.maxStock];
    if (viewer < 0 || p.owner === viewer || !hidden(world, p.x, p.z) || !ptSeen.has(p.id)) ptSeen.set(p.id, viewer < 0 || p.owner === viewer || !hidden(world, p.x, p.z) ? live : [p.id, -1, -1, -1, 0, p.stock, p.maxStock]);
    pts.set(ptSeen.get(p.id)!, i * PT_STRIDE);
  });
  const events = viewer < 0 ? world.events : world.events.filter((e) => e.x === undefined || !hidden(world, e.x, e.z ?? e.z0 ?? 0) || e.owner === undefined || world.players[e.owner]?.team === viewer);
  world.events = [];
  const fog = viewer >= 0 && world.vn && world.visN !== fogSent ? fogGrid(world) : undefined; if (fog) fogSent = world.visN;
  const s: Snap = {
    m: 'snap', time: world.time, tick: world.tickN, speed, paused, stepMs: stepMsAvg, stepsPerSec: sps, units, wrecks, projs, binfo, bdirty, newB: newB.map(staticB), points: pts,
    players: playerInfo(world), markers: world.markers.filter(ownTeam), chat: world.chat.filter(ownTeam).slice(-8), events, winner: world.winner,
    ai: world.ais.filter((a) => a instanceof AIPlayer).map((a) => { const p = a as AIPlayer; return { pid: p.pid, diff: p.diff, phase: p.phase, target: p.target?.label ?? '-', tasks: p.tasks.size }; }),
    fog, fogN: world.vn, queues, research, mission: missionInfo(world), down: world.bridges.map((b) => (b.down ? 1 : 0)), counts: { hash: world.hash.cells.length, proj: world.projectiles.length, pending: world.pending.length },
    zones: world.zones.map((z) => ({ kind: z.kind, team: z.team, x: z.x, z: z.z, r: z.r, until: z.until })),
    koth: world.cfg.mutators?.koth ? { team: world.kothTeam, left: world.kothLeft } : undefined,
  };
  return s;
}

function fogGrid(world: World) {
  const v = world.vis[viewer], e = world.expl[viewer], out = new Uint8Array(v.length);
  for (let i = 0; i < out.length; i++) out[i] = v[i] ? 2 : e[i];
  return out;
}

function ids(world: World, list: number[]) { const set = new Set(list); return world.units.filter((u) => set.has(u.id) && u.alive && !u.locked); }

const unattached = (world: World, list: number[]) => ids(world, list).filter((u) => !u.garrison && !u.ride);

function handle(c: Cmd) {
  if (c.c === 'init') return init(c);
  if (c.c === 'load') return load(c.data);
  if (c.c === 'save') return save();
  if (c.c === 'report') { if (w) postMessage(rec.report(w)); return; }
  if (!w) return;
  switch (c.c) {
    case 'build': w.placeBuilding(c.pid, c.type, c.x, c.z, c.ids ?? [], !!c.rot, !!c.q, c.dir, c.yaw); break;
    case 'sell': w.sellBuilding(c.pid, c.bid); break;
    case 'buildAt': { const b = w.bById.get(c.bid), us = ids(w, c.ids); if (b && !b.dead && us.length && (b.owner === us[0].owner || b.owner < 0)) w.orderBuild(us, b, !!c.q); break; }
    case 'move': w.orderMove(unattached(w, c.ids), c.x, c.z, c.attack, !!c.q); break;
    case 'attack': { const t = c.tk === 'u' ? w.units.find((u) => u.id === c.tid) : w.bById.get(c.tid); if (t) w.orderAttack(unattached(w, c.ids), t); break; }
    case 'hold': w.orderHold(ids(w, c.ids)); break;
    case 'guard': { const t = c.tk === 'u' ? w.units.find((u) => u.id === c.tid) : c.tk === 'b' ? w.bById.get(c.tid!) : null; w.orderGuard(unattached(w, c.ids), c.x, c.z, t ?? null); break; }
    case 'scatter': w.orderScatter(unattached(w, c.ids)); break;
    case 'forceFire': { const t = c.uid !== undefined ? w.units.find((u) => u.id === c.uid && u.alive) ?? null : c.bid !== undefined ? w.bById.get(c.bid) ?? null : null; w.orderForceFire(unattached(w, c.ids), c.x, c.z, t); break; }
    case 'garrison': { const b = w.bById.get(c.bid); if (b) w.orderGarrison(ids(w, c.ids), b, true); break; }
    case 'board': { const v = w.units.find((u) => u.id === c.tid); if (v) w.orderBoard(ids(w, c.ids), v, true); break; }
    case 'unloadOne': w.unloadOne(c.pid, c.bid, c.uid); break;
    case 'harvest': w.orderHarvest(ids(w, c.ids), w.points.find((p) => p.id === c.pt) ?? null); break;
    case 'stop': w.stop(ids(w, c.ids)); break;
    case 'rally': w.setRally(c.pid, c.bid, c.x, c.z); break;
    case 'unload': w.unload(c.pid, c.bid); break;
    case 'dequeue': w.dequeue(c.pid, c.bid, c.index); break;
    case 'queue': w.queueUnit(c.pid, c.kind, c.bid); break;
    case 'power': w.usePower(c.pid, c.kind, c.x, c.z, c.x2, c.z2); break;
    case 'pick': w.pick(c.pid, c.id); break;
    case 'research': w.research(c.pid, c.id, c.bid); break;
    case 'cancelResearch': w.cancelResearch(c.pid, c.bid); break;
    case 'deploy': w.toggleDeploy(ids(w, c.ids)); break;
    case 'recover': w.recover(unattached(w, c.ids), c.wid); break;
    case 'fort': w.fortRubble(c.pid, c.bid, c.ids); break;
    case 'bolt': w.bolt(c.pid, ids(w, c.ids), c.k); break;
    case 'tandem': w.loadTandem(c.pid, ids(w, c.ids)); break;
    case 'pack': w.pack(c.pid, c.bid); break;
    case 'unpack': w.unpack(c.pid, c.uid, c.x, c.z, !!c.rot, c.dir ?? null, c.yaw); break;
    case 'repeat': w.setRepeat(c.pid, c.bid, c.v); break;
    case 'marker': w.addMarker(c.pid, c.kind, c.x, c.z); break;
    case 'cfg': w.cfg = c.cfg; w.refreshDefs(); w.terrain.waterLevel = c.cfg.terrain.waterLevel; break;
    case 'speed': speed = c.v; break;
    case 'pause': paused = c.v; break;
    case 'reveal': w.reveals.push({ team: w.players[0].team, x: c.x, z: c.z, r: c.r, until: w.time + c.secs }); w.stepVision(1); break;
    case 'debug': {
      if (c.op === 'money') w.players[c.pid!].money += c.v ?? 1000;
      else if (c.op === 'spawn') for (let i = 0; i < (c.n ?? 1); i++) w.spawnUnit(c.kind!, c.pid!, c.x! + (i % 5) * 3, c.z! + Math.floor(i / 5) * 3);
      else if (c.op === 'place') w.addBuilding(c.type!, c.pid!, w.players[c.pid!].team, c.x!, c.z!);
      else if (c.op === 'kill') { for (const u of w.units) if (u.owner === c.pid) w.killUnit(u, -1); }
      else if (c.op === 'ai') { const a = w.ais.find((x) => (x as AIPlayer).pid === c.pid) as AIPlayer | undefined; if (a && c.diff) a.diff = c.diff; }
    }
  }
}

self.onmessage = (e: MessageEvent<Cmd>) => handle(e.data);

let last = performance.now(), acc = 0;
function loop() {
  const now = performance.now();
  if (w && !paused) {
    acc += Math.min(250, now - last) * speed;
    let n = 0;
    while (acc >= DT * 1000 && performance.now() - now < 24) {
      const t0 = performance.now(); w.step(DT); const ms = performance.now() - t0;
      stepMsAvg += (ms - stepMsAvg) * 0.05; acc -= DT * 1000; n++; steps++;
    }
    acc = Math.min(acc, 400);
    if (n > 0 && now - lastPost >= 30) {
      lastPost = now;
      if (now - stepsT > 1000) { sps = steps * 1000 / (now - stepsT); steps = 0; stepsT = now; }
      const s = snapshot(w); const tr: Transferable[] = [s.units.buffer, s.wrecks.buffer, s.projs.buffer, s.binfo.buffer, s.points.buffer];
      if (w.terrain.dirty && now - lastTerrain > 120 * speed) { const p = packTerrain(w, false); s.terrain = p.data; s.terrainRect = p.rect; lastTerrain = now; tr.push(s.terrain.buffer); }
      postMessage(s, tr);
    }
  } else if (w && paused && now - lastPost > 100) { lastPost = now; const s = snapshot(w); postMessage(s, [s.units.buffer, s.wrecks.buffer, s.projs.buffer, s.binfo.buffer, s.points.buffer]); }
  last = now;
  setTimeout(loop, 4);
}
loop();
export type { Unit };
