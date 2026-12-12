import type { Quality } from '../render/stage';
import type { Balance } from '../sim/config';

const KEY = 'bf.quality';
const subs = new Set<(q: Quality) => void>();

export const storedQuality = (): Quality | null => { const v = localStorage.getItem(KEY); return v === 'low' || v === 'medium' || v === 'high' || v === 'ultra' ? v : null; };
export function saveQuality(q: Quality) { localStorage.setItem(KEY, q); subs.forEach((f) => f(q)); }
export function onQuality(f: (q: Quality) => void) { subs.add(f); return () => subs.delete(f); }

export type DayMode = 'cycle' | 'day' | 'night';
export interface GameSettings { speed: number; daynight: DayMode; money: number }
export const SPEEDS = [0.75, 1, 1.5, 2];
export const MONEY = [1000, 2500, 5000, 10000, 25000];
const DAYS: DayMode[] = ['cycle', 'day', 'night'], GKEY = 'bf.game';

export function gameSettings(q?: URLSearchParams): GameSettings {
  let s: Partial<GameSettings> = {};
  try { s = JSON.parse(localStorage.getItem(GKEY) ?? '{}'); } catch { /* ignore corrupt */ }
  const speed = +(q?.get('speed') ?? s.speed ?? 1), day = (q?.get('daynight') ?? s.daynight) as DayMode;
  const money = +(q?.get('money') ?? s.money ?? 2500);
  return { speed: SPEEDS.includes(speed) ? speed : 1, daynight: DAYS.includes(day) ? day : 'cycle', money: MONEY.includes(money) ? money : 2500 };
}
export function saveGameSettings(g: Partial<GameSettings>) { localStorage.setItem(GKEY, JSON.stringify({ ...gameSettings(), ...g })); }
// Fixed day/night: the cycle is stretched so the sun stays parked at noon or midnight.
export const dayNightCycle = (base: Balance['cycle'], mode: DayMode): Balance['cycle'] =>
  mode === 'cycle' ? { ...base, enabled: true } : { ...base, enabled: true, dayLength: 1e9, start: mode === 'day' ? 0.25 : 0.75 };
