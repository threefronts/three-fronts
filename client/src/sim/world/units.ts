import { discountedCost, isAir, isHero, isInf, type UnitDef, type UnitKind } from '../config';
import { Unit, armorOf } from '../entities';
import { effectiveUnits } from '../factions';
import { moraleCostMult } from '../habits';
import type { World } from '../world';
import { promote } from './damage';
import { startsVeteran } from './general';

export function unitDef(w: World, owner: number, kind: UnitKind): UnitDef {
  return w.players[owner]?.defs[kind] ?? w.cfg.units[kind];
}

export function refreshDefs(w: World) {
  for (const p of w.players) p.defs = effectiveUnits(w.cfg, p.eff);
}

export function spawnUnit(w: World, kind: UnitKind, owner: number, x: number, z: number) {
  const p = w.players[owner], d = unitDef(w, owner, kind);
  const u = new Unit(kind, owner, p.team, x, z, d.hp, armorOf(kind), Math.atan2(w.size / 2 - z, w.size / 2 - x));
  u.y = w.terrain.heightAt(x, z) + (isAir(kind) ? 9 : 0); u.py = u.y;
  if (isHero(kind)) { u.rank = 1; u.maxHp = u.hp = u.maxHp * (1 + w.cfg.vet.hp); }
  else if (startsVeteran(p, u)) promote(w, u);
  w.units.push(u); return u;
}

export function heroOf(w: World, pid: number) {
  return w.units.find((u) => u.alive && u.owner === pid && isHero(u.kind)) ?? null;
}

export function unitCost(w: World, pid: number, kind: UnitKind) {
  const p = w.players[pid], c = unitDef(w, pid, kind).cost, m = moraleCostMult(w.cfg, p?.morale ?? 0, isInf(kind));
  return discountedCost(w.cfg, c, kind, !!p?.heroLost, m);
}

export function alliedTo(w: World, a: number, b: number) {
  return w.players[a].team === w.players[b].team;
}
