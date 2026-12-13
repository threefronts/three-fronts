import type { BuildingType, UnitKind } from '../sim/config';
import type { Building } from '../sim/entities';
import type { MissionDef, Run } from './mission';
import type { Pt, Shot } from './story';

type Army = Partial<Record<UnitKind, number>>;
export interface Follow { owner: number; kinds: UnitKind[] }
export interface TimedShot extends Shot { t: number; follow?: Follow }

const AEGIS = 0, DOMINION_SOUTH = 1, MILITIA = 2, DOMINION_NORTH = 3;
const LOOP_S = 185, GARRISON_REACH = 26;
export const SHOWCASE_INTRO_S = 64;

export const SHOWCASE_PLACES = {
  ford: [150, 104], southFord: [150, 188], westBank: [118, 100], eastBank: [182, 104],
  aegisBase: [60, 60], aegisGate: [92, 76], aegisPad: [40, 78], dominionBase: [236, 60], dominionGate: [212, 70], dominionGuns: [244, 84],
  southBase: [236, 236], southGate: [210, 222], militiaBase: [60, 236], militiaGate: [96, 214], overview: [150, 140],
} satisfies Record<string, Pt>;
type Place = keyof typeof SHOWCASE_PLACES;
const at = (p: Place): Pt => SHOWCASE_PLACES[p];

const march = (r: Run, owner: number, army: Army, from: Place, to: Place) => {
  const [x, z] = at(from), us = Object.entries(army).flatMap(([kind, n], i) => r.spawn(kind as UnitKind, owner, x + i * 5, z, n));
  r.w.orderMove(us, ...at(to), true);
  return us;
};
const dugIn = (r: Run, owner: number, kind: UnitKind, n: number, p: Place) => r.w.toggleDeploy(r.spawn(kind, owner, ...at(p), n));

const buildBase = (r: Run, owner: number, near: Place, works: BuildingType[]) => {
  const [x, z] = at(near);
  return works.map((type) => r.place(type, owner, x, z)).filter((b): b is Building => !!b);
};

const garrison = (r: Run, owner: number, kind: UnitKind, holds: Building[]) => {
  for (const b of holds) for (let i = 0; i < b.capacity; i++) r.w.enterGarrison(r.spawn(kind, owner, b.cx, b.cz)[0], b);
};
const civilianHoldsNear = (r: Run, p: Place, n: number) => {
  const [x, z] = at(p);
  return r.w.buildings.filter((b) => b.owner < 0 && b.capacity > 0 && !b.dead && Math.hypot(b.cx - x, b.cz - z) < GARRISON_REACH)
    .sort((a, b) => Math.hypot(a.cx - x, a.cz - z) - Math.hypot(b.cx - x, b.cz - z)).slice(0, n);
};
const bunkersOf = (bs: Building[]) => bs.filter((b) => b.type === 'bunker');

const mortarWalk = (r: Run, owner: number, [x, z]: Pt, salvo: number) => {
  const cx = x - salvo * 4, a = salvo * 2.4;
  r.w.emit({ t: 'incoming', x: cx, z, r: 14, d: 1.2, owner });
  for (let i = 0; i < 3; i++) r.w.schedule(1.2 + i * 0.35, { k: 'shell', x: cx + Math.cos(a + i * 2.1) * (4 + i * 3), z: z + Math.sin(a + i * 2.1) * (4 + i * 3), dmg: 40, splash: 5, w: 'shell', pid: owner });
};
const shellHq = (r: Run, owner: number, target: number, salvo: number) => {
  const hq = r.w.buildings.find((b) => b.owner === target && b.type === 'hq' && !b.dead); if (!hq) return;
  r.w.emit({ t: 'incoming', x: hq.cx, z: hq.cz, r: 12, d: 1.5, owner });
  for (let i = 0; i < 4; i++) r.w.schedule(1.5 + i * 0.3, { k: 'shell', x: hq.cx + ((salvo + i) % 3 - 1) * 3, z: hq.cz + ((salvo * 2 + i) % 3 - 1) * 3, dmg: 160, splash: 6, w: 'bomb', pid: owner });
};

