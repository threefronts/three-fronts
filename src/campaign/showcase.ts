import type { BuildingType, UnitKind } from '../sim/config';
import type { MissionDef, Run } from './mission';
import type { Pt, Shot } from './story';

type Army = Partial<Record<UnitKind, number>>;
export interface Follow { owner: number; kinds: UnitKind[] }
export interface TimedShot extends Shot { t: number; follow?: Follow }

const AEGIS = 0, DOMINION_SOUTH = 1, MILITIA = 2, DOMINION_NORTH = 3;
const LOOP_S = 185;
export const SHOWCASE_INTRO_S = 62;

export const SHOWCASE_PLACES = {
  ford: [150, 104], southFord: [150, 188], westStaging: [100, 96], eastLine: [178, 106], eastTrench: [196, 112], eastGuns: [214, 84], westGuns: [92, 78],
  heliPad: [24, 60], westRoad: [104, 78], westRoadSouth: [116, 132], eastRoad: [192, 66], eastRoadSouth: [200, 132], militiaCamp: [72, 204], southDepot: [232, 228],
  columnFront: [124, 98], columnAhead: [142, 102], heliRunIn: [40, 62], heliRunOut: [140, 76], flakNest: [190, 88], carpetRoad: [110, 105], southRaid: [170, 195], southBunkers: [196, 198], eastArmour: [232, 82], eastArmourAhead: [160, 84], militiaRun: [110, 195], militiaRunAhead: [170, 205], eastCarpet: [196, 100], overview: [150, 140],
  southGarrison: [214, 206], southHold: [112, 196], eastDepot: [242, 82], westDepot: [84, 84], titanDrop: [118, 96], eastRidge: [232, 70], militiaFlank: [70, 190], southEast: [226, 220],
} satisfies Record<string, Pt>;
type Place = keyof typeof SHOWCASE_PLACES;
const at = (p: Place): Pt => SHOWCASE_PLACES[p];

const march = (r: Run, owner: number, army: Army, from: Place, to: Place) => {
  const [x, z] = at(from), us = Object.entries(army).flatMap(([kind, n], i) => r.spawn(kind as UnitKind, owner, x + i * 5, z, n));
  r.w.orderMove(us, ...at(to), true);
  return us;
};
const dugIn = (r: Run, owner: number, kind: UnitKind, n: number, p: Place) => r.w.toggleDeploy(r.spawn(kind, owner, ...at(p), n));
const fortify = (r: Run, owner: number, works: [BuildingType, number, number][]) => { for (const [type, x, z] of works) r.place(type, owner, x, z); };

const mortarWalk = (r: Run, owner: number, [x, z]: Pt, salvo: number) => {
  const cx = x - salvo * 4, a = salvo * 2.4;
  r.w.emit({ t: 'incoming', x: cx, z, r: 14, d: 1.2, owner });
  for (let i = 0; i < 3; i++) r.w.schedule(1.2 + i * 0.35, { k: 'shell', x: cx + Math.cos(a + i * 2.1) * (4 + i * 3), z: z + Math.sin(a + i * 2.1) * (4 + i * 3), dmg: 40, splash: 5, w: 'shell', pid: owner });
};

const on = (r: Run, t: number, fn: () => void) => r.once(`beat@${t}`, r.w.time >= t, fn);
const strike = (r: Run, t: number, owner: number, kind: 'barrage' | 'carpet', from: Place, to: Place = from) => on(r, t, () => r.w.unleashPower(owner, kind, ...at(from), ...at(to)));

function stage(r: Run) {
  fortify(r, DOMINION_NORTH, [['bunker', 176, 94], ['bunker', 176, 118], ['turret', 186, 106], ['flak', 200, 96]]);
  fortify(r, DOMINION_SOUTH, [['bunker', 178, 196], ['flak', 204, 204]]);
  fortify(r, AEGIS, [['flak', 104, 84]]);
  dugIn(r, DOMINION_NORTH, 'howitzer', 3, 'eastGuns');
  dugIn(r, AEGIS, 'howitzer', 2, 'westGuns');
  r.spawn('squad', DOMINION_NORTH, 182, 100, 4);
  r.spawn('rpg', DOMINION_SOUTH, 184, 192, 3);
}

function script(r: Run) {
  on(r, 0, () => march(r, AEGIS, { tank: 4, apc: 2, squad: 4 }, 'westStaging', 'eastTrench'));
  r.every('mortar', 3, 2.6, 10, (n) => mortarWalk(r, DOMINION_NORTH, [146, 104], n));
  on(r, 12, () => march(r, DOMINION_NORTH, { squad: 6, rpg: 4 }, 'eastTrench', 'westStaging'));
  on(r, 30, () => march(r, AEGIS, { heli: 3 }, 'heliPad', 'eastGuns'));
  strike(r, 48, DOMINION_NORTH, 'carpet', 'westRoad', 'westRoadSouth');
  on(r, 60, () => march(r, MILITIA, { jeep: 4, rpg: 4, vbied: 2 }, 'militiaCamp', 'southDepot'));
  on(r, 66, () => march(r, DOMINION_SOUTH, { tank: 3, squad: 4 }, 'southGarrison', 'southHold'));
  strike(r, 80, AEGIS, 'barrage', 'eastLine');
  on(r, 95, () => march(r, DOMINION_NORTH, { tank: 5, hunter: 2 }, 'eastDepot', 'westDepot'));
  on(r, 110, () => { r.w.emit({ t: 'incoming', x: at('titanDrop')[0], z: at('titanDrop')[1], r: 8, d: 1, owner: AEGIS }); march(r, AEGIS, { titan: 1, tank: 3 }, 'titanDrop', 'eastRidge'); });
  strike(r, 125, DOMINION_NORTH, 'barrage', 'titanDrop');
  on(r, 138, () => march(r, MILITIA, { squad: 6, rpg: 3 }, 'militiaFlank', 'southEast'));
  strike(r, 152, AEGIS, 'carpet', 'eastRoad', 'eastRoadSouth');
  r.once('curtainCall', r.w.time >= LOOP_S, () => { r.w.winner = r.team; });
}

