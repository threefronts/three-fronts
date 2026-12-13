import { getFaction, mergeMods, paletteOf, unitDefFor, type Effective } from '../sim/factions';
import type { SimClient, ViewBuilding, ViewPoint, ViewUnit } from '../client/client';
import { DEFENSES, isHero, isInf, type Balance, type BuildingType, type UnitKind } from '../sim/config';
import { moraleCostMult } from '../sim/habits';
import type { PlaceResult } from '../sim/placement';
import type { Fx } from '../render/fx';
import type { Sfx } from '../render/audio';
import type { Stage } from '../render/stage';
import type { WorldView } from '../render/worldView';
import type { Controls } from './input';

export type Mode = null | 'attackMove' | 'guard' | 'barrage' | 'carpet' | 'repair' | 'frenzy' | 'reveal' | 'storm' | 'flare' | 'markA' | 'markD' | 'build';
export interface Alert { x: number; z: number; t: number; text: string }
export interface DebugState { showAI: boolean; showRange: boolean; showPerf: boolean; clickSpawn: boolean; spawnKind: UnitKind; spawnN: number; spawnOwner: number; showHeight: boolean }
export interface Ctx {
  client: SimClient; stage: Stage; view: WorldView; fx: Fx; sfx: Sfx; controls?: Controls; me: number; spectate: boolean; cfg: Balance;
  sel: Set<number>; selB: number | null; mode: Mode; hint: string; menuOpen: boolean;
  hover: { x: number; z: number; ok: boolean; unit: ViewUnit | null; bld: ViewBuilding | null; pt: ViewPoint | null }; cursor: { text: string; col: string; x: number; y: number } | null;
  debug: DebugState; pings: { x: number; z: number; t: number; c: string }[];
  buildType: BuildingType | null; ghost: PlaceResult | null; buildRot: boolean; buildYaw: number; buildDir: number | null; buildAnchor: { x: number; z: number } | null; rosterOpen: boolean;
  box: { x0: number; y0: number; x1: number; y1: number } | null; carpet: { x: number; z: number } | null;
  // Convoy being unpacked while in build mode (MEC); recent alerts for the Backspace jump.
  unpack: number | null; alerts: Alert[];
  pushCfg(): void; quit(): void; startBuild(t: BuildingType): void; menu(open?: boolean): void;
}
const effs = new Map<number, { k: string; base: Effective; e: Effective }>();
export const costMult = (c: Ctx, pid = c.me): Effective | undefined => {
  const base = c.client.setup[pid]?.eff; if (!base) return undefined;
  const ups = c.client.players[pid]?.ups ?? [], k = ups.join();
  let m = effs.get(pid); if (!m || m.k !== k || m.base !== base) effs.set(pid, (m = { k, base, e: mergeMods(base, ...ups.map((id) => c.cfg.upgrades[id]?.mods ?? {})) }));
  return m.e;
};
export const unitDef = (c: Ctx, kind: UnitKind, pid = c.me) => { const e = costMult(c, pid); return e ? unitDefFor(c.cfg, e, kind) : c.cfg.units[kind]; };
// Mirrors World.unitCost: hero rebuild discount and (China, skirmish) the Morale infantry discount.
export const unitPrice = (c: Ctx, kind: UnitKind) => {
  const me = c.client.players[c.me], cost = unitDef(c, kind).cost;
  if (isHero(kind) && me?.heroLost) return Math.round(cost * c.cfg.hero.rebuildCost);
  const m = c.client.mission ? 1 : moraleCostMult(c.cfg, me?.morale ?? 0, isInf(kind));
  return m !== 1 ? Math.round(cost * m / 5) * 5 : cost;
};
export const UNIT_NAMES: Record<UnitKind, string> = { squad: 'Rifle Squad', tank: 'Battle Tank', howitzer: 'Howitzer', heli: 'Attack Heli', builder: 'Builder', truck: 'Supply Truck', rpg: 'RPG Team', jeep: 'Scout Jeep', aa: 'Mobile AA', sniper: 'Sniper', titan: 'Titan', dragon: 'Dragon', phantom: 'Phantom', apc: 'Troop Carrier', medic: 'Field Medic', ironside: 'Heavy Assault Tank', hunter: 'ATGM Carrier', vbied: 'Car Bomb', convoy: 'Packed Convoy' };
export const KEYS: Record<UnitKind, string> = { squad: '1', tank: '2', howitzer: '3', heli: '4', builder: 'b', truck: 'v', rpg: 'g', jeep: 'j', aa: 'k', sniper: 'o', titan: '⇧h', dragon: '⇧h', phantom: '⇧h', apc: '⇧j', medic: '⇧m', ironside: '⇧i', hunter: '⇧x', vbied: '⇧b', convoy: '' };
export const BUILD_KEYS: Record<string, BuildingType> = { '5': 'barracks', '6': 'factory', '7': 'helipad', '8': 'supplycenter', '9': 'techlab', '0': 'turret', n: 'tunnel', c: 'radar', m: 'dropzone', y: 'market', f: 'flak', l: 'emplacement' };
export const BUILD_NAMES: Record<string, string> = { uplink: 'Uplink Tower', recoverybay: 'Recovery Bay', farm: 'Commune Farm', speaker: 'Loudspeaker Tower', cache: 'Hidden Cache', barracks: 'Barracks', factory: 'War Factory', helipad: 'Helipad', supplycenter: 'Supply Center', techlab: 'Tech Lab', turret: 'Guardian Turret', bunker: 'Fortified Bunker', rocketpit: 'Rocket Nest', tunnel: 'Tunnel Network', radar: 'Radar Station', dropzone: 'Supply Drop Zone', flak: 'AA Battery', emplacement: 'Heavy Artillery', market: 'Market', hq: 'Headquarters', house: 'House', hall: 'Town Hall', apartment: 'Apartments', tower: 'Office Tower', shop: 'Shop', warehouse: 'Warehouse' };
export const KEYBINDS: [string, string, string?][] = [
  ['LMB', 'select · drag to box · double-click same type'], ['Shift+LMB', 'add / remove from selection'], ['RMB', 'move · attack · garrison · board · capture'], ['Shift+RMB', 'attack-move there'], ['RMB', 'rally point (building selected)'],
  ['A', 'attack-move'], ['S', 'stop'], ['D', 'deploy / pack up howitzers'], ['Ctrl+A · Shift+A', 'all units · combat army'], ['Tab', 'theater roster (hold)'], ['H / Space', 'jump to HQ'], ['I', 'next idle builder'],
  ['W A S D / Arrows', 'pan camera (Shift: fast)'], ['Wheel · MMB', 'zoom · drag to pan'], ['Q / E', 'rotate camera'],
  ['1-4 · G J K O · B V', 'train units'], ['Shift+H', 'train hero (HQ)'], ['5-0', 'construct base buildings'], ['C M F L Y', 'radar · drop · AA · artillery · market'], ['C · Y', 'uplink tower · recovery bay', 'aegis'], ['Y · N', 'commune farm · loudspeaker tower', 'dominion'], ['C', 'hidden cache', 'militia'], ['N · U', 'tunnel · unload tunnels', 'militia'], ['Shift+J · Shift+M', 'troop carrier (factory) · medic (barracks)'], ['U', 'evacuate garrison / carrier (moving carrier: on arrival)'],
  ['R · T · Shift+F', 'barrage · carpet bomb · faction power'], ['Shift+G', 'sandstorm', 'militia'], ['RMB wreck', 'builders recover it (USA) · infantry scavenge scrap (MEC)'], ['RMB rubble', 'builders raise a rubble fort', 'dominion'], ['Z / X', 'ping attack / defend'], ['Ctrl+1-9', 'set control group'], ['Alt+1-9', 'recall group (twice: center)'],
  ['Backspace', 'jump to latest alert'], ['.', 'next idle combat unit'], ['Ctrl+LMB', 'select every unit of that type'],
  ['P', 'pause'], ['F5 / F9', 'quicksave / quickload'], ['Esc', 'cancel · pause menu'], ['F2', 'debug panel'],
];
export const keysHtml = (fac?: string, tag = 'div') => KEYBINDS.filter(([, , f]) => !f || !fac || f === fac).map(([k, t]) => `<${tag}>${k.split(' ').map((x) => (x === '·' || x === '/' ? x : `<kbd>${x}</kbd>`)).join(' ')} ${t}</${tag}>`).join('');
export const factionOf =(c: Ctx, pid = c.me) => { const s = c.client.setup[pid]; return s ? getFaction(s.faction) : null; };
export const nameOf = (c: Ctx, k: string, pid = c.me) => factionOf(c, pid)?.names[k as UnitKind] ?? (UNIT_NAMES as Record<string, string>)[k] ?? BUILD_NAMES[k] ?? k;

