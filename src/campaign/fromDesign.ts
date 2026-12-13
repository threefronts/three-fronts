import { HERO, type BuildingType, type UnitKind } from '../sim/config';
import type { Building, Unit } from '../sim/entities';
import { getFaction } from '../sim/factions';
import { MAPS, getMap } from '../sim/maps';
import { NORMAL, type CampCtx } from './difficulty';
import { WENDING_FLOOD, handOver, when, type Features } from './features';
import { captureUnit, delivered, earn, floodLosses, holdNear, keepN, ownIn, race, restraint, trainStopped } from './features2';
import { allowOf, fmt, hqDown, reach, timed, type Goal, type MissionDef, type Pred, type Run, type Side, type Stealth } from './mission';
import { goalOf, holdArea } from './side';
import { ORDER, STORY, type At, type Cond, type MissionDesign, type MissionId, type ObjectiveSpec, type StoryMission } from './story';

type P = [number, number];
// What a design script sees at compile time: the story places, the map size and design side index → player id (sides filtered by `when` shift ids).
export interface Ctx { size: number; at(name: string): P; pid(side: number): number; matching(re: RegExp): P[] }
interface Script {
  features?(k: Ctx): Features; others?(o: Side[], k: Ctx): void; setup?(r: Run, k: Ctx): void; tick?(r: Run, k: Ctx): void;
  daynight?: MissionDef['daynight']; stealth?(k: Ctx): Stealth; patrols?(k: Ctx): Record<string, P[]>; lose?(r: Run, k: Ctx): string | undefined;
}

export const pickOf = (camp: CampCtx) => camp.flags.find((f) => f.startsWith('pick:'))?.slice(5);
export const holds = (when: Cond[] | undefined, flags: string[], pick?: string) =>
  (when ?? []).every((c) => { const neg = c[0] === '!', k = neg ? c.slice(1) : c, v = k.startsWith('pick:') ? k.slice(5) === pick : flags.includes(k); return neg ? !v : v; });
const runHolds = (r: Run, when?: Cond[]) => holds(when, [...r.camp.flags, ...r.s.earned], r.p.faction);
// Missing campaign maps fall back to a hand-built one with enough slots, so the mission still runs (coordinates are not rescaled).
const mapOr = (id: string, n: number) => (MAPS.some((m) => m.id === id) ? id : n <= 4 ? 'm_quarter' : 'dunes');
const story = (id: string) => STORY.missions.find((s) => s.id === id) as StoryMission & { design: MissionDesign };
const nearestFoe = (r: Run, [x, z]: P) => r.foes.slice().sort((a, b) => { const p = r.w.players[a], q = r.w.players[b]; return Math.hypot(p.baseX - x, p.baseZ - z) - Math.hypot(q.baseX - x, q.baseZ - z); })[0];
const where = (r: Run, k: Ctx, at: At): P => (typeof at !== 'string' ? at : at === 'beach' ? [r.p.baseX, r.p.baseZ] : k.at(at));

