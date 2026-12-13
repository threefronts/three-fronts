import type { BuildingType, UnitKind } from '../sim/config';
import type { Building } from '../sim/entities';
import { MAPS, type MapDef, type Prop } from '../sim/maps';
import type { Terrain } from '../sim/terrain';
import type { MissionDef, Run } from './mission';
import type { Pt, Shot } from './story';

type Army = Partial<Record<UnitKind, number>>;
export interface Follow { owner: number; kinds: UnitKind[] }
export interface TimedShot extends Shot { t: number; follow?: Follow }

const AEGIS = 0, DOMINION_SOUTH = 1, MILITIA = 2, DOMINION_NORTH = 3;
const SIZE = 256, NORTH_ROAD = 56, MAIN_ROAD = 128, SOUTH_ROAD = 200, RIVER_X = 176, TOWN: Pt = [128, 128], TOWN_HALF = 30, ROAD_HALF = 4;
const LOOP_S = 185, GARRISON_REACH = 30;
export const SHOWCASE_INTRO_S = 60;

export const SHOWCASE_PLACES = {
  town: TOWN, townWest: [96, MAIN_ROAD], townEast: [158, MAIN_ROAD], westRoad: [70, MAIN_ROAD],
  northColumn: [104, NORTH_ROAD], northFord: [RIVER_X, NORTH_ROAD], northLine: [194, NORTH_ROAD], dominionBase: [220, 52], dominionYard: [226, 76],
  southColumn: [100, SOUTH_ROAD], southFord: [RIVER_X, SOUTH_ROAD], southLine: [194, SOUTH_ROAD], southBase: [220, 204], southYard: [228, 182],
  aegisBase: [40, 52], aegisGate: [70, 70], heliPad: [40, 34], militiaBase: [40, 204], militiaGate: [72, 190], guns: [222, MAIN_ROAD], overview: [128, 120],
} satisfies Record<string, Pt>;
type Place = keyof typeof SHOWCASE_PLACES;
const at = (p: Place): Pt => SHOWCASE_PLACES[p];

const townProps = (): Prop[] => {
  const [cx, cz] = TOWN, row = (type: BuildingType, z: number, x0: number, x1: number): Prop[] => Array.from({ length: Math.floor((x1 - x0) / 9) }, (_, i) => [type, x0 + 4.5 + i * 9, z]);
  return [
    ...row('house', cz - 9, cx - 28, cx - 6), ...row('shop', cz + 9, cx - 28, cx - 6), ...row('house', cz - 9, cx + 6, cx + 28), ...row('shop', cz + 9, cx + 6, cx + 28),
    ['hall', cx - 16, cz - 22], ['apartment', cx + 16, cz - 22], ['apartment', cx - 16, cz + 22], ['hall', cx + 16, cz + 22], ['warehouse', cx + 34, cz - 16], ['warehouse', cx - 34, cz + 16],
  ];
};

function sculptFronts(t: Terrain) {
  const N = t.n, [tx, tz] = TOWN;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, onRoad = Math.min(Math.abs(j - NORTH_ROAD), Math.abs(j - MAIN_ROAD), Math.abs(j - SOUTH_ROAD)) < ROAD_HALF && i > 16 && i < N - 16;
    const inTown = Math.max(Math.abs(i - tx), Math.abs(j - tz)) < TOWN_HALF;
    if (inTown) t.h[k] += (8 - t.h[k]) * 0.85;
    if (onRoad || inTown) t.paved[k] = Math.max(t.paved[k], onRoad ? 0.55 : 0.3);
  }
}

export const SHOWCASE_MAP: MapDef = {
  id: 'fronts', name: 'Three Fronts', desc: 'Three roads, one river, one town.', size: SIZE, maxPlayers: 4, biome: 'desert', hidden: true, fill: 0.25,
  slots: [at('aegisBase'), at('southBase'), at('militiaBase'), at('dominionBase')],
  points: [['rig', 128, 92], ['rig', 128, 166]],
  rivers: [[[RIVER_X, -10], [RIVER_X - 6, 90], [RIVER_X + 5, 170], [RIVER_X - 3, SIZE + 10]]], fords: [at('northFord'), [RIVER_X, MAIN_ROAD], at('southFord')],
  props: townProps(), sculpt: sculptFronts,
};
if (!MAPS.some((m) => m.id === SHOWCASE_MAP.id)) MAPS.push(SHOWCASE_MAP);

