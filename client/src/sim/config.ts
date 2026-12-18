export type UnitKind = 'squad' | 'tank' | 'howitzer' | 'heli' | 'builder' | 'truck' | 'rpg' | 'jeep' | 'aa' | 'sniper' | 'titan' | 'dragon' | 'phantom' | 'apc' | 'medic' | 'ironside' | 'hunter' | 'vbied' | 'convoy' | 'worker' | 'chinook' | 'bomber';
export const isInf = (k: UnitKind) => k === 'squad' || k === 'rpg' || k === 'sniper' || k === 'phantom' || k === 'medic' || k === 'worker';
export const hasTurret = (k: UnitKind) => k === 'tank' || k === 'howitzer' || k === 'apc' || k === 'ironside' || k === 'hunter' || k === 'titan' || k === 'dragon';
export const isAir = (k: UnitKind) => k === 'heli' || k === 'chinook' || k === 'bomber';
export const canBuildWith = (k: UnitKind) => k === 'builder' || k === 'worker';
export const UNIT_ALIAS: Partial<Record<UnitKind, UnitKind[]>> = { worker: ['builder', 'truck'] };
export const listed = (l: readonly string[], id: string) => l.includes(id) || !!UNIT_ALIAS[id as UnitKind]?.some((a) => l.includes(a));
export const isLabor = (k: UnitKind) => k === 'builder' || k === 'truck' || k === 'worker';
export const HERO: Record<string, UnitKind> = { aegis: 'titan', dominion: 'dragon', militia: 'phantom' };
export const isHero = (k: UnitKind) => k === 'titan' || k === 'dragon' || k === 'phantom';
export const UNIT_FACTION: Partial<Record<UnitKind, string>> = { titan: 'aegis', dragon: 'dominion', phantom: 'militia', medic: 'aegis', ironside: 'aegis', hunter: 'dominion', vbied: 'militia', worker: 'militia', chinook: 'aegis' };
export type BuildingType = 'hq' | 'barracks' | 'factory' | 'helipad' | 'supplycenter' | 'techlab' | 'house' | 'hall' | 'apartment' | 'tower' | 'shop' | 'warehouse' | 'turret' | 'bunker' | 'rocketpit' | 'tunnel' | 'radar' | 'dropzone' | 'flak' | 'emplacement' | 'market' | 'uplink' | 'recoverybay' | 'farm' | 'speaker' | 'cache';
export const DEFENSES: BuildingType[] = ['turret', 'bunker', 'rocketpit'];
export const BUILD_GROUPS: { id: 'prod' | 'econ' | 'def'; title: string; types: BuildingType[] }[] = [
  { id: 'prod', title: 'Production', types: ['barracks', 'factory', 'helipad'] },
  { id: 'econ', title: 'Economy & Intel', types: ['supplycenter', 'dropzone', 'market', 'farm', 'techlab', 'radar', 'uplink', 'recoverybay', 'speaker', 'cache'] },
  { id: 'def', title: 'Defenses', types: [...DEFENSES, 'flak', 'emplacement', 'tunnel'] },
];
export const BUILDABLE: BuildingType[] = BUILD_GROUPS.flatMap((g) => g.types);
export const CLASSIC: BuildingType[] = ['barracks', 'factory', 'helipad', 'supplycenter', 'techlab', 'radar', 'dropzone', 'market', 'flak', 'emplacement', ...DEFENSES, 'tunnel'];
export const FACTION_ONLY: Partial<Record<BuildingType, string>> = { tunnel: 'militia' };
export const PACKABLE: BuildingType[] = ['barracks', 'factory', 'helipad', 'supplycenter', 'techlab', 'market'];
export const BUILD_REQUIRES: Partial<Record<BuildingType, BuildingType[]>> = {
  tunnel: ['barracks'], factory: ['supplycenter'], helipad: ['factory'], techlab: ['factory'], radar: ['supplycenter'], dropzone: ['radar', 'techlab'], flak: ['barracks'], emplacement: ['techlab'],
  turret: ['barracks'], bunker: ['barracks'], rocketpit: ['barracks'], market: ['supplycenter', 'techlab'],
  uplink: ['supplycenter'], recoverybay: ['factory'], farm: ['supplycenter', 'techlab'], speaker: ['barracks'], cache: ['barracks'],
};
export const UNIT_REQUIRES: Partial<Record<UnitKind, BuildingType>> = { howitzer: 'techlab', sniper: 'techlab', titan: 'techlab', dragon: 'techlab', phantom: 'techlab', apc: 'barracks', ironside: 'techlab', hunter: 'techlab', vbied: 'techlab' };
export type PowerKind = 'barrage' | 'carpet' | 'repair' | 'frenzy' | 'reveal' | 'storm' | 'flare' | 'scan' | 'smoke' | 'drone' | 'paradrop' | 'precision' | 'fuelair' | 'strafe' | 'conscript' | 'ambush' | 'promote' | 'scud' | 'airlift';
export const POWERS: PowerKind[] = ['barrage', 'carpet', 'repair', 'frenzy', 'reveal', 'storm', 'flare', 'scan', 'smoke', 'drone', 'paradrop', 'precision', 'fuelair', 'strafe', 'conscript', 'ambush', 'promote', 'scud', 'airlift'];
export const SORTIES: PowerKind[] = ['carpet', 'strafe'];
export const POWER_REQUIRES: Record<PowerKind, BuildingType> = { barrage: 'techlab', carpet: 'helipad', repair: 'factory', frenzy: 'barracks', reveal: 'radar', storm: 'techlab', flare: 'hq', scan: 'hq', smoke: 'barracks', drone: 'hq', paradrop: 'helipad', precision: 'techlab', fuelair: 'helipad', strafe: 'helipad', conscript: 'barracks', ambush: 'hq', promote: 'hq', scud: 'techlab', airlift: 'helipad' };
export type PerkId = 'vetTanks' | 'vetRifles' | 'hardened' | 'bounty';
export type NodeId = PowerKind | PerkId;
export interface NodeInfo { name: string; desc: string; icon: string; passive?: boolean }
export const NODES: Record<NodeId, NodeInfo> = {
  flare: { name: 'Illum. Flare', desc: 'Lights up a zone, revealing fog and restoring daylight vision at night', icon: 'reveal' },
  scan: { name: 'Recon Scan', desc: 'Radar sweep reveals an area and uncovers stealth and smoke', icon: 'radar' },
  vetTanks: { name: 'Advanced Training', desc: 'Main Battle Tanks roll out at Veteran rank', icon: 'tank', passive: true },
  repair: { name: 'Emergency Repair', desc: 'Restores HP to your units and structures in the area', icon: 'repair' },
  drone: { name: 'Spy Drone', desc: 'Parks a drone over a point, giving long vision', icon: 'uplink' },
  paradrop: { name: 'Paradrop', desc: '2 Ranger squads and a Javelin team drop onto a visible point. Every 5 minutes of match time adds one unit and one veterancy rank', icon: 'squad' },
  precision: { name: 'Precision Strike', desc: 'Guided missiles hit one spot. Strong against vehicles and structures.', icon: 'barrage' },
  fuelair: { name: 'Fuel-Air Bomb', desc: 'One enormous blast that cracks bases', icon: 'carpet' },
  strafe: { name: 'Strafing Run', desc: 'An attack helicopter flies in from your HQ\'s map edge and strafes a line · drag to set direction · can be shot down · needs your HQ', icon: 'heli' },
  smoke: { name: 'Smoke Barrage', desc: 'Smoke hides everything inside from the enemy and blinds anything inside it', icon: 'storm' },
  vetRifles: { name: 'Red Guard Training', desc: 'Rifle squads graduate at Veteran rank', icon: 'squad', passive: true },
  frenzy: { name: 'Battle Cry', desc: 'Your units in the area fire faster for a while', icon: 'frenzy' },
  barrage: { name: 'Artillery Barrage', desc: 'Shells cover an area. Deadly to infantry.', icon: 'barrage' },
  conscript: { name: 'Conscription', desc: '3 free rifle squads muster at your barracks and Morale rises. Every 5 minutes of match time adds one unit and one veterancy rank', icon: 'barracks' },
  carpet: { name: 'Carpet Bombing', desc: 'A bomber flies in from your HQ\'s map edge and bombs a line · drag to set direction · can be shot down · needs your HQ', icon: 'carpet' },
  reveal: { name: 'Informants', desc: 'Reveals any area for a while', icon: 'reveal' },
  hardened: { name: 'Battle-Hardened', desc: 'All units gain veterancy 50% faster', icon: 'medic', passive: true },
  ambush: { name: 'Rebel Ambush', desc: '4 fighter squads spring up at a visible point. Every 5 minutes of match time adds one unit and one veterancy rank', icon: 'cache' },
  bounty: { name: 'Scavenger Bounty', desc: 'Every enemy unit killed pays 10% of its value', icon: 'market', passive: true },
  promote: { name: 'Field Promotion', desc: 'Units in the area gain a rank (up to Elite)', icon: 'frenzy' },
  storm: { name: 'Sandstorm', desc: 'Dust storm: enemies inside see less and shoot shorter', icon: 'storm' },
  scud: { name: 'Scud Volley', desc: '4 heavy, inaccurate rockets', icon: 'howitzer' },
  airlift: { name: 'Chinook Airlift', desc: 'A Chinook flies in 2 Ranger squads and 2 Javelin teams, sets them down at a point you can see and flies home. Every 5 minutes of match time adds one unit and one veterancy rank', icon: 'chinook' },
};
export const TREE: Record<string, [NodeId, 1 | 2 | 3][]> = {
  aegis: [['vetTanks', 1], ['repair', 1], ['scan', 1], ['flare', 1], ['precision', 2], ['drone', 2], ['paradrop', 2], ['fuelair', 3], ['strafe', 3]],
  dominion: [['vetRifles', 1], ['frenzy', 1], ['smoke', 1], ['flare', 1], ['barrage', 2], ['conscript', 2], ['carpet', 3]],
  militia: [['reveal', 1], ['hardened', 1], ['bounty', 1], ['flare', 1], ['ambush', 2], ['promote', 2], ['storm', 3], ['scud', 3]],
};
export type AbilityId = 'horde' | 'deploy' | 'aura' | 'warcry' | 'stealth' | 'medic' | 'lock';
export const ABILITIES: Partial<Record<UnitKind, AbilityId[]>> = { squad: ['horde'], rpg: ['horde', 'lock'], sniper: ['horde'], howitzer: ['deploy'], titan: ['aura'], dragon: ['warcry'], phantom: ['stealth'], medic: ['medic'], chinook: ['deploy'] };
const INF: UnitKind[] = ['squad', 'rpg', 'sniper'], VEH: UnitKind[] = ['tank', 'howitzer', 'jeep', 'aa', 'apc', 'ironside', 'hunter', 'vbied'];
const each = (ks: UnitKind[], m: UnitMods) => Object.fromEntries(ks.map((k) => [k, m])) as FactionMods['units'];
export interface UpgradeDef { name: string; desc: string; cost: number; time: number; building: BuildingType; icon: string; requires?: string; faction?: string; mods: FactionMods; hosts?: Partial<Record<string, BuildingType>> }
export const upgradeHost = (u: UpgradeDef, faction: string, classic = false): BuildingType => (classic ? u.building : u.hosts?.[faction] ?? u.building);
export function upgradeLock(cfg: Balance, id: string, faction: string, ups: { has(id: string): boolean }, has: (t: BuildingType) => boolean, name: (t: string) => string = (t) => t, classic = false): string {
  const u = cfg.upgrades[id]; if (!u || (u.faction && u.faction !== faction)) return 'Unavailable';
  if (ups.has(id)) return 'Researched';
  const host = upgradeHost(u, faction, classic);
  if (!has(host)) return `Requires ${name(host)}`;
  return u.requires && !ups.has(u.requires) ? `Requires ${cfg.upgrades[u.requires]?.name ?? u.requires}` : '';
}
import type { FactionMods, UnitMods } from './factions';
export const sellValue =(cfg: Balance, t: BuildingType) => Math.round((cfg.buildings[t].cost || cfg.economy.hqValue) * cfg.economy.sellRefund);
export type Armor = 'inf' | 'veh' | 'air';
export type Weapon = 'rifle' | 'cannon' | 'rocket' | 'shell' | 'bomb' | 'flak';
export type PointKind = 'rig' | 'supply' | 'plant';
export type Difficulty = 'easy' | 'medium' | 'hard';