const on = (r: Run, t: number, fn: () => void) => r.once(`beat@${t}`, r.w.time >= t, fn);
const strike = (r: Run, t: number, owner: number, kind: 'barrage' | 'carpet', from: Place, to: Place = from) => on(r, t, () => r.w.unleashPower(owner, kind, ...at(from), ...at(to)));

function stage(r: Run) {
  const aegis = buildBase(r, AEGIS, 'aegisBase', ['barracks', 'factory', 'helipad', 'supplycenter', 'techlab', 'flak', 'flak', 'turret', 'turret', 'bunker']);
  const north = buildBase(r, DOMINION_NORTH, 'dominionBase', ['barracks', 'factory', 'supplycenter', 'techlab', 'flak', 'flak', 'flak', 'emplacement']);
  const northLine = buildBase(r, DOMINION_NORTH, 'dominionGate', ['bunker', 'bunker', 'turret', 'turret']);
  const south = buildBase(r, DOMINION_SOUTH, 'southBase', ['barracks', 'factory', 'supplycenter', 'flak', 'flak', 'bunker', 'bunker', 'turret']);
  buildBase(r, MILITIA, 'militiaBase', ['barracks', 'factory', 'market', 'tunnel', 'flak']);
  garrison(r, AEGIS, 'squad', bunkersOf(aegis));
  garrison(r, DOMINION_NORTH, 'squad', [...bunkersOf(north), ...bunkersOf(northLine), ...civilianHoldsNear(r, 'eastBank', 3)]);
  garrison(r, DOMINION_SOUTH, 'rpg', bunkersOf(south));
  garrison(r, AEGIS, 'sniper', civilianHoldsNear(r, 'westBank', 2));
  dugIn(r, DOMINION_NORTH, 'howitzer', 3, 'dominionGuns');
  r.spawn('squad', DOMINION_NORTH, ...at('dominionGate'), 4);
  r.spawn('tank', DOMINION_SOUTH, ...at('southGate'), 2);
}

function script(r: Run) {
  on(r, 0, () => march(r, AEGIS, { tank: 4, apc: 2, squad: 4 }, 'westBank', 'dominionGate'));
  r.every('mortar', 3, 2.6, 10, (n) => mortarWalk(r, DOMINION_NORTH, [146, 104], n));
  on(r, 2, () => march(r, DOMINION_NORTH, { squad: 6, rpg: 4, tank: 2 }, 'eastBank', 'westBank'));
  on(r, 22, () => march(r, AEGIS, { heli: 4 }, 'aegisPad', 'dominionBase'));
  strike(r, 36, AEGIS, 'barrage', 'dominionGate');
  strike(r, 46, DOMINION_NORTH, 'carpet', 'westBank', 'ford');
  on(r, 55, () => march(r, MILITIA, { jeep: 4, rpg: 4, vbied: 3 }, 'militiaGate', 'southBase'));
  on(r, 70, () => march(r, DOMINION_SOUTH, { tank: 3, squad: 4 }, 'southGate', 'militiaGate'));
  on(r, 85, () => march(r, DOMINION_NORTH, { tank: 6, hunter: 2 }, 'dominionGate', 'aegisBase'));
  on(r, 100, () => { r.w.emit({ t: 'incoming', x: at('aegisGate')[0], z: at('aegisGate')[1], r: 8, d: 1, owner: AEGIS }); march(r, AEGIS, { titan: 1, tank: 3 }, 'aegisGate', 'ford'); });
  strike(r, 115, DOMINION_NORTH, 'barrage', 'aegisGate');
  on(r, 125, () => march(r, AEGIS, { tank: 6, apc: 3, heli: 3 }, 'westBank', 'dominionBase'));
  strike(r, 148, AEGIS, 'carpet', 'dominionGate', 'dominionBase');
  r.every('hqFalls', 156, 3, 6, (n) => shellHq(r, AEGIS, DOMINION_NORTH, n));
  r.once('curtainCall', r.w.time >= LOOP_S, () => { r.w.winner = r.team; });
}