const spawnArmy = (r: Run, owner: number, army: Army, [x, z]: Pt) => Object.entries(army).flatMap(([kind, n], i) => r.spawn(kind as UnitKind, owner, x - i * 6, z, n));
const march = (r: Run, owner: number, army: Army, from: Place, to: Place) => { const us = spawnArmy(r, owner, army, at(from)); r.w.orderMove(us, ...at(to), true); return us; };
const dugIn = (r: Run, owner: number, kind: UnitKind, n: number, p: Place) => r.w.toggleDeploy(r.spawn(kind, owner, ...at(p), n));
const fortify = (r: Run, owner: number, near: Place, works: BuildingType[]) => works.map((type) => r.place(type, owner, ...at(near))).filter((b): b is Building => !!b);
const garrison = (r: Run, owner: number, kind: UnitKind, holds: Building[]) => { for (const b of holds) for (let i = 0; i < b.capacity; i++) r.w.enterGarrison(r.spawn(kind, owner, b.cx, b.cz)[0], b); };
const holdsNear = (r: Run, p: Place, n: number) => {
  const [x, z] = at(p);
  return r.w.buildings.filter((b) => b.owner < 0 && b.capacity > 0 && !b.dead && Math.hypot(b.cx - x, b.cz - z) < GARRISON_REACH)
    .sort((a, b) => Math.hypot(a.cx - x, a.cz - z) - Math.hypot(b.cx - x, b.cz - z)).slice(0, n);
};
const bunkers = (bs: Building[]) => bs.filter((b) => b.type === 'bunker');

const shellWalk = (r: Run, owner: number, [x, z]: Pt, salvo: number) => {
  const cx = x - (salvo % 6) * 5, a = salvo * 2.4;
  r.w.emit({ t: 'incoming', x: cx, z, r: 14, d: 1.2, owner });
  for (let i = 0; i < 3; i++) r.w.schedule(1.2 + i * 0.35, { k: 'shell', x: cx + Math.cos(a + i * 2.1) * (4 + i * 3), z: z + Math.sin(a + i * 2.1) * (4 + i * 3), dmg: 40, splash: 5, w: 'shell', pid: owner });
};
const shellHq = (r: Run, owner: number, target: number, salvo: number) => {
  const hq = r.w.buildings.find((b) => b.owner === target && b.type === 'hq' && !b.dead); if (!hq) return;
  r.w.emit({ t: 'incoming', x: hq.cx, z: hq.cz, r: 12, d: 1.5, owner });
  for (let i = 0; i < 4; i++) r.w.schedule(1.5 + i * 0.3, { k: 'shell', x: hq.cx + ((salvo + i) % 3 - 1) * 3, z: hq.cz + ((salvo * 2 + i) % 3 - 1) * 3, dmg: 160, splash: 6, w: 'bomb', pid: owner });
};

const on = (r: Run, t: number, fn: () => void) => r.once(`beat@${t}`, r.w.time >= t, fn);
const power = (r: Run, t: number, owner: number, kind: 'barrage' | 'carpet' | 'storm', from: Place, to: Place = from) => on(r, t, () => r.w.unleashPower(owner, kind, ...at(from), ...at(to)));

