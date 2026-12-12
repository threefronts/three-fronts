import { effectiveUnits, mergeMods, type FactionMods } from '../sim/factions';
import type { Run } from './mission';
import { DIFFICULTY, type DifficultyMods, type Effects } from './story';

export type DiffId = DifficultyMods['id'];
// What the campaign hands a mission at start: difficulty, carry-over flags, merged side-mission effects and the consequence lines to play.
export interface CampCtx { diff: DiffId; flags: string[]; fx: Effects; lines: string[] }
export const NORMAL: CampCtx = { diff: 'normal', flags: [], fx: {}, lines: [] };
export const diffOf = (id?: string) => DIFFICULTY.find((d) => d.id === id) ?? DIFFICULTY[1];

export function applyDifficulty(r: Run) {
  const D = diffOf(r.camp.diff), p = r.p;
  p.money = Math.round(p.money * D.playerStartMoney + (r.fx.startMoney ?? 0));
  if (D.enemyHp === 1 && D.enemyDmg === 1 && D.enemyIncome === 1) return;
  for (const pid of r.foes) {
    const e = r.w.players[pid];
    e.eff = mergeMods(e.eff as FactionMods, { income: D.enemyIncome, buildingHp: D.enemyHp, units: { all: { hp: D.enemyHp, dmg: D.enemyDmg } } });
    e.defs = effectiveUnits(r.w.cfg, e.eff);
    for (const u of r.units(pid)) { u.maxHp *= D.enemyHp; u.hp *= D.enemyHp; }
  }
}