const N = (v: unknown) => v as number;
const labHold = ([x, z]: P, secs: number): Pred => ({
  test: (r) => { const pt = r.point(x, z); return pt && pt.owner >= 0 && pt.owner !== r.team ? 'failed' : r.w.time - r.t0 >= secs ? 'done' : undefined; },
  prog: (r) => fmt(secs - (r.w.time - r.t0)),
});
const CUSTOM: Record<string, (a: unknown[], k: Ctx) => Pred> = {
  marketsAtOases: ([n], k) => ownIn(k.matching(/^oasis/), 30, N(n)),
  caravans: ([n]) => delivered('caravan', N(n)),
  trainStopped: () => trainStopped('train'),
  freeSu: () => holdNear('prison', 3),
  tracker: () => holdNear('vault', 4, 6, 'hero'),
  floodLosses: ([n]) => floodLosses(N(n)),
  genAlive: ([n]) => keepN('gen', N(n)),
  captureVoss: () => captureUnit('voss'),
  freeBao: (_, k) => reach(...k.at('prison'), 12, 'cmdo'),
  labHold: ([s], k) => labHold(k.at('lab'), N(s)),
  beacon: ([s], k) => holdArea(...k.at('lighthouse'), 10, N(s)),
  beachhead: () => ({ test: (r) => holdArea(r.p.baseX, r.p.baseZ, 40, 45).test(r), prog: (r) => `${Math.max(0, Math.ceil(45 - r.mem))}s` }),
};
function predD(o: ObjectiveSpec, k: Ctx): Pred | undefined {
  const a = o.args;
  switch (o.pred) {
    case 'earn': return earn(N(a[0]));
    case 'race': return race(N(a[0]), N(a[1]), k.pid(N(a[2])));
    case 'restraint': return restraint(N(a[0]), k.pid(N(a[1])));
    case 'hqDown': return o.at ? hqDown((r) => [nearestFoe(r, o.at!)]) : undefined;
    case 'custom': return CUSTOM[a[0] as string]?.(a.slice(1), k);
  }
}
// Indices stay those of the design (dialog triggers use them): an objective whose `when` fails is kept but never revealed.
export function goalD(o: ObjectiveSpec, k: Ctx): Goal {
  const p = predD(o, k), g: Goal = p ? { tier: o.tier, text: o.text, at: o.at, after: o.after, hidden: o.hidden, ...(o.limit ? timed(o.limit, p) : p) } : goalOf(o);
  return o.when ? { ...g, hidden: true, reveal: (r) => runHolds(r, o.when) } : g;
}

const fort = (r: Run, pid: number, pts: P[], tag: string, type?: BuildingType) => pts.forEach((p) => r.place(type ?? getFaction(r.w.players[pid].faction).defense, pid, ...p, tag));
const towards = (r: Run, pid: number, comp: Partial<Record<UnitKind, number>>, from: P, to: P) => r.wave(pid, comp, from, to);
// Story units owned by an AI side stay at their post (the AI would send a jeep scouting): deployT ≥ 0 holds a unit in place, any order clears it.
const pin = (r: Run, tag: string) => { for (const u of r.live(tag) as Unit[]) if (u.deployT < 0) u.deployT = 0; };
const garrison = (r: Run, pid: number, bs: (Building | null)[], n: number) => { for (const b of bs) if (b) for (const u of r.spawn('squad', pid, b.cx, b.cz, n)) r.w.enterGarrison(u, b); };
// Wending Dam from either bank: Gao's men hold the control house (two manned bunkers) and the fortress below it, and the rival army (side 0) pushes for it from 150 s.
const wending = (r: Run, k: Ctx) => { const g = k.pid(1), c = k.at('control'); r.spawn('tank', g, ...k.at('gaoFort'), 3); r.spawn('squad', g, c[0] - 6, c[1], 4); r.spawn('rpg', g, c[0] + 8, c[1], 2); garrison(r, g, [-16, 16].map((dx) => r.place('bunker', g, c[0] + dx, c[1])), 2); };
// The rival army stirs at 200 s, the Lantern's contractors (busy with the handover) at 480 s; Gao wakes at `gao` (early on the east bank, where his towers face a base).
const wendingWake = (gao: number) => (o: Side[]) => [200, gao, 480].forEach((t, i) => o[i] && (o[i].wake = t));
const rivalPush = (r: Run, k: Ctx, from: string) => r.every('rivalPush', 150, 120, 8, (n) => towards(r, k.pid(0), { tank: 1 + (n >> 1), squad: 3 }, k.at(from), k.at('control')));
const center = (us: Unit[], d: P): P => (us.length ? [us.reduce((s, u) => s + u.x, 0) / us.length, us.reduce((s, u) => s + u.z, 0) / us.length] : d);

