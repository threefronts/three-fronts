import { BUILD_REQUIRES, CLASSIC, DEFENSES, FACTION_ONLY, POWER_REQUIRES, UNIT_FACTION, type Balance, type BuildingType, type PowerKind, type UnitDef, type UnitKind } from './config';

export interface UnitMods { hp?: number; cost?: number; time?: number; speed?: number; dmg?: number; range?: number; vision?: number }
export interface FactionMods {
  units?: Partial<Record<UnitKind | 'all', UnitMods>>;
  buildCost?: number; buildTime?: number; income?: number; startMoney?: number; garrison?: number;
  powerCost?: number; powerCooldown?: number; buildingHp?: number; truckLoad?: number; repairRate?: number; horde?: number; marketIncome?: number; heal?: number; salvage?: number;
}
export interface Sub { id: string; name: string; desc: string; mods: FactionMods }
export interface Faction {
  id: string; name: string; short: string; desc: string; habit: string; defense: BuildingType; names: Partial<Record<UnitKind | BuildingType, string>>; mods: FactionMods; subs: Sub[];
  palette: BuildingType[]; stands?: Partial<Record<BuildingType, BuildingType>>; income: BuildingType; requires?: Partial<Record<BuildingType, BuildingType[]>>; powerRequires?: Partial<Record<PowerKind, BuildingType>>; swap?: Partial<Record<UnitKind, UnitKind>>;
}

