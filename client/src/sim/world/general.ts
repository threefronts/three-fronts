import { TREE, type Balance, type NodeId } from '../config';
import type { Building, Player, Unit } from '../entities';
import type { World } from '../world';

export const treeOf = (fid: string) => TREE[fid] ?? [];
export const picked = (p: Player | undefined, id: NodeId) => !!p?.picks.includes(id);
export const sparePicks = (cfg: Balance, gen: number, picks: readonly string[]) => cfg.general.picks.slice(0, gen).reduce((a, b) => a + b, 0) - picks.length;

export function nodeLock(cfg: Balance, fid: string, gen: number, picks: readonly string[], id: NodeId): string {
  const node = treeOf(fid).find(([n]) => n === id);
  if (!node) return 'Not in your command tree';
  if (picks.includes(id)) return 'Already picked';
  const need = cfg.general.tiers[node[1] - 1];
  if (gen < need) return `Requires General rank ${need}`;
  return sparePicks(cfg, gen, picks) > 0 ? '' : 'No picks left · rank up by destroying the enemy';
}
export const pickLock = (w: World, pid: number, id: NodeId) => { const p = w.players[pid]; return p ? nodeLock(w.cfg, p.faction, p.gen, p.picks, id) : 'No such player'; };

export function pick(w: World, pid: number, id: NodeId) {
  if (pickLock(w, pid, id)) return false;
  w.players[pid].picks.push(id);
  w.emit({ t: 'picked', owner: pid, k: id, x: w.players[pid].baseX, z: w.players[pid].baseZ });
  return true;
}

export function addCp(w: World, pid: number, v: number) {
  const p = w.players[pid], R = w.cfg.general.ranks; if (!p || p.defeated || v <= 0) return;
  p.cp += v;
  while (p.gen < R.length && p.cp >= R[p.gen]) { p.gen++; w.emit({ t: 'rankUp', owner: pid, rank: p.gen, x: p.baseX, z: p.baseZ }); }
}

export function onUnitDestroyed(w: World, u: Unit, by: number, cost: number) {
  const killer = w.players[by];
  if (!killer || killer.team === u.team) return;
  addCp(w, by, cost); addCp(w, u.owner, cost * w.cfg.general.loss);
  if (picked(killer, 'bounty')) { const v = cost * w.cfg.general.bounty; killer.money += v; killer.earned += v; }
}

export function onBuildingDestroyed(w: World, b: Building) {
  const killer = w.players[b.lastBy];
  if (!killer || b.owner < 0 || killer.team === b.team) return;
  const cost = w.cfg.buildings[b.type].cost;
  addCp(w, b.lastBy, cost); addCp(w, b.owner, cost * w.cfg.general.loss);
}

export const startsVeteran = (p: Player, u: Unit) => (u.kind === 'tank' && picked(p, 'vetTanks')) || (u.kind === 'squad' && picked(p, 'vetRifles'));
export const xpMult = (w: World, p: Player | undefined) => (picked(p, 'hardened') ? w.cfg.general.hardened : 1);
