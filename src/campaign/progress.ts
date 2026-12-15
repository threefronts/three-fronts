import type { Camp, MissionDef } from './run';

const KEY = 'bf.campaign';
export interface Progress { done: string[]; flags: Camp }

export function loadProgress(store: Storage = localStorage): Progress {
  try { const o = JSON.parse(store.getItem(KEY) ?? 'null'); if (o && Array.isArray(o.done)) return { done: o.done, flags: o.flags ?? {} }; } catch {}
  return { done: [], flags: {} };
}
// A replay overwrites that mission's earlier outcome, so later missions read the latest result.
export function recordWin(id: string, flags: Camp, store: Storage = localStorage) {
  const p = loadProgress(store), keep = Object.fromEntries(Object.entries(p.flags).filter(([k]) => !k.startsWith(id + '.')));
  store.setItem(KEY, JSON.stringify({ done: [...new Set([...p.done, id])], flags: { ...keep, ...flags } }));
}
export const unlocked = (m: MissionDef, p = loadProgress()) => m.requires.every((r) => p.done.includes(r));