export const FACTIONS: Faction[] = [
  { id: 'aegis', name: 'United States', short: 'USA', desc: 'High-tech armour and air power. Fewer, tougher, pricier units — every loss hurts.', habit: 'Nobody left behind: a Requisition payout every minute shrinks with your losses; builders recover wrecked vehicles; infantry and recon paint targets for +10% damage.', defense: 'turret',
    palette: ['barracks', 'factory', 'helipad', 'supplycenter', 'techlab', 'uplink', 'dropzone', 'recoverybay', 'flak', 'emplacement', 'turret'], stands: { radar: 'uplink', market: 'recoverybay' }, income: 'dropzone', requires: { dropzone: ['uplink', 'techlab'] },
    names: { squad: 'Ranger Squad', rpg: 'Javelin Team', tank: 'Main Battle Tank', howitzer: 'Paladin SPG', heli: 'Attack Helicopter', turret: 'Guardian Turret', barracks: 'Barracks', factory: 'Armor Depot', helipad: 'Airfield', techlab: 'Command Lab', jeep: 'Recon Humvee', aa: 'Avenger AA', sniper: 'Marksman Team', radar: 'Radar Station', dropzone: 'Airdrop Zone', flak: 'Patriot Battery', emplacement: 'Firebase Artillery', market: 'Commerce Exchange', uplink: 'Uplink Tower', recoverybay: 'Recovery Bay', titan: 'Titan Prototype', apc: 'Bison APC', medic: 'Field Medic Team', ironside: 'Heavy Assault Tank', chinook: 'Chinook Transport' },
    mods: { units: { tank: { hp: 1.1 }, heli: { cost: 0.9, hp: 1.1 }, squad: { hp: 1.1, cost: 1.1 }, rpg: { range: 1.1 } } }, subs: [
    { id: 'armor', name: 'Armored Corps', desc: 'Tanks +25% HP and 10% cheaper; infantry 10% dearer.', mods: { units: { tank: { hp: 1.25, cost: 0.9 }, squad: { cost: 1.1 } } } },
    { id: 'air', name: 'Air Cavalry', desc: 'Helicopters 20% cheaper and faster; tanks 10% dearer.', mods: { units: { heli: { cost: 0.8, speed: 1.15 }, tank: { cost: 1.1 } } } },
    { id: 'strike', name: 'Precision Strike', desc: 'Howitzers +20% range and vision; barrage 20% cheaper, recharges faster.', mods: { units: { howitzer: { range: 1.2, vision: 1.2 } }, powerCost: 0.8, powerCooldown: 0.85 } },
  ] },
  { id: 'dominion', name: 'China', short: 'CHN', desc: 'Mass production and heavy artillery. Cheap infantry, big guns, brutal barrages.', habit: 'The collective holds the ground: Morale rises with kills and crowds and unlocks cheaper infantry, faster fire and a production surge; still infantry dig in; builders turn rubble into forts.', defense: 'bunker',
    palette: ['barracks', 'factory', 'helipad', 'supplycenter', 'techlab', 'radar', 'dropzone', 'farm', 'speaker', 'flak', 'emplacement', 'bunker'], stands: { market: 'farm' }, income: 'farm',
    names: { squad: 'PLA Riflemen', rpg: 'Rocket Infantry', tank: 'Heavy Tank', howitzer: 'Rocket Artillery', heli: 'Gunship', bunker: 'Fortified Bunker', barracks: 'Garrison Hall', factory: 'Tank Works', helipad: 'Air Base', techlab: 'Research Bureau', jeep: 'Scout Jeep', aa: 'Type-95 AA', sniper: 'Sharpshooters', radar: 'Early-Warning Radar', dropzone: 'Supply Drop Zone', flak: 'Flak Battery', emplacement: 'Heavy Artillery Park', market: "People's Trade Hall", farm: 'Commune Farm', speaker: 'Loudspeaker Tower', dragon: 'Red Dragon Heavy Tank', hunter: 'ATGM Carrier', apc: 'Type-09 Armoured Carrier' },
    mods: { units: { squad: { cost: 0.85 }, rpg: { cost: 0.9 }, howitzer: { dmg: 1.15 }, tank: { hp: 1.1, speed: 0.9 } } }, subs: [
    { id: 'horde', name: 'People\'s Horde', desc: 'Infantry 15% cheaper; everything trains 20% faster; units 5% frailer.', mods: { units: { squad: { cost: 0.85 }, all: { time: 0.8, hp: 0.95 } } } },
    { id: 'shock', name: 'Shock Armies', desc: 'Tanks +15% damage and +10% speed, but 10% less HP.', mods: { units: { tank: { dmg: 1.15, speed: 1.1, hp: 0.9 } } } },
    { id: 'rocket', name: 'Rocket Forces', desc: 'Howitzers and carpet bombing 25% cheaper.', mods: { units: { howitzer: { cost: 0.75 } }, powerCost: 0.85 } },
  ] },
  { id: 'militia', name: 'Middle East Coalition', short: 'MEC', desc: 'Fast irregulars. Strong economy, cheap buildings, deadly from cover and ambush.', habit: 'Improvise and move: infantry scavenge Scrap from wrecks and rubble for vehicle bolt-ons; production buildings pack up and relocate; hidden caches heal and spring ambushes; sandstorms blind the enemy.', defense: 'rocketpit',
    palette: ['barracks', 'factory', 'helipad', 'supplycenter', 'techlab', 'dropzone', 'market', 'cache', 'flak', 'emplacement', 'rocketpit', 'tunnel'], income: 'market', requires: { dropzone: ['market'] }, powerRequires: { reveal: 'market' }, swap: { builder: 'worker', truck: 'worker' },
    names: { squad: 'Militia Fighters', rpg: 'RPG Team', tank: 'Light Tank', howitzer: 'Scud Launcher', heli: 'Raider Chopper', rocketpit: 'Rocket Nest', tunnel: 'Tunnel Network', barracks: 'Training Camp', factory: 'Arms Bazaar', helipad: 'Desert Strip', techlab: 'Hidden Lab', jeep: 'Technical Pickup', aa: 'Mobile Flak Truck', sniper: 'Sniper Cell', radar: 'Sentry Post', dropzone: 'Airdrop Cache', flak: 'Anti-Air Nest', emplacement: 'Heavy Mortar Pit', market: 'Black Market', cache: 'Hidden Cache', convoy: 'Packed Convoy', phantom: 'Phantom Commander', apc: 'Troop Truck', vbied: 'Car Bomb', worker: 'Worker' },
    mods: { income: 1.15, buildCost: 0.9, garrison: 0.1, units: { all: { speed: 1.05 }, squad: { cost: 0.9 }, tank: { hp: 0.85, cost: 0.8 }, rpg: { cost: 0.85, dmg: 1.1 } } }, subs: [
    { id: 'insurgents', name: 'Insurgents', desc: 'Garrison range +20%, infantry +15% HP.', mods: { garrison: 0.2, units: { squad: { hp: 1.15 }, rpg: { hp: 1.15 } } } },
    { id: 'smugglers', name: 'Smugglers', desc: 'Income +25%, start with +15% money; units 10% frailer.', mods: { income: 1.25, startMoney: 1.15, units: { all: { hp: 0.9 } } } },
    { id: 'engineers', name: 'Engineers', desc: 'Construction 35% faster and 20% cheaper; builders +30% speed.', mods: { buildTime: 0.65, buildCost: 0.8, units: { builder: { speed: 1.3 } } } },
  ] },
];