const shot = (t: number, dur: number, s: Omit<TimedShot, 't' | 'dur' | 'ease'> & { ease?: TimedShot['ease'] }): TimedShot => ({ t, dur, ease: 'inOut', ...s });
export const SHOWCASE_SHOTS: TimedShot[] = [
  shot(0, 6, { at: { fx: 0.2, fz: 0.18 }, pan: 'ford', zoom: 140, zoomTo: 110, yaw: 20, yawTo: 38, pitch: 50, caption: 'Ford Country · 0600 hours', ease: 'out' }),
  shot(6, 7, { at: 'westBank', follow: { owner: AEGIS, kinds: ['tank', 'apc'] }, zoom: 46, zoomTo: 40, yaw: 70, yawTo: 86, pitch: 34, caption: 'Aegis armour crosses the river', shake: 0.4 }),
  shot(13, 7, { at: 'dominionGate', zoom: 56, zoomTo: 48, yaw: 250, yawTo: 232, pitch: 36, caption: 'Dominion holds the east bank' }),
  shot(20, 6, { at: 'dominionGuns', zoom: 44, zoomTo: 40, yaw: 200, yawTo: 216, pitch: 34, shake: 0.4 }),
  shot(26, 9, { at: 'aegisPad', follow: { owner: AEGIS, kinds: ['heli'] }, zoom: 58, yaw: 92, yawTo: 104, pitch: 38, caption: 'Air support inbound', ease: 'linear' }),
  shot(35, 10, { at: 'dominionGate', zoom: 70, zoomTo: 58, yaw: 120, yawTo: 150, pitch: 40, shake: 0.5 }),
  shot(45, 10, { at: 'westBank', zoom: 80, zoomTo: 66, yaw: 268, yawTo: 284, pitch: 40, shake: 0.6 }),
  shot(55, 10, { at: 'ford', zoom: 90, zoomTo: 160, yaw: 30, yawTo: 50, pitch: 52, caption: 'No ground is held forever', ease: 'in' }),
  shot(65, 10, { at: 'militiaGate', follow: { owner: MILITIA, kinds: ['jeep', 'vbied', 'rpg'] }, zoom: 58, yaw: 40, yawTo: 60, pitch: 38 }),
  shot(75, 10, { at: 'southBase', zoom: 66, zoomTo: 56, yaw: 220, yawTo: 240, pitch: 40 }),
  shot(85, 15, { at: 'dominionGate', follow: { owner: DOMINION_NORTH, kinds: ['tank', 'hunter'] }, zoom: 56, yaw: 180, yawTo: 200, pitch: 36 }),
  shot(100, 15, { at: 'aegisGate', follow: { owner: AEGIS, kinds: ['titan'] }, zoom: 50, zoomTo: 62, yaw: 60, yawTo: 80, pitch: 36, shake: 0.4 }),
  shot(115, 10, { at: 'aegisBase', zoom: 72, zoomTo: 62, yaw: 330, yawTo: 350, pitch: 42 }),
  shot(125, 22, { at: 'westBank', follow: { owner: AEGIS, kinds: ['tank', 'apc'] }, zoom: 60, yaw: 20, yawTo: 40, pitch: 38 }),
  shot(147, 9, { at: 'dominionGate', zoom: 82, zoomTo: 70, yaw: 90, yawTo: 110, pitch: 40, shake: 0.6 }),
  shot(156, 16, { at: 'dominionBase', zoom: 60, zoomTo: 52, yaw: 210, yawTo: 240, pitch: 36, shake: 0.6 }),
  shot(172, 16, { at: 'overview', zoom: 120, zoomTo: 175, yaw: 30, yawTo: 60, pitch: 52 }),
];

export const SHOWCASE: MissionDef = {
  id: 'showcase', name: 'Ford Country', faction: 'aegis', sub: 'usa', map: 'ford', seed: 7, daynight: 'day', money: 0,
  date: '', location: { x: 0, y: 0, label: '' }, brief: [], kind: 'showcase', unlock: {}, others: [],
  goals: () => [{ tier: 'primary', text: '', test: () => undefined, hidden: true }],
  setup: stage, tick: script,
};
