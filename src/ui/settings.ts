import type { Quality } from '../render/stage';
import type { WeatherMode } from '../render/weather';
import type { Balance } from '../sim/config';

const KEY = 'bf.quality';
const subs = new Set<(q: Quality) => void>();

export const storedQuality = (): Quality | null => { const v = localStorage.getItem(KEY); return v === 'low' || v === 'medium' || v === 'high' || v === 'ultra' ? v : null; };
export function saveQuality(q: Quality) { localStorage.setItem(KEY, q); subs.forEach((f) => f(q)); }
export function onQuality(f: (q: Quality) => void) { subs.add(f); return () => subs.delete(f); }

export interface Gfx { aa: string; shadow: string; bloom: string; scale: string; tilt: string; adaptive: boolean }
const GFXK = 'bf.gfx', GFX_DEFAULT: Gfx = { aa: 'auto', shadow: 'auto', bloom: 'auto', scale: 'auto', tilt: 'auto', adaptive: true };
export const GFX_OPTS: Record<Exclude<keyof Gfx, 'adaptive'>, [string, string][]> = {
  aa: [['auto', 'Preset'], ['off', 'Off'], ['fxaa', 'FXAA (post, cheap)'], ['2', 'MSAA 2×'], ['4', 'MSAA 4×'], ['8', 'MSAA 8×']],
  shadow: [['auto', 'Preset'], ['0', 'Off'], ['1024', 'Low'], ['2048', 'Medium'], ['4096', 'High']],
  bloom: [['auto', 'Preset'], ['on', 'On'], ['off', 'Off']],
  scale: [['auto', 'Preset'], ['0.75', '75%'], ['1', '100%'], ['1.5', '150%'], ['2', '200%']],
  tilt: [['auto', 'Preset'], ['on', 'On'], ['off', 'Off']],
};
export function gfx(): Gfx {
  try { return { ...GFX_DEFAULT, ...JSON.parse(localStorage.getItem(GFXK) ?? '{}') }; } catch { return { ...GFX_DEFAULT }; }
}
export function saveGfx(g: Partial<Gfx>) { localStorage.setItem(GFXK, JSON.stringify({ ...gfx(), ...g })); subs.forEach((f) => f(storedQuality() ?? 'medium')); }

const OKEY = 'bf.objectives';
export const objectivesOn = () => localStorage.getItem(OKEY) !== '0';
export const saveObjectives = (v: boolean) => localStorage.setItem(OKEY, v ? '1' : '0');

export type DayMode ='cycle' | 'day' | 'night';
export interface GameSettings { speed: number; daynight: DayMode; money: number; weather: WeatherMode }
export const SPEEDS = [0.75, 1, 1.5, 2];
export const MONEY = [1000, 2500, 5000, 10000, 25000];
const DAYS: DayMode[] = ['cycle', 'day', 'night'], WEATHER: WeatherMode[] = ['off', 'rain', 'dust', 'dynamic'], GKEY = 'bf.game';

export function gameSettings(q?: URLSearchParams): GameSettings {
  let s: Partial<GameSettings> = {};
  try { s = JSON.parse(localStorage.getItem(GKEY) ?? '{}'); } catch { /* ignore corrupt */ }
  const speed = +(q?.get('speed') ?? s.speed ?? 1), day = (q?.get('daynight') ?? s.daynight) as DayMode;
  const weather = (q?.get('weather') ?? s.weather ?? 'dynamic') as WeatherMode;
  const money = +(q?.get('money') ?? s.money ?? 2500);
  return { speed: SPEEDS.includes(speed) ? speed : 1, daynight: DAYS.includes(day) ? day : 'cycle', money: MONEY.includes(money) ? money : 2500, weather: WEATHER.includes(weather) ? weather : 'dynamic' };
}
export function saveGameSettings(g: Partial<GameSettings>) { localStorage.setItem(GKEY, JSON.stringify({ ...gameSettings(), ...g })); }
// Fixed day/night: the cycle is stretched so the sun stays parked at noon or midnight.
export const dayNightCycle = (base: Balance['cycle'], mode: DayMode): Balance['cycle'] =>
  mode === 'cycle' ? { ...base, enabled: true } : { ...base, enabled: true, dayLength: 1e9, start: mode === 'day' ? 0.25 : 0.75 };