export interface UnitDef {
  cost: number; buildTime: number; hp: number; speed: number; turn: number;
  range: number; minRange: number; dmg: number; cooldown: number; weapon: Weapon;
  splash: number; projSpeed: number; accuracy: number; vision: number; armor: Armor;
  producedBy: BuildingType[]; slopeMax: number; eye: number; size: number; suicide?: boolean;
}
export interface Gun { weapon: Weapon; dmg: number; range: number; minRange?: number; cooldown: number; splash: number; projSpeed: number; accuracy: number }
export interface BuildingDef { w: number; d: number; floors: number; blockHp: number; capacity: number; cost: number; buildTime: number; vision?: number; income?: number; gun?: Gun }
export interface AiDef {
  think: number; attackRatio: number; minStrike: number; garrison: boolean; powers: boolean;
  coordinates: boolean; markers: boolean; counterBuild: boolean; retreat: boolean; heightPlay: boolean;
  captureSquads: number; sloppy: number; push: number; income: number; build: number; firstWave: number;
}

export const DEFAULT_BALANCE = {
  tickRate: 30,
  cycle: { enabled: true, dayLength: 420, start: 0.1, nightVision: 0.5 },
  mutators: { nightRaid: false, scrapyard: false, koth: false },
  supply: { stock: 15000, baseStock: 15000, capacity: 75, loadTime: 2.5, startTrucks: 0, dropRange: 6, workerLoad: 0.45 },
  economy: { startMoney: 2500, hqIncome: 2, sellRefund: 0.5, hqValue: 800, repairRate: 0.04, repairRadius: 16, queueMax: 10, tunnelHeal: 0.05, pointVision: 34 },
  build: { startSquads: 2, startBuilders: 1, gap: 2, workRange: 5, crewBonus: 0.6, repairRate: 30, repairCost: 0.1 },
  vet: { ranks: [1.5, 3, 6], dmg: 0.12, hp: 0.1, rof: 0.06, heal: 0.25 },
  terrain: { waterLevel: 2.4, heightRangeBonus: 0.3, craterScale: 0.4 },
  garrison: { rangeBonus: 1.35, blockCasualty: 6, collapseDamage: 0.8 },
  combat: { moveAccuracy: 0.45, moveScatter: 5, atVsInf: 0.4, crush: 2, stabilized: 'aegis', friendlyFire: false, collapseFraction: 0.25, buildingDamageScale: 1, powerVsHq: 0.1 },
  dmgMult: {
    rifle: { inf: 1, veh: 0.4, air: 0.6, bld: 0.04 },
    cannon: { inf: 1, veh: 1, air: 0.12, bld: 1 },
    rocket: { inf: 0.6, veh: 1.25, air: 0.5, bld: 0.9 },
    shell: { inf: 1.1, veh: 0.8, air: 0, bld: 1.6 },
    bomb: { inf: 1.2, veh: 1, air: 0, bld: 2 },
    flak: { inf: 0.25, veh: 0.3, air: 2, bld: 0.15 },
  } as Record<Weapon, Record<Armor | 'bld', number>>,
  units: {
    squad: { cost: 100, buildTime: 6, hp: 100, speed: 5.5, turn: 8, range: 28, minRange: 0, dmg: 10, cooldown: 0.7, weapon: 'rifle', splash: 0, projSpeed: 0, accuracy: 0.8, vision: 40, armor: 'inf', producedBy: ['barracks'], slopeMax: 0.9, eye: 1.5, size: 1.2 },
    rpg: { cost: 175, buildTime: 8, hp: 110, speed: 5, turn: 7, range: 28, minRange: 0, dmg: 60, cooldown: 3.2, weapon: 'rocket', splash: 1.5, projSpeed: 40, accuracy: 0.8, vision: 38, armor: 'inf', producedBy: ['barracks'], slopeMax: 0.9, eye: 1.5, size: 1.2 },
    tank: { cost: 450, buildTime: 14, hp: 450, speed: 4.2, turn: 2.2, range: 36, minRange: 0, dmg: 60, cooldown: 2.6, weapon: 'cannon', splash: 2, projSpeed: 55, accuracy: 0.9, vision: 45, armor: 'veh', producedBy: ['factory'], slopeMax: 0.6, eye: 2, size: 2.2 },
    howitzer: { cost: 400, buildTime: 16, hp: 160, speed: 3.2, turn: 1.6, range: 80, minRange: 28, dmg: 110, cooldown: 6, weapon: 'shell', splash: 7, projSpeed: 32, accuracy: 0.9, vision: 60, armor: 'veh', producedBy: ['factory'], slopeMax: 0.5, eye: 2, size: 2.4 },
    builder: { cost: 150, buildTime: 9, hp: 120, speed: 4.6, turn: 3, range: 0, minRange: 0, dmg: 0, cooldown: 1, weapon: 'rifle', splash: 0, projSpeed: 0, accuracy: 0, vision: 35, armor: 'veh', producedBy: ['hq'], slopeMax: 0.6, eye: 1.5, size: 1.8 },
    truck: { cost: 200, buildTime: 10, hp: 140, speed: 5.6, turn: 3, range: 0, minRange: 0, dmg: 0, cooldown: 1, weapon: 'rifle', splash: 0, projSpeed: 0, accuracy: 0, vision: 30, armor: 'veh', producedBy: ['supplycenter'], slopeMax: 0.6, eye: 1.5, size: 2 },
    jeep: { cost: 260, buildTime: 9, hp: 170, speed: 8.5, turn: 5, range: 30, minRange: 0, dmg: 14, cooldown: 0.45, weapon: 'rifle', splash: 0, projSpeed: 0, accuracy: 0.75, vision: 50, armor: 'veh', producedBy: ['factory'], slopeMax: 0.7, eye: 1.5, size: 1.9 },
    aa: { cost: 420, buildTime: 13, hp: 300, speed: 3.8, turn: 2, range: 46, minRange: 0, dmg: 45, cooldown: 1.6, weapon: 'flak', splash: 2, projSpeed: 90, accuracy: 0.9, vision: 50, armor: 'veh', producedBy: ['factory'], slopeMax: 0.6, eye: 2, size: 2.2 },
    sniper: { cost: 240, buildTime: 10, hp: 70, speed: 4.6, turn: 7, range: 58, minRange: 0, dmg: 45, cooldown: 2.4, weapon: 'rifle', splash: 0, projSpeed: 0, accuracy: 0.9, vision: 62, armor: 'inf', producedBy: ['barracks'], slopeMax: 0.9, eye: 1.5, size: 1.2 },
    heli: { cost: 700, buildTime: 20, hp: 200, speed: 13, turn: 2.5, range: 30, minRange: 0, dmg: 24, cooldown: 1.25, weapon: 'rocket', splash: 2.5, projSpeed: 45, accuracy: 0.9, vision: 55, armor: 'air', producedBy: ['helipad'], slopeMax: 9, eye: 0, size: 2.4 },
    titan: { cost: 2200, buildTime: 45, hp: 1700, speed: 3.6, turn: 1.8, range: 42, minRange: 0, dmg: 120, cooldown: 2.2, weapon: 'cannon', splash: 3.5, projSpeed: 60, accuracy: 0.95, vision: 55, armor: 'veh', producedBy: ['hq'], slopeMax: 0.6, eye: 2.4, size: 3 },
    dragon: { cost: 2400, buildTime: 50, hp: 2100, speed: 3, turn: 1.6, range: 38, minRange: 0, dmg: 70, cooldown: 0.9, weapon: 'cannon', splash: 4, projSpeed: 55, accuracy: 0.85, vision: 50, armor: 'veh', producedBy: ['hq'], slopeMax: 0.55, eye: 2.4, size: 3.2 },
    phantom: { cost: 1600, buildTime: 40, hp: 500, speed: 6, turn: 7, range: 46, minRange: 0, dmg: 55, cooldown: 1.1, weapon: 'rifle', splash: 0, projSpeed: 0, accuracy: 0.95, vision: 66, armor: 'inf', producedBy: ['hq'], slopeMax: 0.9, eye: 1.5, size: 1.4 },
    apc: { cost: 350, buildTime: 11, hp: 360, speed: 7.2, turn: 3.2, range: 28, minRange: 0, dmg: 7, cooldown: 0.5, weapon: 'rifle', splash: 0, projSpeed: 0, accuracy: 0.7, vision: 42, armor: 'veh', producedBy: ['factory'], slopeMax: 0.65, eye: 2.2, size: 2.2 },
    ironside: { cost: 1100, buildTime: 26, hp: 1100, speed: 3.3, turn: 1.8, range: 40, minRange: 0, dmg: 110, cooldown: 3.2, weapon: 'cannon', splash: 4.5, projSpeed: 55, accuracy: 0.9, vision: 46, armor: 'veh', producedBy: ['factory'], slopeMax: 0.6, eye: 2.2, size: 2.7 },
    hunter: { cost: 650, buildTime: 20, hp: 240, speed: 4.6, turn: 2.4, range: 66, minRange: 8, dmg: 170, cooldown: 4.5, weapon: 'rocket', splash: 1.5, projSpeed: 70, accuracy: 0.9, vision: 60, armor: 'veh', producedBy: ['factory'], slopeMax: 0.55, eye: 2, size: 2.2 },
    vbied: { cost: 500, buildTime: 14, hp: 160, speed: 5.8, turn: 3, range: 4, minRange: 0, dmg: 600, cooldown: 0.5, weapon: 'rocket', splash: 6, projSpeed: 40, accuracy: 0.95, vision: 40, armor: 'veh', producedBy: ['factory'], slopeMax: 0.65, eye: 1.8, size: 2, suicide: true },
    convoy: { cost: 0, buildTime: 0, hp: 420, speed: 3.4, turn: 2, range: 0, minRange: 0, dmg: 0, cooldown: 1, weapon: 'rifle', splash: 0, projSpeed: 0, accuracy: 0, vision: 34, armor: 'veh', producedBy: [], slopeMax: 0.6, eye: 2, size: 2.6 },
    worker: { cost: 100, buildTime: 6, hp: 80, speed: 5.4, turn: 8, range: 0, minRange: 0, dmg: 0, cooldown: 1, weapon: 'rifle', splash: 0, projSpeed: 0, accuracy: 0, vision: 32, armor: 'inf', producedBy: ['hq', 'supplycenter'], slopeMax: 0.9, eye: 1.5, size: 1.2 },
    chinook: { cost: 650, buildTime: 18, hp: 460, speed: 11, turn: 1.8, range: 0, minRange: 0, dmg: 0, cooldown: 1, weapon: 'rifle', splash: 0, projSpeed: 0, accuracy: 0, vision: 50, armor: 'air', producedBy: ['helipad'], slopeMax: 9, eye: 0, size: 3.4 },
    bomber: { cost: 0, buildTime: 0, hp: 600, speed: 20, turn: 2.2, range: 0, minRange: 0, dmg: 0, cooldown: 1, weapon: 'rifle', splash: 0, projSpeed: 0, accuracy: 0, vision: 40, armor: 'air', producedBy: [], slopeMax: 9, eye: 0, size: 4 },
    medic: { cost: 150, buildTime: 7, hp: 70, speed: 5.5, turn: 8, range: 0, minRange: 0, dmg: 0, cooldown: 1, weapon: 'rifle', splash: 0, projSpeed: 0, accuracy: 0, vision: 36, armor: 'inf', producedBy: ['barracks'], slopeMax: 0.9, eye: 1.5, size: 1.2 },
  } as Record<UnitKind, UnitDef>,
  buildings: {
    hq: { w: 5, d: 5, floors: 3, blockHp: 260, capacity: 0, cost: 0, buildTime: 0, vision: 62 },
    barracks: { w: 5, d: 4, floors: 2, blockHp: 170, capacity: 0, cost: 250, buildTime: 18 },
    factory: { w: 5, d: 4, floors: 2, blockHp: 170, capacity: 0, cost: 450, buildTime: 28 },
    supplycenter: { w: 5, d: 4, floors: 2, blockHp: 170, capacity: 0, cost: 300, buildTime: 20 },
    techlab: { w: 4, d: 4, floors: 2, blockHp: 170, capacity: 0, cost: 600, buildTime: 30 },
    helipad: { w: 4, d: 4, floors: 1, blockHp: 180, capacity: 0, cost: 500, buildTime: 24 },
    house: { w: 3, d: 2, floors: 2, blockHp: 240, capacity: 1, cost: 0, buildTime: 0 },
    hall: { w: 4, d: 3, floors: 3, blockHp: 200, capacity: 2, cost: 0, buildTime: 0 },
    apartment: { w: 4, d: 3, floors: 4, blockHp: 190, capacity: 2, cost: 0, buildTime: 0 },
    tower: { w: 3, d: 3, floors: 6, blockHp: 170, capacity: 3, cost: 0, buildTime: 0 },
    shop: { w: 4, d: 2, floors: 1, blockHp: 150, capacity: 1, cost: 0, buildTime: 0 },
    warehouse: { w: 4, d: 3, floors: 2, blockHp: 170, capacity: 2, cost: 0, buildTime: 0 },
    tunnel: { w: 3, d: 3, floors: 1, blockHp: 350, capacity: 10, cost: 400, buildTime: 20 },
    turret: { w: 2, d: 2, floors: 2, blockHp: 600, capacity: 0, cost: 330, buildTime: 20, gun: { weapon: 'cannon', dmg: 70, range: 40, cooldown: 1.8, splash: 2.5, projSpeed: 60, accuracy: 0.9 } },
    bunker: { w: 3, d: 3, floors: 1, blockHp: 500, capacity: 2, cost: 400, buildTime: 18, gun: { weapon: 'rifle', dmg: 12, range: 32, cooldown: 0.3, splash: 0, projSpeed: 0, accuracy: 0.6 } },
    rocketpit: { w: 3, d: 2, floors: 1, blockHp: 420, capacity: 0, cost: 320, buildTime: 16, gun: { weapon: 'rocket', dmg: 55, range: 36, cooldown: 1.4, splash: 2.5, projSpeed: 45, accuracy: 0.85 } },
    radar: { w: 3, d: 3, floors: 2, blockHp: 190, capacity: 0, cost: 350, buildTime: 16, vision: 110 },
    dropzone: { w: 3, d: 3, floors: 1, blockHp: 260, capacity: 0, cost: 650, buildTime: 22, income: 6 },
    flak: { w: 2, d: 2, floors: 2, blockHp: 420, capacity: 0, cost: 380, buildTime: 18, gun: { weapon: 'flak', dmg: 75, range: 52, cooldown: 1.1, splash: 2, projSpeed: 90, accuracy: 0.9 } },
    emplacement: { w: 3, d: 3, floors: 2, blockHp: 380, capacity: 0, cost: 650, buildTime: 26, gun: { weapon: 'shell', dmg: 120, range: 90, minRange: 26, cooldown: 6, splash: 6, projSpeed: 40, accuracy: 0.85 } },
    market: { w: 3, d: 3, floors: 2, blockHp: 110, capacity: 0, cost: 500, buildTime: 20, income: 4 },
    uplink: { w: 3, d: 3, floors: 3, blockHp: 180, capacity: 0, cost: 450, buildTime: 18, vision: 120 },
    recoverybay: { w: 4, d: 3, floors: 1, blockHp: 220, capacity: 0, cost: 450, buildTime: 20 },
    farm: { w: 4, d: 4, floors: 1, blockHp: 150, capacity: 0, cost: 350, buildTime: 18 },
    speaker: { w: 2, d: 2, floors: 3, blockHp: 200, capacity: 0, cost: 300, buildTime: 14, vision: 50 },
    cache: { w: 2, d: 2, floors: 1, blockHp: 220, capacity: 0, cost: 200, buildTime: 10, vision: 30 },
  } as Record<BuildingType, BuildingDef>,
  upgrades: {
    hardened: { name: 'Hardened Rounds', desc: 'Infantry +15% damage.', cost: 400, time: 25, building: 'barracks', icon: 'squad', mods: { units: each(INF, { dmg: 1.15 }) } },
    massprod: { name: 'Mass Production', desc: 'Infantry 10% cheaper and faster to train.', cost: 700, time: 35, building: 'hq', icon: 'barracks', mods: { units: each(INF, { cost: 0.9, time: 0.9 }) } },
    fieldrepair: { name: 'Field Repair', desc: 'Units repair twice as fast near the HQ and helipads.', cost: 500, time: 25, building: 'hq', icon: 'builder', mods: { repairRate: 2 } },
    plating: { name: 'Reactive Plating', desc: 'Combat vehicles +20% HP.', cost: 900, time: 40, building: 'techlab', icon: 'tank', mods: { units: each(VEH, { hp: 1.2 }) } },
    overdrive: { name: 'Overdrive Engines', desc: 'Vehicles +10% speed.', cost: 700, time: 30, building: 'factory', icon: 'jeep', mods: { units: each([...VEH, 'truck', 'builder'], { speed: 1.1 }) } },
    supplylines: { name: 'Supply Lines', desc: 'Trucks and workers haul 20% more per trip.', cost: 400, time: 20, building: 'supplycenter', icon: 'truck', mods: { truckLoad: 1.2 } },
    convoys: { name: 'Armored Convoys', desc: 'Trucks and workers +40% HP and +15% speed.', cost: 700, time: 30, building: 'supplycenter', icon: 'truck', requires: 'supplylines', mods: { units: { truck: { hp: 1.4, speed: 1.15 }, worker: { hp: 1.4, speed: 1.15 } } } },
    rangefinders: { name: 'Rangefinders', desc: 'Artillery and snipers +10% range.', cost: 1000, time: 45, building: 'techlab', icon: 'howitzer', mods: { units: each(['howitzer', 'sniper'], { range: 1.1 }) } },
    optics: { name: 'Advanced Optics', desc: 'All units +15% vision.', cost: 500, time: 25, building: 'radar', hosts: { aegis: 'uplink', militia: 'techlab' }, icon: 'radar', mods: { units: { all: { vision: 1.15 } } } },
    composite: { name: 'Composite Armor', desc: 'Tanks and all structures +20% HP.', cost: 1500, time: 60, building: 'techlab', icon: 'turret', faction: 'aegis', mods: { buildingHp: 1.2, units: { tank: { hp: 1.2 } } } },
    nationalism: { name: 'Nationalism', desc: 'Horde bonus doubled: +30% fire rate in crowds.', cost: 1000, time: 40, building: 'barracks', icon: 'squad', faction: 'dominion', mods: { horde: 2 } },
    trade: { name: 'Trade Agreements', desc: 'Each market +$3/s.', cost: 700, time: 30, building: 'market', icon: 'market', faction: 'aegis', mods: { marketIncome: 3 } },
    salvage: { name: 'Salvage Contracts', desc: 'Recovery Bays pay 50% more for wrecks; recovering a vehicle costs 10% less.', cost: 500, time: 25, building: 'recoverybay', icon: 'repair', faction: 'aegis', mods: { salvage: 1.5 } },
    fiveyear: { name: 'Five-Year Plan', desc: 'Each market or commune farm +$3/s.', cost: 700, time: 30, building: 'market', hosts: { dominion: 'farm' }, icon: 'market', faction: 'dominion', mods: { marketIncome: 3 } },
    smuggler: { name: 'Smuggler Routes', desc: 'Each market +$3/s.', cost: 600, time: 30, building: 'market', icon: 'market', faction: 'militia', mods: { marketIncome: 3 } },
    triage: { name: 'Advanced Triage', desc: 'Medics heal 60% faster.', cost: 500, time: 25, building: 'barracks', icon: 'medic', faction: 'aegis', mods: { heal: 1.6 } },
  } as Record<string, UpgradeDef>,
  abilities: { horde: { radius: 20, min: 5, rof: 0.15, faction: 'dominion' }, deploy: { setup: 2, range: 0.25 }, lock: { faction: 'aegis', time: 2, dmg: 1.4, range: 0.3, speed: 30 }, aura: { radius: 16, heal: 0.03 }, warcry: { radius: 20 }, stealth: { calm: 3 }, medic: { radius: 10, heal: 0.035, n: 3, seek: 28, xp: 0.5 } },
  transport: { capacity: 4, ejectDmg: 0.5, chinook: 8, jeep: 1 },
  hero: { respawn: 60, rebuildCost: 0.75, xp: 2 },
  points: {
    rig: { income: 5, radius: 9, captureTime: 20, bonus: 300 },
    supply: { income: 0, radius: 8, captureTime: 1e9, bonus: 0 },
    plant: { income: 0, radius: 9, captureTime: 12, bonus: 150, speed: 0.15 },
  } as Record<PointKind, { income: number; radius: number; captureTime: number; bonus: number; speed?: number }>,
  powers: {
    barrage: { worth: 500, cooldown: 140, shells: 14, duration: 9, radius: 16, dmg: 90, splash: 6, delay: 3.5 },
    carpet: { worth: 550, cooldown: 240, length: 90, bombs: 22, speed: 38, dmg: 160, splash: 8, delay: 4 },
    repair: { worth: 400, cooldown: 90, radius: 18, heal: 0.5 },
    frenzy: { worth: 350, cooldown: 75, radius: 20, duration: 15, rof: 0.3 },
    reveal: { worth: 300, cooldown: 60, radius: 32, duration: 20 },
    storm: { worth: 400, cooldown: 240, radius: 30, duration: 25, vision: 0.4, range: 0.6 },
    flare: { worth: 100, cooldown: 35, radius: 34, duration: 22 },
    scan: { worth: 300, cooldown: 60, radius: 40, duration: 18 },
    smoke: { worth: 300, cooldown: 75, radius: 16, duration: 20, see: 6 },
    drone: { worth: 400, cooldown: 150, radius: 24, duration: 60 },
    paradrop: { worth: 600, cooldown: 150, delay: 3 },
    precision: { worth: 600, cooldown: 150, missiles: 3, radius: 3, dmg: 420, splash: 4, delay: 3 },
    fuelair: { worth: 900, cooldown: 270, radius: 14, dmg: 900, delay: 4 },
    strafe: { worth: 550, cooldown: 240, length: 60, bombs: 14, speed: 45, dmg: 260, splash: 4, delay: 3 },
    conscript: { worth: 400, cooldown: 150, morale: 10 },
    ambush: { worth: 500, cooldown: 150 },
    promote: { worth: 500, cooldown: 150, radius: 20, cap: 2 },
    scud: { worth: 700, cooldown: 270, rockets: 4, radius: 14, dmg: 320, splash: 9, delay: 4 },
    airlift: { worth: 600, cooldown: 120 },
  },
  general: { ranks: [0, 3000, 8000, 16000, 28000], picks: [1, 1, 1, 1, 2], tiers: [1, 3, 5], loss: 0.25, point: 1, bounty: 0.1, hardened: 1.5 },
  fx: {
    requisition: { period: 60, base: 400, penalty: 0.25 },
    recovery: { window: 45, time: 5, cost: 0.3, hp: 0.5 },
    paint: { time: 6, uplinkTime: 12, dmg: 0.1, reveal: 6 },
    bay: { radius: 36, salvage: 0.2, interval: 3 },
    morale: { kill: 0.02, loss: 0.01, building: 12, crowd: 0.1, crowdCap: 1, decay: 0.15, cheap: 33, cheapCost: 0.85, fervor: 66, rof: 0.2, surge: 20, surgeSpeed: 2, after: 60 },
    dig: { time: 5, dmg: 0.7 },
    fort: { cost: 0.5, time: 0.5 },
    farm: { base: 1, step: 60, max: 6 },
    speaker: { radius: 22, heal: 0.01, morale: 0.3, cap: 3 },
    scrap: { radius: 7, rate: 1.5, wreck: 0.1, rubble: 30 },
    tandem: { cost: 15, dmg: 2 },
    bolts: { armor: 40, armorHp: 0.3, rockets: 50, rocketsDmg: 0.25, turbo: 30, turboSpeed: 0.2 },
    pack: { unpack: 8 },
    cache: { radius: 14, heal: 0.02, ambush: 3, trigger: 18 },
  },
  ai: {
    easy: { think: 6.5, attackRatio: 2.5, minStrike: 6, garrison: false, powers: false, coordinates: false, markers: false, counterBuild: false, retreat: false, heightPlay: false, captureSquads: 1, sloppy: 0.55, push: 1100, income: 0.65, build: 1.45, firstWave: 450 },
    medium: { think: 3.5, attackRatio: 2, minStrike: 9, garrison: true, powers: true, coordinates: true, markers: true, counterBuild: true, retreat: false, heightPlay: false, captureSquads: 1, sloppy: 0.3, push: 700, income: 0.8, build: 1.25, firstWave: 360 },
    hard: { think: 1, attackRatio: 1.5, minStrike: 14, garrison: true, powers: true, coordinates: true, markers: true, counterBuild: true, retreat: true, heightPlay: true, captureSquads: 1, sloppy: 0, push: 300, income: 1, build: 1, firstWave: 0 },
  } as Record<Difficulty, AiDef>,
};

export type Balance = typeof DEFAULT_BALANCE;
export const carrySeats = (cfg: Balance, k: UnitKind, faction: string) => (k === 'apc' ? cfg.transport.capacity : k === 'chinook' ? cfg.transport.chinook : k === 'jeep' && (faction === 'aegis' || faction === 'militia') ? cfg.transport.jeep : 0);
export const cloneBalance = (): Balance => structuredClone(DEFAULT_BALANCE);

export const B = 2;
export const FH = 2.2;
const FLOOR_H: Partial<Record<BuildingType, number>> = { turret: 1.6, bunker: 1.7, rocketpit: 1.3, flak: 1.15, emplacement: 0.95, tunnel: 1.6, cache: 1.6 };
export const floorH = (t: string) => FLOOR_H[t as BuildingType] ?? FH;
export const GRAV = 20;

const PRICE_STEP = 5;
export const discountedCost = (cfg: Balance, cost: number, kind: UnitKind, heroLost: boolean, moraleMult: number) =>
  isHero(kind) && heroLost ? Math.round(cost * cfg.hero.rebuildCost) : moraleMult !== 1 ? Math.round(cost * moraleMult / PRICE_STEP) * PRICE_STEP : cost;