export const getFaction = (id: string) => FACTIONS.find((f) => f.id === id) ?? FACTIONS[0];
export const getSub = (f: Faction, id: string) => f.subs.find((s) => s.id === id) ?? f.subs[0];

export function paletteOf(fid: string, classic = false): BuildingType[] {
  const f = getFaction(fid);
  return classic ? CLASSIC.filter((t) => (!DEFENSES.includes(t) || t === f.defense) && (FACTION_ONLY[t] ?? fid) === fid) : f.palette;
}
export function localBuilding(fid: string, t: BuildingType, classic = false): BuildingType | null {
  const f = getFaction(fid), local = DEFENSES.includes(t) ? f.defense : t;
  if (paletteOf(fid, classic).includes(local)) return local;
  const sub = classic ? undefined : f.stands?.[local];
  return sub && f.palette.includes(sub) ? sub : null;
}
export const incomeBuilding = (fid: string, classic = false): BuildingType => (classic ? 'market' : getFaction(fid).income);
export const buildRequires = (fid: string, t: BuildingType, classic = false): BuildingType[] => (!classic && getFaction(fid).requires?.[t]) || BUILD_REQUIRES[t] || [];
export const localUnit = (fid: string, k: UnitKind): UnitKind => getFaction(fid).swap?.[k] ?? k;
export const unitAllowed = (fid: string, k: UnitKind) => (UNIT_FACTION[k] ?? fid) === fid && localUnit(fid, k) === k;
export const powerRequires = (fid: string, k: PowerKind, classic = false): BuildingType => (!classic && getFaction(fid).powerRequires?.[k]) || POWER_REQUIRES[k];

const mul = (a: number | undefined, b: number | undefined) => (a ?? 1) * (b ?? 1);

const MULS = ['buildCost', 'buildTime', 'income', 'startMoney', 'powerCost', 'powerCooldown', 'buildingHp', 'truckLoad', 'repairRate', 'horde', 'heal', 'salvage'] as const;
export function mergeMods(...ms: FactionMods[]): Required<Omit<FactionMods, 'units' | 'garrison' | 'marketIncome'>> & { units: Partial<Record<UnitKind | 'all', Required<UnitMods>>>; garrison: number; marketIncome: number } {
  const out: any = { garrison: 0, marketIncome: 0, units: {} };
  for (const k of MULS) out[k] = 1;
  for (const m of ms) {
    for (const k of MULS) out[k] = mul(out[k], m[k]);
    out.garrison += m.garrison ?? 0; out.marketIncome += m.marketIncome ?? 0;
    for (const [uk, um] of Object.entries(m.units ?? {})) {
      const t = (out.units[uk] ??= { hp: 1, cost: 1, time: 1, speed: 1, dmg: 1, range: 1, vision: 1 });
      for (const f of Object.keys(t)) t[f] = mul(t[f], (um as any)[f]);
    }
  }
  return out;
}

export type Effective = ReturnType<typeof mergeMods>;

export function effectiveFor(fid: string, sid: string): Effective {
  const f = getFaction(fid); return mergeMods(f.mods, getSub(f, sid).mods);
}

const ONE = { hp: 1, cost: 1, time: 1, speed: 1, dmg: 1, range: 1, vision: 1 };

export function unitDefFor(cfg: Balance, eff: Effective, k: UnitKind): UnitDef {
  const b = cfg.units[k], a = eff.units.all ?? ONE, o = eff.units[k] ?? ONE, x = (f: keyof typeof ONE) => a[f] * o[f];
  return { ...b, hp: b.hp * x('hp'), cost: Math.round(b.cost * x('cost') / 5) * 5, buildTime: b.buildTime * x('time'), speed: b.speed * x('speed'), dmg: b.dmg * x('dmg'), range: b.range * x('range'), vision: b.vision * x('vision') };
}

export function effectiveUnits(cfg: Balance, eff: Effective): Record<UnitKind, UnitDef> {
  const out = {} as Record<UnitKind, UnitDef>;
  for (const k of Object.keys(cfg.units) as UnitKind[]) out[k] = unitDefFor(cfg, eff, k);
  return out;
}
