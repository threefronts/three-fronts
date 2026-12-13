import { upgradeHost, upgradeLock } from '../config';
import { effectiveUnits, mergeMods } from '../factions';
import type { Building } from '../entities';
import type { World } from '../world';
import { hasBuilding } from './construction';
import { READY, type BlockReason } from './locks';

export function researchLock(w: World, pid: number, id: string): BlockReason {
  const p = w.players[pid]; if (!p || p.defeated) return 'Unavailable';
  if (!w.allows(pid, 'upgrades', id)) return 'Not available in this mission';
  const why = upgradeLock(w.cfg, id, p.faction, p.upgrades, (t) => hasBuilding(w, pid, t), undefined, !w.skirmish); if (why) return why;
  if (researching(w, pid, id)) return 'Researching';
  if (!researchHost(w, pid, id)) return 'Building busy';
  return p.money < w.cfg.upgrades[id].cost ? `Need $${w.cfg.upgrades[id].cost}` : READY;
}

export function canResearch(w: World, pid: number, id: string) {
  return !researchLock(w, pid, id);
}

export function researching(w: World, pid: number, id?: string) {
  return w.buildings.find((b) => b.owner === pid && b.research && (id === undefined || b.research.id === id) && !b.dead) ?? null;
}

function researchHost(w: World, pid: number, id: string, bid = -1) {
  const u = w.cfg.upgrades[id], t = u && upgradeHost(u, w.players[pid].faction, !w.skirmish);
  return w.buildings.find((b) => b.owner === pid && b.type === t && (bid < 0 || b.id === bid) && b.done && !b.dead && !b.research) ?? null;
}

export function research(w: World, pid: number, id: string, bid = -1): boolean {
  if (researchLock(w, pid, id)) return false;
  const b = researchHost(w, pid, id, bid); if (!b) return false;
  const p = w.players[pid], u = w.cfg.upgrades[id];
  p.money -= u.cost; p.spent += u.cost; b.research = { id, t: u.time }; return true;
}

export function cancelResearch(w: World, pid: number, bid: number) {
  const b = w.bById.get(bid), p = w.players[pid]; if (!b?.research || !p || b.owner !== pid) return;
  const c = w.cfg.upgrades[b.research.id].cost; p.money += c; p.spent -= c; b.research = null;
}

export function stepResearch(w: World, b: Building, dt: number) {
  const r = b.research; if (!r || b.owner < 0 || w.players[b.owner].defeated) return;
  if ((r.t -= dt * (0.5 + 0.5 * b.frac)) > 0) return;
  b.research = null; grantUpgrade(w, b.owner, r.id); w.emit({ t: 'upgrade', x: b.cx, z: b.cz, owner: b.owner, id: r.id });
}

export function grantUpgrade(w: World, pid: number, id: string) {
  const p = w.players[pid], up = w.cfg.upgrades[id]; if (!p || !up || p.upgrades.has(id)) return;
  const old = p.defs, oldB = p.eff.buildingHp;
  p.upgrades.add(id); p.eff = mergeMods(p.eff, up.mods); p.defs = effectiveUnits(w.cfg, p.eff);
  for (const u of w.units) if (u.owner === pid && u.alive) { const k = p.defs[u.kind].hp / old[u.kind].hp; u.maxHp *= k; u.hp *= k; }
  const kb = p.eff.buildingHp / oldB;
  if (kb !== 1) for (const b of w.buildings) if (b.owner === pid) { b.maxBlockHp *= kb; for (let i = 0; i < b.total; i++) b.hp[i] *= kb; b.dirty = true; }
}
