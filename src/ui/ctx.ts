import { getFaction, unitDefFor } from '../sim/factions';
import type { SimClient, ViewBuilding, ViewPoint, ViewUnit } from '../client/client';
import type { Balance, BuildingType, UnitKind } from '../sim/config';
import type { PlaceResult } from '../sim/placement';
import type { Fx } from '../render/fx';
import type { Sfx } from '../render/audio';
import type { Stage } from '../render/stage';
import type { WorldView } from '../render/worldView';
import type { Controls } from './input';
import type { DayMode } from './settings';

export type Mode = null | 'attackMove' | 'barrage' | 'carpet' | 'markA' | 'markD' | 'build';
export interface DebugState { showAI: boolean; showRange: boolean; showPerf: boolean; clickSpawn: boolean; spawnKind: UnitKind; spawnN: number; spawnOwner: number; showHeight: boolean }
export interface Ctx {
  client: SimClient; stage: Stage; view: WorldView; fx: Fx; sfx: Sfx; controls?: Controls; me: number; spectate: boolean; cfg: Balance;
  sel: Set<number>; selB: number | null; mode: Mode; hint: string; menuOpen: boolean;
  hover: { x: number; z: number; ok: boolean; unit: ViewUnit | null; bld: ViewBuilding | null; pt: ViewPoint | null }; cursor: { text: string; col: string; x: number; y: number } | null;
  debug: DebugState; pings: { x: number; z: number; t: number; c: string }[];
  buildType: BuildingType | null; ghost: PlaceResult | null; buildRot: boolean;
  box: { x0: number; y0: number; x1: number; y1: number } | null; carpet: { x: number; z: number } | null;
  pushCfg(): void; quit(): void; setDayNight(m: DayMode): void; startBuild(t: BuildingType): void; menu(open?: boolean): void;
}
export const unitDef = (c: Ctx, kind: UnitKind, pid = c.me) => { const e = c.client.setup[pid]?.eff; return e ? unitDefFor(c.cfg, e, kind) : c.cfg.units[kind]; };
export const costMult = (c: Ctx, pid = c.me) => c.client.setup[pid]?.eff;
export const UNIT_NAMES: Record<UnitKind, string> = { squad: 'Rifle Squad', tank: 'Battle Tank', howitzer: 'Howitzer', heli: 'Attack Heli', builder: 'Builder', truck: 'Supply Truck', rpg: 'RPG Team', jeep: 'Scout Jeep', aa: 'Mobile AA', sniper: 'Sniper' };
export const KEYS: Record<UnitKind, string> = { squad: '1', tank: '2', howitzer: '3', heli: '4', builder: 'b', truck: 'v', rpg: 'g', jeep: 'j', aa: 'k', sniper: 'o' };
export const BUILD_KEYS: Record<string, BuildingType> = { '5': 'barracks', '6': 'factory', '7': 'helipad', '8': 'supplycenter', '9': 'techlab', '0': 'turret', n: 'tunnel', c: 'radar', m: 'dropzone', f: 'flak', l: 'emplacement' };
export const BUILD_NAMES: Record<string, string> = { barracks: 'Barracks', factory: 'War Factory', helipad: 'Helipad', supplycenter: 'Supply Center', techlab: 'Tech Lab', turret: 'Guardian Turret', bunker: 'Fortified Bunker', rocketpit: 'Rocket Nest', tunnel: 'Tunnel Network', radar: 'Radar Station', dropzone: 'Supply Drop Zone', flak: 'AA Battery', emplacement: 'Heavy Artillery', hq: 'Headquarters', house: 'House', hall: 'Town Hall', apartment: 'Apartments', tower: 'Office Tower', shop: 'Shop', warehouse: 'Warehouse' };
export const factionOf = (c: Ctx, pid = c.me) => { const s = c.client.setup[pid]; return s ? getFaction(s.faction) : null; };
export const nameOf = (c: Ctx, k: string, pid = c.me) => factionOf(c, pid)?.names[k as UnitKind] ?? (UNIT_NAMES as Record<string, string>)[k] ?? BUILD_NAMES[k] ?? k;
