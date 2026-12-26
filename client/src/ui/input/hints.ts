import type { ViewPoint, ViewUnit } from '../../client/client';
import { canBuildWith, isInf } from '../../sim/config';
import { keyOf, spelled } from '../bindings';
import type { Ctx } from '../ctx';
import { nameOf, unitDef } from '../ctx';
import { pickWreck, recoverableWreck } from './picking';
import { hasHabit, isEnemyBuilding, mineOf, myTeam, rallyTarget, rubbleAt, seats, workable } from './rules';

type Hint = { text: string; col: string };

const MODE_HINTS: Record<string, string> = {
  guard: 'Guard: click a point or friendly unit/building to defend (Esc cancel)',
  storm: 'Sandstorm: click the area to blind',
  paradrop: 'Paradrop: click a drop zone you can see (Esc cancel)',
  ambush: 'Rebel Ambush: click a point you can see (Esc cancel)',
  lock: 'Lock On: click an enemy vehicle · Shift queues (Esc cancel)',
  airlift: 'Chinook Airlift: click a landing zone you can see (Esc cancel)',
  flare: 'Illumination Flare: click target area to light up the night',
  attackMove: 'Attack-move: click target · Shift queues · Esc cancel',
  barrage: 'Artillery Barrage: click target area',
  repair: 'Emergency Repair: click your units or base',
  frenzy: 'Battle Cry: click your troops',
  reveal: 'Informants: click any area to reveal',
  carpet: 'Carpet Bomb: press at start, drag to set direction',
  markA: 'Attack ping: click location',
  markD: 'Defend ping: click location',
};

export function modeHint(c: Ctx, blocked: string, note: string) {
  if (c.mode === 'build') return blocked || (c.build.ghost && !c.build.ghost.ok ? c.build.ghost.reason : 'Place building: click · hold & drag to rotate to any angle · Shift keeps placing · Esc cancel');
  return (c.mode && MODE_HINTS[c.mode]) || note;
}

export function cursorHint(c: Ctx, x: number, y: number, force = false): Hint | null {
  const h = c.hover, units = mineOf(c);
  if (!h.ok || c.mode || c.spectate) return null;
  if (force && units.length) { const tx = h.unit?.x ?? h.bld?.cx ?? h.x, tz = h.unit?.z ?? h.bld?.cz ?? h.z; return { text: rangeNote(c, units, tx, tz, 'Force fire'), col: '#ff5940' }; }
  if (h.unit && h.unit.team !== myTeam(c)) return units.length ? { text: rangeNote(c, units, h.unit.x, h.unit.z, 'Attack'), col: '#ff6b5a' } : null;
  if (h.bld && isEnemyBuilding(c, h.bld)) return units.length ? { text: rangeNote(c, units, h.bld.cx, h.bld.cz, 'Attack building'), col: '#ff6b5a' } : null;
  if (!units.length) return rallyTarget(c) !== undefined ? { text: 'Set rally point', col: '#7dd3ff' } : h.pt ? pointLabel(c, h.pt) : null;
  const builders = units.some((u) => canBuildWith(u.kind)), F = c.cfg.fx;
  const wr = builders ? recoverableWreck(c, x, y) : null;
  if (wr) return { text: wr.rec > 0 ? `Recovering ${Math.round(wr.rec * 100)}%` : `Recover ${nameOf(c, wr.kind)} · $${Math.round(unitDef(c, wr.kind).cost * F.recovery.cost)}`, col: '#7dff9a' };
  const rb = builders && hasHabit(c, 'dominion') && !h.bld ? rubbleAt(c, h.x, h.z) : undefined;
  if (rb) return { text: `Raise rubble fort · $${Math.round(c.cfg.buildings.bunker.cost * F.fort.cost)}`, col: '#f2b33d' };
  if (hasHabit(c, 'militia') && units.some((u) => isInf(u.kind))) { const sw = pickWreck(c, x, y); if (sw && sw.scrap > 0) return { text: `Scavenge · ${Math.round(sw.scrap)} scrap`, col: '#ffb35a' }; }
  if (h.bld && workable(c, h.bld) && builders) return { text: h.bld.construct < 1 ? 'Help build' : 'Repair', col: '#f2b33d' };
  if (h.bld?.type === 'tunnel' && h.bld.owner === c.me) return { text: `Enter tunnels ${h.bld.garrison}/${h.bld.capacity}`, col: '#d9b46a' };
  if (h.bld && h.bld.capacity > 0 && units.some((u) => isInf(u.kind))) return { text: `Garrison ${h.bld.garrison}/${h.bld.capacity} · +range, cover`, col: '#5ad1ff' };
  if (h.unit && h.unit.owner === c.me && seats(c, h.unit) && units.some((u) => isInf(u.kind) && u !== h.unit)) { const n = c.client.units.filter((u) => u.garrison === h.unit!.id).length, cap = seats(c, h.unit); return { text: n < cap ? `Board ${n}/${cap}` : `Board · full — swaps out the weakest`, col: '#5ad1ff' }; }
  if (h.pt?.kind === 'supply' && units.some((u) => u.kind === 'worker' || u.kind === 'truck')) return { text: 'Haul supplies from this depot', col: '#f2d35a' };
  if (h.pt) return pointLabel(c, h.pt);
  return units.some((u) => seats(c, u) > 0 && c.client.units.some((p) => p.garrison === u.id)) ? { text: `Move · ${spelled(keyOf('unload'))}: unload on arrival`, col: '#7dff9a' } : { text: 'Move', col: '#7dff9a' };
}

function pointLabel(c: Ctx, p: ViewPoint): Hint {
  const mine = p.owner >= 0 && c.client.players[p.ownerPlayer]?.id === c.me;
  if (p.kind === 'supply') return { text: `Resource depot · $${Math.round(p.stock)} left`, col: '#ffd072' };
  return { text: mine ? `${p.kind} · yours (+$${c.cfg.points[p.kind as 'rig'].income}/s)` : `Capture ${p.kind} (+$${c.cfg.points[p.kind as 'rig'].income}/s)`, col: mine ? '#7dff9a' : '#ffd072' };
}

function rangeNote(c: Ctx, units: ViewUnit[], x: number, z: number, verb: string) {
  const armed = units.filter((u) => unitDef(c, u.kind, u.owner).dmg > 0); if (!armed.length) return verb;
  const inR = armed.filter((u) => Math.hypot(u.x - x, u.z - z) <= unitDef(c, u.kind, u.owner).range).length;
  return inR === armed.length ? `${verb} · in range` : inR ? `${verb} · ${inR}/${armed.length} in range` : `${verb} · move closer`;
}