function stage(r: Run) {
  const aegis = fortify(r, AEGIS, 'aegisBase', ['barracks', 'factory', 'helipad', 'techlab', 'flak', 'turret', 'bunker']);
  fortify(r, DOMINION_NORTH, 'dominionYard', ['barracks', 'factory', 'techlab', 'flak', 'flak', 'emplacement']);
  const northLine = fortify(r, DOMINION_NORTH, 'northLine', ['bunker', 'bunker', 'turret', 'flak']);
  fortify(r, DOMINION_SOUTH, 'southYard', ['barracks', 'factory', 'flak']);
  const southLine = fortify(r, DOMINION_SOUTH, 'southLine', ['bunker', 'turret', 'flak']);
  fortify(r, MILITIA, 'militiaBase', ['barracks', 'factory', 'market', 'tunnel']);
  garrison(r, AEGIS, 'squad', bunkers(aegis));
  garrison(r, DOMINION_NORTH, 'squad', [...bunkers(northLine), ...holdsNear(r, 'townEast', 5)]);
  garrison(r, DOMINION_SOUTH, 'rpg', bunkers(southLine));
  dugIn(r, DOMINION_NORTH, 'howitzer', 3, 'guns');
  r.spawn('tank', DOMINION_NORTH, ...at('northLine'), 2);
  r.spawn('tank', DOMINION_SOUTH, ...at('southLine'), 2);
  march(r, AEGIS, { tank: 4, jeep: 2, aa: 1 }, 'northColumn', 'dominionBase');
  march(r, AEGIS, { squad: 6, apc: 2, medic: 1 }, 'townWest', 'townEast');
  march(r, MILITIA, { jeep: 4, vbied: 3, rpg: 4 }, 'southColumn', 'southBase');
  march(r, AEGIS, { heli: 3 }, 'aegisGate', 'dominionYard');
}

function script(r: Run) {
  r.every('townShelling', 1, 2.4, 12, (n) => shellWalk(r, DOMINION_NORTH, at('townWest'), n));
  r.every('southShelling', 4, 3, 8, (n) => shellWalk(r, MILITIA, [at('southLine')[0] + 20, SOUTH_ROAD], n));
  on(r, 8, () => march(r, DOMINION_NORTH, { squad: 5, rpg: 3 }, 'dominionYard', 'northColumn'));
  power(r, 20, MILITIA, 'storm', 'southFord');
  power(r, 25, DOMINION_NORTH, 'carpet', 'westRoad', 'town');
  power(r, 34, AEGIS, 'barrage', 'northLine');
  on(r, 40, () => march(r, DOMINION_SOUTH, { tank: 4, hunter: 2 }, 'southYard', 'militiaGate'));
  on(r, 45, () => { r.w.emit({ t: 'incoming', x: at('townWest')[0], z: at('townWest')[1], r: 8, d: 1, owner: AEGIS }); march(r, AEGIS, { titan: 1, tank: 3 }, 'townWest', 'guns'); });
  on(r, 62, () => march(r, MILITIA, { vbied: 3, jeep: 3, rpg: 4 }, 'militiaGate', 'southBase'));
  power(r, 74, AEGIS, 'carpet', 'northLine', 'dominionBase');
  on(r, 86, () => march(r, DOMINION_NORTH, { tank: 5, hunter: 2 }, 'dominionYard', 'aegisBase'));
  power(r, 110, DOMINION_NORTH, 'barrage', 'town');
  on(r, 124, () => march(r, AEGIS, { tank: 6, apc: 3, heli: 3 }, 'aegisGate', 'dominionBase'));
  r.every('hqFalls', 152, 3, 6, (n) => shellHq(r, AEGIS, DOMINION_NORTH, n));
  r.once('curtainCall', r.w.time >= LOOP_S, () => { r.w.winner = r.team; });
}