// Stable goal ids (dialog may use either the id or the design index).
const GOAL_IDS: Partial<Record<MissionId, string[]>> = {
  chn3: ['gate', 'waystations', 'breakout', 'hero', 'convoy'], usa3: ['officers', 'tower', 'airfield', 'hero', 'restraint'], mec3: ['markets', 'guestList', 'tollFort', 'caravans', 'fast'],
  usa4: ['aa', 'lz', 'control', 'halo', 'hero', 'holdFire'], chn4: ['towers', 'abutment', 'control', 'artillery', 'hero', 'dryFeet'], mec4: ['train', 'su', 'tracker', 'hero', 'escorts'],
  chn5: ['bao', 'lab', 'gaoHq', 'hero', 'armory', 'dawn'], usa5: ['night', 'generators', 'camp', 'voss', 'halo', 'hero', 'allGens'], mec5: ['seaGate', 'gate', 'beacon', 'batteries', 'fortress', 'hero', 'ghost'],
  red1: ['beachhead', 'batteries', 'vault', 'holdVault', 'keep', 'allies', 'fast'],
};
// The beats each design describes in prose, written against the feature DSL.
const SCRIPTS: Partial<Record<MissionId, Script>> = {
  chn3: {
    // The raiders are scripted waves only: an AI would ride for the abandoned start HQ instead of the convoy.
    others: (o) => { Object.assign(o[1], { ai: 'hard', wake: 1e9 }); delete o[0].ai; },
    features: (k) => ({ flips: [{ on: 'objective:0:done', pid: k.pid(1), team: 1, wake: true, text: 'Gao\'s loyalists have turned their guns on us!' }], handover: [{ on: 'objective:0:done', tag: 'cell', to: k.pid(1) }] }),
    // Raider pickets sit in both wadis and the serai, so the road has to be cleared ahead of the trucks.
    setup(r, k) { for (const u of r.live('cell') as Unit[]) u.hp = u.maxHp *= 2; const f = k.pid(0); r.spawn('squad', f, ...k.at('wadiA'), 3); r.spawn('rpg', f, k.at('wadiA')[0] + 8, k.at('wadiA')[1], 2); r.spawn('squad', f, ...k.at('serai'), 4); r.spawn('rpg', f, k.at('serai')[0], k.at('serai')[1] + 8, 2); r.spawn('jeep', f, ...k.at('wadiB'), 2); r.spawn('squad', f, k.at('wadiB')[0] + 8, k.at('wadiB')[1], 3); r.spawn('rpg', f, k.at('wadiB')[0], k.at('wadiB')[1] + 8, 2); },
    tick(r, k) {
      const f = k.pid(0);
      // Convoy trucks wait where they are told instead of wandering off to haul from the nearest depot (deployT holds them; any order clears it).
      for (const u of [...r.live('convoy'), ...r.live('cell')] as Unit[]) if (u.owner === r.me && u.order.type === 'harvest') { u.order.type = 'idle'; u.deployT = 0; }
      r.once('auntie', (r.live('convoy') as Unit[]).some((u) => Math.hypot(u.x - k.at('way1')[0], u.z - k.at('way1')[1]) < 20), () => towards(r, f, { jeep: 2, squad: 3 }, k.at('auntieCamp'), k.at('wadiA')));
      r.every('raid', 60, 90, 5, (n) => towards(r, f, { squad: 2 + n, rpg: 1 + (n >> 1), jeep: n > 1 ? 1 : 0 }, k.at('auntieCamp'), center(r.live('convoy') as Unit[], k.at('serai'))));
      ['way1', 'serai', 'way3'].forEach((p, i) => r.once(`way${i}`, r.near(...k.at(p), 14), () => { r.drop('squad', 3, ...k.at(p)); if (i === 2) r.drop('tank', 1, ...k.at(p)); r.p.money += 300; }));
      r.once('betrayal', r.st[0] === 'done', () => r.spawn('tank', k.pid(1), ...k.at('gate'), 3).concat(r.spawn('squad', k.pid(1), k.at('gate')[0] - 12, k.at('gate')[1] + 10, 6)));
      r.once('suTaken', !!r.flags.betrayal && r.w.time - (r.flags['@event:betrayal'] ?? 1e9) >= 6, () => r.say('They took Major Su. Get the Red Dragon out!'));
    },
  },
  usa3: {
    features: (k) => ({
      defect: ['A', 'B', 'C'].map((c) => ({ leader: `officer${c}`, group: `group${c}` })),
      escapes: [{ tag: 'transport', on: ['objective:1:reveal', 90], to: [k.size - 4, 4], key: 'takeoff', text: 'Voss\'s transport is taking off!' }, { tag: 'transport', on: 'objective:1:done', to: [k.size - 4, 4], key: 'takeoff', text: 'Voss\'s transport is taking off!' }],
    }),
    setup(r, k) {
      const f = k.pid(0);
      ['A', 'B', 'C'].forEach((c) => { const at = k.at(`officer${c}`); r.tag('officers', r.spawn('jeep', f, ...at, 1, `officer${c}`)); r.spawn('tank', f, at[0] + 6, at[1], 2, `group${c}`); r.spawn('squad', f, at[0] - 6, at[1] + 4, 4, `group${c}`); });
      r.spawn('heli', f, ...k.at('runway'), 1, 'transport');
    },
    tick(r, k) {
      pin(r, 'officers'); if (!r.flags['esc:transport']) pin(r, 'transport');
      r.once('wakeEarly', r.live('officers').length < r.total('officers'), () => r.wake(k.pid(0)));
    },
  },
  mec3: {
    features: (k) => ({ weather: [{ every: 240, dur: 30, vision: 0.4, key: 'storm', text: 'Sandstorm! Visibility is dropping.' }], caravans: [{ tag: 'caravan', stops: ['oasisN', 'oasisE', 'oasisS', 'oasisW'].map(k.at), every: 90, bonus: 250 }] }),
    setup: (r, k) => fort(r, k.pid(0), [k.at('tollFort'), [k.at('tollFort')[0] + 12, k.at('tollFort')[1] + 6]], 'toll'),
    tick: (r, k) => r.every('raid', 180, 120, 10, (n) => { const m = r.w.buildings.find((b) => b.owner === r.me && b.type === 'market' && !b.dead); towards(r, k.pid(0), { jeep: 2 + (n >> 1), squad: 2 + (n >> 1), rpg: n > 2 ? 2 : 0, tank: n > 5 ? 1 : 0 }, k.at('lanternHq'), m ? [m.cx, m.cz] : center(r.live('caravan') as Unit[], k.at('hq'))); }),
  },
  usa4: {
    others: wendingWake(300),
    features: () => ({ flood: WENDING_FLOOD }),
    setup(r, k) {
      const g = k.pid(1), nests = ['aa1', 'aa2', 'aa3'].map(k.at); fort(r, g, nests, 'aa', 'flak'); wending(r, k);
      for (const [x, z] of nests) { r.place('flak', g, x + 10, z + 6); garrison(r, g, [r.place('bunker', g, x - 8, z + 10)], 2); }
      if (runHolds(r, ['haloRescued'])) r.spawn('heli', r.me, ...k.at('westHq'), 2, 'halo');
    },
    tick(r, k) {
      rivalPush(r, k, 'eastHq');
      r.once('lz', r.st[1] === 'done', () => {
        const lz = k.at('lz'); r.tag('hero', r.drop(HERO.aegis, 1, ...lz)); r.drop('tank', 3, ...lz); r.drop('builder', 1, ...lz);
      });
      // Base building opens at the LZ; re-applied every step because w.allowed is not part of a save.
      if (r.flags.lz && !r.w.allowed?.units?.length) r.w.allowed = { pid: r.me, ...allowOf(r.m.id, true) };
      r.once('rival', r.units(k.pid(0)).some((u) => r.w.visible(r.team, u.x, u.z)), () => {});
    },
  },
  chn4: {
    others: wendingWake(60),
    features: (k) => ({ flood: WENDING_FLOOD, escapes: [{ tag: 'bao', on: 'event:baoTaken', to: [k.at('riverbed')[0], k.size - 3] }] }),
    // The gun towers are artillery parks that reach the east-bank camp, each covered by a manned bunker: a siege, not a stroll.
    setup(r, k) { const g = k.pid(1); fort(r, g, ['t1', 't2', 't3'].map(k.at), 'towers', 'emplacement'); garrison(r, g, ['t1', 't2', 't3'].map((t) => r.place('bunker', g, k.at(t)[0] - 10, k.at(t)[1] + 8)), 2); wending(r, k);
      for (const b of r.live('towers') as Building[]) { b.maxBlockHp *= 1.6; b.hp.fill(b.maxBlockHp); } if (runHolds(r, ['fordsMarked'])) r.flags.floodK = 0.5; },
    tick(r, k) {
      rivalPush(r, k, 'westHq');
      r.once('baoTaken', r.visible(2) && r.w.time - r.s.rev[2] >= 30, () => { handOver(r, r.live('bao') as Unit[], k.pid(1)); r.say('Gao\'s men have taken Dr. Bao!'); });
      r.once('rival', r.units(k.pid(0)).some((u) => r.w.visible(r.team, u.x, u.z)), () => {});
    },
  },
  mec4: {
    daynight: 'night',
    features: (k) => ({
      trains: [{
        tag: 'train', owner: k.pid(0), speed: 1, start: 120, gap: 8, shield: true, keys: { start: 'train', stop: 'stop', gone: 'escaped' },
        path: [[-10, 322], [80, 300], [140, 240], [200, 230], [260, 160], [320, 120], [410, 98]],
        cars: [{ kind: 'tank' }, { kind: 'aa', tag: 'escort' }, { kind: 'tank', tag: 'escort' }, { kind: 'truck', tag: 'prison' }, { kind: 'truck', tag: 'vault' }, { kind: 'aa', tag: 'escort' }, { kind: 'tank', tag: 'escort' }],
        stops: [{ at: k.at('bridgeW'), tag: 'bridgeW' }, { at: k.at('bridgeE'), tag: 'bridgeE' }], branch: { at: 3, flag: 'switch', path: [[206, 266], k.at('siding')] },
      }],
      switches: [{ flag: 'switch', at: k.at('junction'), rad: 12, secs: 10, text: 'Switch thrown: the train will run into the siding.' }],
      escapes: [{ tag: 'lifter', on: 'event:lift', to: [k.size - 3, 100], key: 'lifted', text: 'The lifter is away with the vault car!' }],
      handover: [{ on: 'objective:1:done', tag: 'prison', to: 'me', text: 'Major Su is free.' }], shield: ['prison', 'vault'],
    }),
    setup(r, k) { for (const b of ['bridgeW', 'bridgeE']) { const [x, z] = k.at(b); fort(r, k.pid(0), [[x - 5, z], [x, z], [x + 5, z]], b, 'warehouse'); } },
    // The vault car leaves under a heavy lifter: a shielded heli flies in from the coast 30 s after the stop, takes the car and flies out.
    tick(r, k) {
      const [v] = r.live('vault') as Unit[], [h] = r.live('lifter') as Unit[];
      r.once('lifter', !!v && when(r, ['event:stop', 30]), () => { const [l] = r.spawn('heli', k.pid(0), k.size - 6, 100, 1, 'lifter'); l.inv = true; r.w.orderMove([l], v.x, v.z); r.say('A heavy lifter is coming for the vault car!'); });
      r.once('lift', !!h && !!v && Math.hypot(h.x - v.x, h.z - v.z) < 6, () => r.remove([v]));
    },
  },
  chn5: {
    daynight: 'night',
    features: () => ({ dawn: { at: 1080, ramp: 30 } }),
    patrols: (k) => { const [x, z] = k.at('prison'); return { guard: [[x + 20, z], [x + 20, z + 25], [x - 10, z + 25], [x - 10, z]] }; },
    stealth: (k) => ({ watchers: ['guard'], range: 26, cone: 70, towers: ['spot'], towerRange: 36, active: (r) => r.st[0] !== 'done', onAlarm(r) { towards(r, k.pid(0), { squad: 4 }, k.at('gate'), center(r.live('cmdo') as Unit[], k.at('prison'))); r.wake(k.pid(0)); } }),
    others: (o) => { o[0].wake = 600; },
    setup(r, k) { r.spawn('squad', k.pid(0), ...k.at('prison'), 3, 'guard'); fort(r, k.pid(0), [[k.at('prison')[0] + 14, k.at('prison')[1] - 10]], 'spot', 'tower'); },
    tick(r, k) {
      // Bao's crew barricades the lab the moment he is free, so the defence starts from our side of the point.
      r.once('labTaken', r.st[0] === 'done', () => { const pt = r.point(...k.at('lab')); Object.assign(pt, { owner: r.team, ownerPlayer: r.me, capTeam: r.team, prog: 1 }); r.spawn('squad', r.me, ...k.at('lab'), 3); r.wake(k.pid(0)); r.cam(...k.at('lab'), 'Dr. Bao is free and his crew has barricaded the lab. Hold it!'); });
      if (r.visible(1)) r.every('assault', r.s.rev[1] + 20, 60, 5, () => towards(r, k.pid(0), { tank: 2, squad: 4 }, k.at('gaoHq'), k.at('lab')));
    },
  },
  usa5: {
    daynight: 'night',
    features: () => ({ dawn: { at: 'objective:0:done', ramp: 20 }, power: ['North', 'Bridge', 'South'].map((n, i) => ({ gen: `gen${i}`, turrets: `line${i}`, name: `${n} turret line` })), mutate: [{ on: 'flag:bridgeCut', blow: [160, 160, 8], text: 'The old bridge is already down from the Ashford cut.' }] }),
    setup(r, k) {
      if (runHolds(r, ['bridgeCut'])) r.flags.bridgeCut = 1;
      r.spawn('howitzer', k.pid(0), ...k.at('arty'), 2, 'arty');
      const gens = r.live('gen');
      gens.forEach((g, i) => { r.tag(`gen${i}`, [g]); (g as Building).maxBlockHp *= 2; (g as Building).hp.fill((g as Building).maxBlockHp); });
      // Lines follow the three river routes (north ford, bridge, south ridge), not generator distance.
      for (const t of r.w.buildings.filter((b) => b.owner === r.me && b.type === getFaction(r.p.faction).defense)) r.tag(`line${t.cz < 115 ? 0 : t.cz > 200 ? 2 : 1}`, [t]);
    },
    tick(r, k) {
      const v = k.pid(0), routes = ['ford', 'bridge', 'ridge'];
      if (r.st[0] === 'active') r.every('wave', 75, 75, 7, (n) => { const [x, z] = k.at(routes[n % 3]); towards(r, v, { tank: n > 2 ? 1 + (n >> 2) : 0, squad: 2 + (n >> 1), rpg: 1 }, [x + 45, z], k.at(`gen${n % 3 + 1}`)); r.say(`Voss is coming over the ${routes[n % 3]}!`); });
      if (r.st[0] === 'active' && runHolds(r, ['defectorSafe'])) r.every('ping', 40, 75, 8, (n) => r.w.addMarker(r.me, 'defend', ...k.at(routes[n % 3])));
      // The captured rocket guns on the rise shell the hill until dawn or until they are destroyed (scripted shells, saved with the world).
      r.every('arty', 240, 20, 18, (n) => {
        if (!r.live('arty').length || r.st[0] !== 'active') return;
        const [x, z] = k.at('hq'); for (let i = 0; i < 2; i++) { const a = n * 2.4 + i * 3.1, d = 14 + ((n + i) % 4) * 7; r.w.schedule(1.5 + i * 0.7, { k: 'shell', x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, dmg: 45, splash: 5, w: 'shell', pid: v }); }
        r.w.emit({ t: 'incoming', x, z, r: 30, d: 1.5, owner: v }); if (!n) r.say('Rocket artillery on the east bank is shelling the hill! Silence the guns on the rise.');
      });
      const down = [0, 1, 2].filter((i) => r.flags[`pw:gen${i}`]).length; if (down > (r.flags.gensDown ?? 0)) { r.flags.gensDown = down; r.fire('event:gen'); }
      r.once('dawnHalo', r.st[0] === 'done' && runHolds(r, ['haloRescued']), () => r.drop('heli', 2, ...k.at('hq'), 'halo'));
      // At dawn Voss turtles: his army falls back to the camp and his AI stops planning attacks (think timer held like a sleeping side).
      r.once('turtle', r.st[0] === 'done', () => r.w.orderMove(r.units(v), ...k.at('vossCamp'), true));
      if (r.st[0] === 'done') { const ai = r.w.ais.find((a) => (a as { pid?: number }).pid === v && 'acc' in a) as { acc: number } | undefined; if (ai) ai.acc = -1e6; }
      // Voss rides an armoured staff car: tough enough that no single hit takes it from above the capture threshold to dead.
      r.once('voss', r.st[2] === 'done', () => { const us = r.spawn('jeep', r.foes[0], ...k.at('vossCamp'), 1, 'voss'); for (const u of us) u.hp = u.maxHp = 900; r.w.orderMove(us, k.size - 4, k.at('vossCamp')[1]); r.say('Voss is running for the east road. Disable his jeep and take him alive!'); });
    },
  },
  mec5: {
    features: (k) => ({ escapes: [{ tag: 'yacht', on: ['objective:4:reveal', 120], to: [k.size - 3, k.at('pier')[1]], key: 'yacht', text: 'The Lantern\'s yacht is leaving the pier!' }] }),
    patrols: (k) => ({ cliff: [k.at('cliffPath'), [k.at('seaGate')[0] - 40, k.at('cliffPath')[1] - 20], k.at('seaGate')] }),
    // An alarm costs the bonus and brings the cliff guard and a gate squad down on the team; the fortress itself only wakes at the landing.
    stealth: (k) => ({ watchers: ['cliff'], range: 28, cone: 70, towers: ['spot'], towerRange: 38, active: (r) => r.st[2] !== 'done', onAlarm(r) { const c = center(r.live('team') as Unit[], k.at('seaGate')); r.w.orderMove(r.live('cliff') as Unit[], ...c, true); towards(r, k.pid(0), { squad: 2 }, k.at('keep'), c); } }),
    setup(r, k) {
      const f = k.pid(0); r.tag('team', [...r.live('su'), ...r.live('hero')]);
      r.spawn('squad', f, ...k.at('cliffPath'), 1, 'cliff'); r.place('warehouse', f, ...k.at('seaGate'), 'gatectl'); fort(r, f, [k.at('lighthouse')], 'spot', 'tower');
      fort(r, f, ['bat1', 'bat2', 'bat3'].map(k.at), 'battery'); r.spawn('jeep', f, ...k.at('pier'), 1, 'yacht');
    },
    // Before the landing nobody else is ashore: losing the infiltration team ends the night.
    lose: (r) => (r.st[2] !== 'done' && r.total('team') && !r.live('team').length ? 'Phantom and Su were lost.' : undefined),
    tick(r, k) {
      r.charges('gatectl', 'team'); if (!r.flags['esc:yacht']) pin(r, 'yacht');
      r.once('tracker', runHolds(r, ['cellTracked']) && r.w.time > 3, () => r.say('The vault tracker pings from inside the keep.'));
      const [kx, kz] = k.at('keep'); if (r.flags.tracker && !r.w.reveals.some((v) => v.x === kx && v.z === kz)) r.w.reveals.push({ team: r.team, x: kx, z: kz, r: 36, until: 1e9 });
      r.once('landing', r.st[2] === 'done', () => {
        const v = k.at('village'), b = k.at('boats'); for (const t of ['barracks', 'supplycenter'] as BuildingType[]) r.place(t, r.me, ...v);
        for (const [kd, n] of [['squad', 6], ['rpg', 4], ['tank', 2], ['jeep', 3], ['builder', 2]] as [UnitKind, number][]) r.w.orderMove(r.spawn(kd, r.me, ...b, n), ...v);
        r.p.money += 4000; for (const p of r.foes) r.wake(p); r.say('The boats are landing!');
      });
    },
  },
  red1: {
    features: () => ({ weather: [{ every: 200, dur: 25, vision: 0.5, key: 'storm', text: 'A squall rolls in off the Grey Sea.' }], corridor: { path: [[200, 274], [200, 240]], width: 6 } }),
    setup(r, k) {
      const lantern = k.pid(3); fort(r, lantern, ['bat1', 'bat2', 'bat3'].map(k.at), 'battery');
      const us = r.w.players.find((p) => p.faction === 'aegis' && p.team === r.team)?.id;
      if (us !== undefined && runHolds(r, ['brigadeSpared'])) { r.spawn('tank', us, r.w.players[us].baseX + 8, r.w.players[us].baseZ, 2); r.spawn('squad', us, r.w.players[us].baseX, r.w.players[us].baseZ + 8, 4); }
      if (us !== undefined && runHolds(r, ['haloRescued'])) r.spawn('heli', us, r.w.players[us].baseX, r.w.players[us].baseZ - 8, 2, us === r.me ? 'halo' : undefined);
      for (const p of r.w.players) if (p.id !== r.me && p.team === r.team) r.spawn(HERO[p.faction], p.id, p.baseX + 6, p.baseZ + 6);
    },
  },
};

