import { DEFENSES, UNIT_FACTION, DEFAULT_BALANCE as CFG, type BuildingType, type UnitKind } from '../sim/config';
import { FACTIONS } from '../sim/factions';

// A binding is a lower-case key, optionally with 'shift+' in front.
// Pan keys may share a key with an order: the order wins while units are selected.
const ACTIONS = {
  attackMove: ['Attack-move', 'a'], stop: ['Stop', 's'], hold: ['Hold position', 'j'], guard: ['Guard', 'g'], scatter: ['Scatter', 'v'], retreat: ['Retreat', 'f'],
  deploy: ['Deploy / lock on / warhead', 'd'], unload: ['Evacuate', 'u'], markA: ['Ping attack', 'z'], markD: ['Ping defend', 'x'],
  army: ['Select army', 'shift+a'], idle: ['Next idle builder', 'i'], idleArmy: ['Next idle combat unit', '.'],
  hq: ['Jump to HQ', 'h'], rotL: ['Rotate left', 'q'], rotR: ['Rotate right', 'e'],
  barrage: ['Barrage', 'r'], carpet: ['Carpet bomb', 't'], power: ['Faction power', 'shift+f'], storm: ['Sandstorm', 'shift+g'], flare: ['Flare', 'shift+l'],
  promote: ["General's Promotion", 'shift+p'], hero: ['Train hero', 'shift+h'], pause: ['Pause', 'p'],
} as const;
const PAN = { up: ['Pan up', 'w'], left: ['Pan left', 'a'], down: ['Pan down', 's'], right: ['Pan right', 'd'] } as const;
const TRAIN: Partial<Record<UnitKind, string>> = { squad: 'r', rpg: 't', sniper: 'n', medic: 'm', tank: 't', howitzer: 'y', jeep: 'j', aa: 'k', apc: 'c', ironside: 'v', hunter: 'n', vbied: 'b', heli: 'g', chinook: 'c', builder: 'b', worker: 'b', truck: 'v' };
const BUILD: Partial<Record<BuildingType, string>> = { barracks: 'b', factory: 'f', helipad: 'l', supplycenter: 'u', techlab: 't', turret: 'c', tunnel: 'n', radar: 'r', dropzone: 'o', market: 'm', flak: 'k', emplacement: 'y', uplink: 'r', recoverybay: 'm', farm: 'm', speaker: 'n', cache: 'r' };

const ON_UNITS = new Set<string>(['attackMove', 'stop', 'hold', 'guard', 'scatter', 'retreat', 'deploy', 'unload']);

export type Action = keyof typeof ACTIONS;
export type PanDir = keyof typeof PAN;
export type BindId = `do:${Action}` | `pan:${PanDir}` | `train:${UnitKind}` | `build:${BuildingType}`;
export const ACTION_IDS = Object.keys(ACTIONS) as Action[];
const ids = <T extends string>(kind: string, o: Partial<Record<T, unknown>>) => Object.keys(o).map((k) => `${kind}:${k}` as BindId);
export const BIND_GROUPS: [string, BindId[]][] = [['Orders & camera', [...ids('do', ACTIONS), ...ids('pan', PAN)]], ['Train units', ids('train', TRAIN)], ['Construct', ids('build', BUILD)]];

const split = (id: BindId) => id.split(':') as [string, string];
const DEFAULTS = Object.fromEntries([...ACTION_IDS.map((a) => [`do:${a}`, ACTIONS[a][1]]), ...Object.entries(PAN).map(([d, v]) => [`pan:${d}`, v[1]]), ...Object.entries(TRAIN).map(([k, v]) => [`train:${k}`, v]), ...Object.entries(BUILD).map(([k, v]) => [`build:${k}`, v])]) as Record<BindId, string>;
export const actionLabel = (id: BindId): string | undefined => { const [g, k] = split(id); return g === 'do' ? ACTIONS[k as Action][0] : g === 'pan' ? PAN[k as PanDir][0] : undefined; };

const STORE = 'bf.keys', subs = new Set<() => void>();
let own: Partial<Record<BindId, string>> | null = null;
const load = () => { if (!own) { try { own = Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(STORE) ?? '{}')).filter(([id, k]) => id in DEFAULTS && typeof k === 'string' && (k === '' || usable(k)))); } catch { own = {}; } } return own!; };
function store(next: Partial<Record<BindId, string>>) { own = next; try { localStorage.setItem(STORE, JSON.stringify(next)); } catch {} subs.forEach((f) => f()); }
export function onKeys(f: () => void) { subs.add(f); return () => subs.delete(f); }

export const bound = (id: BindId) => load()[id] ?? DEFAULTS[id] ?? '';
export const keyOf = (a: Action) => bound(`do:${a}`);
export const panKey = (d: PanDir) => bound(`pan:${d}`);
export const actionFor = (key: string) => ACTION_IDS.find((a) => keyOf(a) === key);

export const keyLabel = (k: string) => (k.startsWith('shift+') ? `⇧${k.slice(6).toUpperCase()}` : k.toUpperCase());
export const spelled = (k: string) => (k ? k.replace('shift+', 'Shift+').replace(/.$/u, (c) => c.toUpperCase()) : '–');

// digits, arrows, Space, Tab, Esc and F-keys keep their fixed jobs
const usable = (k: string) => /^(shift\+)?[\p{L}.,;'#[\]\\-]$/u.test(k);
export function comboOf(e: { key: string; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean }) {
  const k = (e.shiftKey ? 'shift+' : '') + e.key.toLowerCase();
  return !e.ctrlKey && !e.metaKey && !e.altKey && usable(k) ? k : null;
}
export const allowed = (id: BindId, key: string) => split(id)[0] === 'do' || !key.startsWith('shift+');

const canon = (t: string) => (DEFENSES.includes(t as BuildingType) ? 'turret' : t);
function clash(a: BindId, b: BindId) {
  const [g, x] = split(a), [h, y] = split(b);
  if (g !== h) return (g === 'pan' && h === 'do' && !ON_UNITS.has(y)) || (g === 'do' && h === 'pan' && !ON_UNITS.has(x));
  if (g === 'build') return FACTIONS.some((f) => { const pal = f.palette.map(canon); return pal.includes(x) && pal.includes(y); });
  if (g !== 'train') return true;
  const [ux, uy] = [x, y].map((k) => CFG.units[k as UnitKind].producedBy), [fx, fy] = [x, y].map((k) => UNIT_FACTION[k as UnitKind]);
  return ux.some((t) => uy.includes(t)) && (!fx || !fy || fx === fy);
}

// whoever held the key in the same context takes the old one in exchange; returns those bindings
export function rebind(id: BindId, key: string): BindId[] {
  const old = bound(id); if (old === key || !allowed(id, key) || !usable(key)) return [];
  const next = { ...load(), [id]: key }, hit = (Object.keys(DEFAULTS) as BindId[]).filter((o) => o !== id && bound(o) === key && clash(id, o));
  hit.forEach((o, i) => (next[o] = i || (Object.keys(DEFAULTS) as BindId[]).some((x) => x !== o && x !== id && clash(x, o) && bound(x) === old) ? '' : old));
  store(next); return hit;
}
export const resetKeys = () => store({});
export const customised = () => Object.keys(load()).length > 0;

export const trainKey = (k: UnitKind) => bound(`train:${k}`);
export const buildKey = (t: BuildingType) => bound(`build:${canon(t) as BuildingType}`);