const shot = (t: number, dur: number, s: Omit<TimedShot, 't' | 'dur' | 'ease'> & { ease?: TimedShot['ease'] }): TimedShot => ({ t, dur, ease: 'inOut', ...s });
export const SHOWCASE_SHOTS: TimedShot[] = [
  shot(0, 6, { at: { fx: 0.22, fz: 0.2 }, pan: 'ford', zoom: 130, zoomTo: 105, yaw: 20, yawTo: 38, pitch: 46, caption: 'Ford Country · 0600 hours', ease: 'out' }),
  shot(6, 6, { at: 'columnFront', follow: { owner: AEGIS, kinds: ['tank', 'apc'] }, zoom: 34, zoomTo: 30, yaw: 70, yawTo: 84, pitch: 16, caption: 'West bank · Aegis armour moves up', shake: 0.4 }),
  shot(12, 6, { at: 'eastTrench', follow: { owner: DOMINION_NORTH, kinds: ['squad', 'rpg'] }, zoom: 40, zoomTo: 36, yaw: 250, yawTo: 232, pitch: 20, caption: 'East bank · Dominion holds the crossing' }),
  shot(18, 8, { at: 'ford', zoom: 56, zoomTo: 44, yaw: 120, yawTo: 152, pitch: 28 }),
  shot(26, 5, { at: 'eastGuns', zoom: 28, zoomTo: 24, yaw: 200, yawTo: 216, pitch: 14, shake: 0.5 }),
  shot(31, 8, { at: 'heliRunIn', follow: { owner: AEGIS, kinds: ['heli'] }, zoom: 46, yaw: 92, yawTo: 100, pitch: 22, caption: 'Air support inbound', ease: 'linear' }),
  shot(39, 8, { at: 'flakNest', follow: { owner: AEGIS, kinds: ['heli'] }, zoom: 52, zoomTo: 42, yaw: 110, yawTo: 140, pitch: 30 }),
  shot(47, 9, { at: 'carpetRoad', zoom: 76, zoomTo: 64, yaw: 268, yawTo: 280, pitch: 32, shake: 0.6 }),
  shot(56, 8, { at: 'ford', zoom: 80, zoomTo: 150, yaw: 30, yawTo: 50, pitch: 50, caption: 'No ground is held forever', ease: 'in' }),
  shot(64, 9, { at: 'southFord', follow: { owner: MILITIA, kinds: ['jeep', 'vbied', 'rpg'] }, zoom: 55, yaw: 40, yawTo: 60, pitch: 30 }),
  shot(73, 7, { at: 'southBunkers', follow: { owner: DOMINION_SOUTH, kinds: ['tank'] }, zoom: 46, zoomTo: 40, yaw: 220, yawTo: 236, pitch: 22 }),
  shot(80, 14, { at: 'eastLine', zoom: 66, zoomTo: 54, yaw: 300, yawTo: 320, pitch: 34, shake: 0.5 }),
  shot(94, 16, { at: 'eastArmour', follow: { owner: DOMINION_NORTH, kinds: ['tank', 'hunter'] }, zoom: 46, yaw: 180, yawTo: 200, pitch: 20 }),
  shot(110, 15, { at: 'titanDrop', follow: { owner: AEGIS, kinds: ['titan'] }, zoom: 40, zoomTo: 56, yaw: 60, yawTo: 80, pitch: 22, shake: 0.4 }),
  shot(125, 13, { at: 'titanDrop', zoom: 62, zoomTo: 56, yaw: 330, yawTo: 350, pitch: 35 }),
  shot(138, 14, { at: 'militiaRun', follow: { owner: MILITIA, kinds: ['squad', 'rpg'] }, zoom: 50, yaw: 20, yawTo: 40, pitch: 26 }),
  shot(152, 15, { at: 'eastCarpet', zoom: 82, zoomTo: 70, yaw: 90, yawTo: 110, pitch: 34, shake: 0.6 }),
  shot(167, 20, { at: 'overview', zoom: 110, zoomTo: 170, yaw: 30, yawTo: 60, pitch: 50 }),
];

export const SHOWCASE: MissionDef = {
  id: 'showcase', name: 'Ford Country', faction: 'aegis', sub: 'usa', map: 'ford', seed: 7, daynight: 'day', money: 0,
  date: '', location: { x: 0, y: 0, label: '' }, brief: [], kind: 'showcase', unlock: {}, others: [],
  goals: () => [{ tier: 'primary', text: '', test: () => undefined, hidden: true }],
  setup: stage, tick: script,
};
