import type { Gfx, Quality } from '../render/stage';
import type { DayMode } from '../sim/daycycle';

const KEY = 'bf.quality';
const subs = new Set<(q: Quality) => void>();

export const storedQuality = (): Quality | null => { const v = localStorage.getItem(KEY); return v === 'low' || v === 'medium' || v === 'high' || v === 'ultra' ? v : null; };
export function saveQuality(q: Quality) { localStorage.setItem(KEY, q); subs.forEach((f) => f(q)); }
export function onQuality(f: (q: Quality) => void) { subs.add(f); return () => subs.delete(f); }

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

export interface GameSettings { speed: number; daynight: DayMode; money: number }
export const SPEEDS = [0.75, 1, 1.5, 2];
export const MONEY = [1000, 2500, 5000, 10000, 25000];
const DAYS: DayMode[] = ['cycle', 'day', 'night'], GKEY = 'bf.game';

export function gameSettings(q?: URLSearchParams): GameSettings {
  let s: Partial<GameSettings> = {};
  try { s = JSON.parse(localStorage.getItem(GKEY) ?? '{}'); } catch {}
  const speed = +(q?.get('speed') ?? s.speed ?? 1), day = (q?.get('daynight') ?? s.daynight) as DayMode;
  const money = +(q?.get('money') ?? s.money ?? 2500);
  return { speed: SPEEDS.includes(speed) ? speed : 1, daynight: DAYS.includes(day) ? day : 'cycle', money: MONEY.includes(money) ? money : 2500 };
}
export function saveGameSettings(g: Partial<GameSettings>) { localStorage.setItem(GKEY, JSON.stringify({ ...gameSettings(), ...g })); }

// Keyboard Lock keeps Esc for the game's menus; the browser then exits fullscreen on a held Esc (Chromium only).
const lockEsc = () => (navigator as Navigator & { keyboard?: { lock(keys: string[]): Promise<void> } }).keyboard?.lock(['Escape']);
const FSK = 'bf.fs', enterFs = () => document.documentElement.requestFullscreen().then(lockEsc).catch(() => {});
// Match start/quit reload the page, which drops fullscreen; browsers only allow re-entering on a user gesture.
if (localStorage.getItem(FSK) === '1') ['pointerdown', 'keydown'].forEach((e) => addEventListener(e, () => { if (!document.fullscreenElement) void enterFs(); }, { once: true }));

export function toggleFullscreen() {
  const on = !document.fullscreenElement; localStorage.setItem(FSK, on ? '1' : '0');
  void (on ? enterFs() : document.exitFullscreen().catch(() => {}));
}

export function fullscreenButton(): HTMLButtonElement {
  const b = document.createElement('button'), draw = () => (b.textContent = `FULLSCREEN: ${document.fullscreenElement ? 'ON' : 'OFF'}`);
  b.type = 'button'; b.className = 'ghost';
  b.onclick = toggleFullscreen;
  document.onfullscreenchange = draw; draw();
  return b;
}