const shot = (t: number, dur: number, s: Omit<TimedShot, 't' | 'dur' | 'ease'> & { ease?: TimedShot['ease'] }): TimedShot => ({ t, dur, ease: 'inOut', ...s });
export const SHOWCASE_SHOTS: TimedShot[] = [
  shot(0, 6, { at: 'town', pan: 'northColumn', zoom: 110, zoomTo: 80, yaw: 20, yawTo: 40, pitch: 50, caption: 'Three fronts · 0600 hours', ease: 'out' }),
  shot(6, 6, { at: 'northColumn', follow: { owner: AEGIS, kinds: ['tank', 'jeep', 'aa'] }, zoom: 46, zoomTo: 40, yaw: 70, yawTo: 86, pitch: 36, caption: 'North road · Aegis armour' }),
  shot(12, 6, { at: 'townWest', follow: { owner: AEGIS, kinds: ['squad', 'apc', 'medic'] }, zoom: 44, zoomTo: 40, yaw: 110, yawTo: 96, pitch: 40, caption: 'The town · house to house', shake: 0.4 }),
  shot(18, 6, { at: 'southColumn', follow: { owner: MILITIA, kinds: ['jeep', 'vbied', 'rpg'] }, zoom: 48, yaw: 60, yawTo: 76, pitch: 36, caption: 'South ford · Militia raid' }),
  shot(24, 4, { at: 'aegisGate', follow: { owner: AEGIS, kinds: ['heli'] }, zoom: 56, yaw: 92, yawTo: 100, pitch: 40, caption: 'Air support inbound', ease: 'linear' }),
  shot(28, 7, { at: 'westRoad', pan: 'townWest', zoom: 72, zoomTo: 64, yaw: 0, yawTo: 14, pitch: 42, shake: 0.7 }),
  shot(35, 6, { at: 'northLine', zoom: 62, zoomTo: 52, yaw: 250, yawTo: 236, pitch: 40, shake: 0.5 }),
  shot(41, 6, { at: 'southLine', follow: { owner: DOMINION_SOUTH, kinds: ['tank', 'hunter'] }, zoom: 50, yaw: 220, yawTo: 236, pitch: 36 }),
  shot(47, 6, { at: 'townWest', follow: { owner: AEGIS, kinds: ['titan'] }, zoom: 42, zoomTo: 50, yaw: 60, yawTo: 76, pitch: 36, shake: 0.4 }),
  shot(53, 9, { at: 'overview', zoom: 90, zoomTo: 170, yaw: 30, yawTo: 50, pitch: 54, caption: 'No ground is held forever', ease: 'in' }),
  shot(62, 12, { at: 'militiaGate', follow: { owner: MILITIA, kinds: ['jeep', 'vbied', 'rpg'] }, zoom: 52, yaw: 40, yawTo: 60, pitch: 38 }),
  shot(74, 12, { at: 'northLine', pan: 'dominionBase', zoom: 82, zoomTo: 70, yaw: 90, yawTo: 110, pitch: 42, shake: 0.6 }),
  shot(86, 16, { at: 'dominionYard', follow: { owner: DOMINION_NORTH, kinds: ['tank', 'hunter'] }, zoom: 52, yaw: 180, yawTo: 200, pitch: 36 }),
  shot(102, 8, { at: 'town', zoom: 60, zoomTo: 52, yaw: 300, yawTo: 320, pitch: 42 }),
  shot(110, 14, { at: 'town', zoom: 70, zoomTo: 60, yaw: 330, yawTo: 350, pitch: 44, shake: 0.5 }),
  shot(124, 28, { at: 'aegisGate', follow: { owner: AEGIS, kinds: ['tank', 'apc'] }, zoom: 56, yaw: 20, yawTo: 40, pitch: 38 }),
  shot(152, 20, { at: 'dominionBase', zoom: 60, zoomTo: 50, yaw: 210, yawTo: 240, pitch: 38, shake: 0.6 }),
  shot(172, 16, { at: 'overview', zoom: 120, zoomTo: 180, yaw: 30, yawTo: 60, pitch: 54 }),
];

export const SHOWCASE: MissionDef = {
  id: 'showcase', name: 'Three Fronts', faction: 'aegis', sub: 'usa', map: SHOWCASE_MAP.id, seed: 7, daynight: 'day', money: 0,
  date: '', location: { x: 0, y: 0, label: '' }, brief: [], kind: 'showcase', unlock: {}, others: [],
  goals: () => [{ tier: 'primary', text: '', test: () => undefined, hidden: true }],
  setup: stage, tick: script,
};