// Skirmish palettes swap some buildings; their keys follow the building they stand in for.
const FACTION_KEYS: Record<string, Record<string, BuildingType>> = { aegis: { c: 'uplink', y: 'recoverybay' }, dominion: { y: 'farm', n: 'speaker' }, militia: { c: 'cache' } };
export const classic = (c: Ctx) => !!c.client.mission;
export const paletteFor = (c: Ctx) => paletteOf(factionOf(c)?.id ?? 'aegis', classic(c));
export function buildFor(c: Ctx, key: string): BuildingType | null {
  const f = factionOf(c), t0 = (!classic(c) && FACTION_KEYS[f?.id ?? '']?.[key]) || BUILD_KEYS[key]; if (!t0) return null;
  const t = DEFENSES.includes(t0) && f ? f.defense : t0;
  return paletteFor(c).includes(t) ? t : null;
}
export function keyFor(c: Ctx, t: BuildingType) {
  if (DEFENSES.includes(t)) return '0';
  const fk = classic(c) ? undefined : FACTION_KEYS[factionOf(c)?.id ?? ''];
  return Object.keys(fk ?? {}).find((k) => fk![k] === t) ?? Object.keys(BUILD_KEYS).find((k) => BUILD_KEYS[k] === t && !fk?.[k]) ?? '';
}
