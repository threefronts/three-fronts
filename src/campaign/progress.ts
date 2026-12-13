import { DEFAULT_BALANCE } from '../sim/config';
import { getFaction } from '../sim/factions';
import { BUILD_NAMES, POWER_NAMES, UNIT_NAMES } from '../sim/names';
import type { CampCtx, DiffId } from './difficulty';
import type { MissionDef, MissionInfo } from './mission';
import { MISSIONS } from './missions';
import { isSide, sideEffects, type SideResult } from './side';
import { SIDE_MISSIONS, STORY } from './story';

const KEY = 'bf.campaign';
export interface Store { done: string[]; flags: string[]; difficulty: DiffId; sides: Record<string, SideResult> }
export const store = (): Store => { let o = {}; try { o = JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch {} return { done: [], flags: [], difficulty: 'normal', sides: {}, ...o }; };
const edit = (f: (s: Store) => void) => { const s = store(); f(s); localStorage.setItem(KEY, JSON.stringify(s)); };
export const progress = (): string[] => store().done;
export const complete = (id: string, earned: string[] = []) => edit((s) => { s.done = [...new Set([...s.done, id])]; s.flags = [...new Set([...s.flags, ...earned])]; });
export const setDifficulty = (d: DiffId) => edit((s) => (s.difficulty = d));
export const setPick = (faction: string) => edit((s) => { s.flags = [...s.flags.filter((f) => !f.startsWith('pick:')), `pick:${faction}`]; });
export const recordSide = (id: string, won: boolean) => edit((s) => {
  if (s.sides[id] === 'won') return; s.sides[id] = won ? 'won' : 'lost';
  const sm = SIDE_MISSIONS.find((x) => x.id === id); s.flags = [...new Set([...s.flags, ...((won ? sm?.onSuccess : sm?.onFail)?.flags ?? [])])];
});
export const finish = (i: MissionInfo) => (isSide(i.id) ? recordSide(i.id, i.result === 'won') : i.result === 'won' && complete(i.id, i.earned));
export function campCtx(id: string): CampCtx {
  const s = store(), { fx, lines } = isSide(id) ? { fx: {}, lines: [] } : sideEffects(id, s.sides);
  return { diff: s.difficulty, flags: [...new Set([...s.flags, ...(fx.flags ?? [])])], fx, lines };
}
const requiredMissions = (id: string) => STORY.campaigns.find((c) => c.missions.includes(id as never))?.requires;
const ACT_SIZE = 3, ACT_QUORUM = 2;
const threadPrev = (i: number) => { for (let j = i - 1; j >= 0; j--) if (MISSIONS[j].campaign === MISSIONS[i].campaign) return MISSIONS[j].id; return undefined; };
export const unlocked = (i: number, done = progress()) => {
  const id = MISSIONS[i].id, req = requiredMissions(id);
  if (done.includes(id)) return true;
  if (req) return req.every((x) => done.includes(x));
  if (i < ACT_SIZE) return i === 0 || done.includes(MISSIONS[i - 1].id);
  const actStart = ACT_SIZE * Math.floor(i / ACT_SIZE), prevDone = MISSIONS.slice(actStart - ACT_SIZE, actStart).filter((m) => done.includes(m.id)).length;
  const tp = threadPrev(i);
  return (!tp || done.includes(tp)) && prevDone >= ACT_QUORUM;
};
export type MStatus = 'done' | 'open' | 'locked';
export const status = (i: number, done = progress()): MStatus => (done.includes(MISSIONS[i].id) ? 'done' : unlocked(i, done) ? 'open' : 'locked');

export function unlockList(m: MissionDef): { kind: 'unit' | 'building' | 'upgrade' | 'power'; id: string; name: string }[] {
  const f = getFaction(m.faction), nm = (k: string) => (f.names as Record<string, string>)[k];
  const otherFactionHero = (k: string) => ['titan', 'dragon', 'phantom'].includes(k) && !nm(k);
  return [
    ...(m.unlock.units ?? []).filter((k) => !otherFactionHero(k)).map((id) => ({ kind: 'unit' as const, id, name: nm(id) ?? (UNIT_NAMES as Record<string, string>)[id] ?? id })),
    ...(m.unlock.buildings ?? []).filter((k) => !['turret', 'bunker', 'rocketpit'].includes(k) || k === f.defense).filter((k) => k !== 'tunnel' || f.id === 'militia').map((id) => ({ kind: 'building' as const, id, name: nm(id) ?? BUILD_NAMES[id] ?? id })),
    ...(m.unlock.upgrades ?? []).filter((k) => { const u = DEFAULT_BALANCE.upgrades[k]; return u && (!u.faction || u.faction === f.id); }).map((id) => ({ kind: 'upgrade' as const, id, name: DEFAULT_BALANCE.upgrades[id].name })),
    ...(m.unlock.powers ?? []).map((id) => ({ kind: 'power' as const, id, name: POWER_NAMES[id] ?? id })),
  ];
}
