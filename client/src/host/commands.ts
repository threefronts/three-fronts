import type { AIPlayer } from '../ai/brain';
import type { World } from '../sim/world';
import type { Cmd } from './protocol';

export type SimCmd = Exclude<Cmd, { c: 'init' | 'load' | 'save' | 'report' | 'speed' | 'pause' | 'replay' | 'play' }>;
export const isSimCmd = (c: Cmd): c is SimCmd => !['init', 'load', 'save', 'report', 'speed', 'pause', 'replay', 'play'].includes(c.c);

function ids(world: World, list: number[]) { const set = new Set(list); return world.units.filter((u) => set.has(u.id) && u.alive && !u.locked); }

const unattached = (world: World, list: number[]) => ids(world, list).filter((u) => !u.garrison && !u.ride);

export function applyCmd(w: World, c: SimCmd) {
  switch (c.c) {
    case 'build': w.placeBuilding(c.pid, c.type, c.x, c.z, c.ids ?? [], !!c.rot, !!c.q, c.dir, c.yaw); break;
    case 'sell': w.sellBuilding(c.pid, c.bid); break;
    case 'buildAt': { const b = w.bById.get(c.bid), us = ids(w, c.ids); if (b && !b.dead && us.length && (b.owner === us[0].owner || b.owner < 0)) w.orderBuild(us, b, !!c.q); break; }
    case 'move': w.orderMove(unattached(w, c.ids), c.x, c.z, c.attack, !!c.q); break;
    case 'attack': { const t = c.tk === 'u' ? w.units.find((u) => u.id === c.tid) : w.bById.get(c.tid); if (t) w.orderAttack(unattached(w, c.ids), t, !!c.q, c.lock); break; }
    case 'hold': w.orderHold(ids(w, c.ids)); break;
    case 'guard': { const t = c.tk === 'u' ? w.units.find((u) => u.id === c.tid) : c.tk === 'b' ? w.bById.get(c.tid!) : null; w.orderGuard(unattached(w, c.ids), c.x, c.z, t ?? null); break; }
    case 'retreat': w.orderRetreat(unattached(w, c.ids)); break;
    case 'scatter': w.orderScatter(unattached(w, c.ids)); break;
    case 'forceFire': { const t = c.uid !== undefined ? w.units.find((u) => u.id === c.uid && u.alive) ?? null : c.bid !== undefined ? w.bById.get(c.bid) ?? null : null; w.orderForceFire(unattached(w, c.ids), c.x, c.z, t); break; }
    case 'garrison': { const b = w.bById.get(c.bid); if (b) w.orderGarrison(ids(w, c.ids), b, true, !!c.q); break; }
    case 'board': { const v = w.units.find((u) => u.id === c.tid); if (v) w.orderBoard(ids(w, c.ids), v, true, !!c.q); break; }
    case 'unloadOne': w.unloadOne(c.pid, c.bid, c.uid); break;
    case 'harvest': w.orderHarvest(ids(w, c.ids), w.points.find((p) => p.id === c.pt) ?? null, !!c.q); break;
    case 'stop': w.stop(ids(w, c.ids)); break;
    case 'rally': w.setRally(c.pid, c.bid, c.x, c.z); break;
    case 'unload': w.unload(c.pid, c.bid); break;
    case 'dequeue': w.dequeue(c.pid, c.bid, c.index); break;
    case 'queue': w.queueUnit(c.pid, c.kind, c.bid); break;
    case 'power': w.usePower(c.pid, c.kind, c.x, c.z, c.x2, c.z2); break;
    case 'pick': w.pick(c.pid, c.id); break;
    case 'research': w.research(c.pid, c.id, c.bid); break;
    case 'cancelResearch': w.cancelResearch(c.pid, c.bid); break;
    case 'deploy': w.toggleDeploy(ids(w, c.ids), !!c.q); break;
    case 'recover': w.recover(unattached(w, c.ids), c.wid, !!c.q); break;
    case 'fort': w.fortRubble(c.pid, c.bid, c.ids, !!c.q); break;
    case 'bolt': w.bolt(c.pid, ids(w, c.ids), c.k); break;
    case 'tandem': w.loadTandem(c.pid, ids(w, c.ids)); break;
    case 'repeat': w.setRepeat(c.pid, c.bid, c.v); break;
    case 'marker': w.addMarker(c.pid, c.kind, c.x, c.z); break;
    case 'cfg': w.cfg = c.cfg; w.refreshDefs(); w.terrain.waterLevel = c.cfg.terrain.waterLevel; break;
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