export function missionFromDesign(id: MissionId, camp: CampCtx = NORMAL): MissionDef {
  const sm = story(id), d = sm.design, S = SCRIPTS[id] ?? {}, fac = d.faction === 'pick' ? pickOf(camp) ?? 'aegis' : d.faction;
  const others: Side[] = d.others.filter((o) => holds(o.when, camp.flags, fac)).map(({ when: _w, ...o }) => ({ ...o }));
  const mapId = typeof d.map === 'string' ? d.map : d.map.id, map = mapOr(mapId, others.length + 1), size = getMap(map).size;
  const places = sm.places, mid: P = [size / 2, size / 2];
  const k: Ctx = {
    size, at: (n) => places[n] ?? mid, matching: (re) => Object.entries(places).filter(([n]) => re.test(n)).map(([, p]) => p),
    pid: (i) => others.findIndex((o) => o.name === d.others[i]?.name) + 1,
  };
  S.others?.(others, k);
  const slot = typeof d.startSlot === 'object' ? d.startSlot[fac as keyof typeof d.startSlot] : d.startSlot;
  return {
    id, name: d.name, kind: d.kind, faction: fac, sub: d.sub || getFaction(fac).subs[0].id, map, seed: d.seed, daynight: S.daynight ?? d.daynight, money: d.money,
    date: d.date, location: d.location, brief: d.brief, unlock: d.unlock, base: d.base, others, slot, campaign: sm.campaign, pickFaction: d.faction === 'pick' || undefined,
    features: S.features?.(k), stealth: S.stealth?.(k), patrols: S.patrols?.(k),
    goals: () => d.objectives.map((o, i) => ({ id: GOAL_IDS[id]?.[i], ...goalD(o, k) })),
    setup(r) {
      r.remove(r.units());
      for (const b of d.start.buildings) r.place(b.type, r.me, ...where(r, k, b.at), b.tag);
      for (const u of d.start.units) r.spawn(u.kind, r.me, ...where(r, k, u.at), u.n, u.tag);
      if (d.start.hero) r.spawn(HERO[fac], r.me, ...where(r, k, d.start.units[0]?.at ?? 'hq'), 1, 'hero');
      S.setup?.(r, k);
    },
    tick: S.tick && ((r) => S.tick!(r, k)),
    lose: S.lose ? (r) => S.lose!(r, k) : d.base ? undefined : (r) => (r.units().length || r.w.time < 5 ? undefined : 'Your force was wiped out.'),
  };
}

let defs: MissionDef[] | undefined;
// Every design-stage mission as a playable def; getMission falls back here, forCamp re-specialises it for the pick and carry-over flags.
export const designDefs = () => (defs ??= ORDER.filter((id) => story(id)?.design).map((id) => ({ ...missionFromDesign(id), forCamp: (c: CampCtx) => missionFromDesign(id, c) })));
