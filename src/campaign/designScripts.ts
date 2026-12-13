import { HERO, type BuildingType, type UnitKind } from '../sim/config';
import type { Building, Unit } from '../sim/entities';
import { getFaction } from '../sim/factions';
import { WENDING_FLOOD, handOver, when, type Features } from './features';
import { allowOf, centerOf, type MissionDef, type Run, type Side, type Stealth } from './mission';
import type { Cond, MissionId } from './story';

type P = [number, number];
export interface ScriptCtx { size: number; at(name: string): P; pid(side: number): number; matching(re: RegExp): P[] }
export interface DesignBeat {
  features?(k: ScriptCtx): Features; others?(o: Side[], k: ScriptCtx): void; setup?(r: Run, k: ScriptCtx): void; tick?(r: Run, k: ScriptCtx): void;
  daynight?: MissionDef['daynight']; stealth?(k: ScriptCtx): Stealth; patrols?(k: ScriptCtx): Record<string, P[]>; lose?(r: Run, k: ScriptCtx): string | undefined;
}

export const holds = (when: Cond[] | undefined, flags: string[], pick?: string) =>
  (when ?? []).every((c) => { const neg = c[0] === '!', k = neg ? c.slice(1) : c, v = k.startsWith('pick:') ? k.slice(5) === pick : flags.includes(k); return neg ? !v : v; });
export const runHolds = (r: Run, when?: Cond[]) => holds(when, [...r.camp.flags, ...r.s.earned], r.p.faction);

const fort = (r: Run, pid: number, pts: P[], tag: string, type?: BuildingType) => pts.forEach((p) => r.place(type ?? getFaction(r.w.players[pid].faction).defense, pid, ...p, tag));
const towards = (r: Run, pid: number, comp: Partial<Record<UnitKind, number>>, from: P, to: P) => r.wave(pid, comp, from, to);
const holdAtPost = (r: Run, tag: string) => { for (const u of r.live(tag) as Unit[]) if (u.deployT < 0) u.deployT = 0; };
const garrison = (r: Run, pid: number, bs: (Building | null)[], n: number) => { for (const b of bs) if (b) for (const u of r.spawn('squad', pid, b.cx, b.cz, n)) r.w.enterGarrison(u, b); };
const gaoHoldsDam = (r: Run, k: ScriptCtx) => {
  const g = k.pid(1), c = k.at('control');
  r.spawn('tank', g, ...k.at('gaoFort'), 3); r.spawn('squad', g, c[0] - 6, c[1], 4); r.spawn('rpg', g, c[0] + 8, c[1], 2);
  garrison(r, g, [-16, 16].map((dx) => r.place('bunker', g, c[0] + dx, c[1])), 2);
};
const RIVAL_WAKE_S = 200, LANTERN_CONTRACTORS_WAKE_S = 480;
const wendingWake = (gaoWake: number) => (o: Side[]) => [RIVAL_WAKE_S, gaoWake, LANTERN_CONTRACTORS_WAKE_S].forEach((t, i) => o[i] && (o[i].wake = t));
const rivalPush = (r: Run, k: ScriptCtx, from: string) => r.every('rivalPush', 150, 120, 8, (n) => towards(r, k.pid(0), { tank: 1 + (n >> 1), squad: 3 }, k.at(from), k.at('control')));
const scriptedWavesOnly = (o: Side[]) => { delete o[0].ai; Object.assign(o[1], { ai: 'hard', wake: 1e9 }); };
const stopHarvesting = (r: Run, us: Unit[]) => { for (const u of us) if (u.owner === r.me && u.order.type === 'harvest') { u.order.type = 'idle'; u.deployT = 0; } };
const placeRaiderPickets = (r: Run, k: ScriptCtx) => {
  for (const u of r.live('cell') as Unit[]) u.hp = u.maxHp *= 2;
  const f = k.pid(0);
  r.spawn('squad', f, ...k.at('wadiA'), 3); r.spawn('rpg', f, k.at('wadiA')[0] + 8, k.at('wadiA')[1], 2);
  r.spawn('squad', f, ...k.at('serai'), 4); r.spawn('rpg', f, k.at('serai')[0], k.at('serai')[1] + 8, 2);
  r.spawn('jeep', f, ...k.at('wadiB'), 2); r.spawn('squad', f, k.at('wadiB')[0] + 8, k.at('wadiB')[1], 3); r.spawn('rpg', f, k.at('wadiB')[0], k.at('wadiB')[1] + 8, 2);
};
const placeGunTowers = (r: Run, k: ScriptCtx) => {
  const g = k.pid(1);
  fort(r, g, ['t1', 't2', 't3'].map(k.at), 'towers', 'emplacement');
  garrison(r, g, ['t1', 't2', 't3'].map((t) => r.place('bunker', g, k.at(t)[0] - 10, k.at(t)[1] + 8)), 2);
  gaoHoldsDam(r, k);
  for (const b of r.live('towers') as Building[]) { b.maxBlockHp *= 1.6; b.hp.fill(b.maxBlockHp); }
  if (runHolds(r, ['fordsMarked'])) r.flags.floodK = 0.5;
};
const riverRoute = (cz: number) => (cz < 115 ? 0 : cz > 200 ? 2 : 1);
const ARMORED_CAR_HP = 900;
const stopAiPlanning = (r: Run, pid: number) => { const ai = r.w.ais.find((a) => (a as { pid?: number }).pid === pid && 'acc' in a) as { acc: number } | undefined; if (ai) ai.acc = -1e6; };
const shellHill = (r: Run, k: ScriptCtx, shooter: number, n: number) => {
  const [x, z] = k.at('hq');
  for (let i = 0; i < 2; i++) { const a = n * 2.4 + i * 3.1, d = 14 + ((n + i) % 4) * 7; r.w.schedule(1.5 + i * 0.7, { k: 'shell', x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, dmg: 45, splash: 5, w: 'shell', pid: shooter }); }
  r.w.emit({ t: 'incoming', x, z, r: 30, d: 1.5, owner: shooter }); if (!n) r.say('Rocket artillery on the east bank is shelling the hill! Silence the guns on the rise.');
};
const barricadeLab = (r: Run, k: ScriptCtx) => {
  const pt = r.point(...k.at('lab'));
  Object.assign(pt, { owner: r.team, ownerPlayer: r.me, capTeam: r.team, prog: 1 }); r.spawn('squad', r.me, ...k.at('lab'), 3); r.wake(k.pid(0));
  r.cam(...k.at('lab'), 'Dr. Bao is free and his crew has barricaded the lab. Hold it!');
};
const alarmAtSeaGate = (r: Run, k: ScriptCtx) => { const c = centerOf(r.live('team') as Unit[], k.at('seaGate')); r.w.orderMove(r.live('cliff') as Unit[], ...c, true); towards(r, k.pid(0), { squad: 2 }, k.at('keep'), c); };

export const DESIGN_BEATS: Partial<Record<MissionId, DesignBeat>> = {
  chn3: {
    others: scriptedWavesOnly,
    features: (k) => ({ flips: [{ on: 'objective:0:done', pid: k.pid(1), team: 1, wake: true, text: 'Gao\'s loyalists have turned their guns on us!' }], handover: [{ on: 'objective:0:done', tag: 'cell', to: k.pid(1) }] }),
    setup: placeRaiderPickets,
    tick(r, k) {
      const f = k.pid(0);
      stopHarvesting(r, [...r.live('convoy'), ...r.live('cell')] as Unit[]);
      r.once('auntie', (r.live('convoy') as Unit[]).some((u) => Math.hypot(u.x - k.at('way1')[0], u.z - k.at('way1')[1]) < 20), () => towards(r, f, { jeep: 2, squad: 3 }, k.at('auntieCamp'), k.at('wadiA')));
      r.every('raid', 60, 90, 5, (n) => towards(r, f, { squad: 2 + n, rpg: 1 + (n >> 1), jeep: n > 1 ? 1 : 0 }, k.at('auntieCamp'), centerOf(r.live('convoy') as Unit[], k.at('serai'))));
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
      holdAtPost(r, 'officers'); if (!r.flags['esc:transport']) holdAtPost(r, 'transport');
      r.once('wakeEarly', r.live('officers').length < r.total('officers'), () => r.wake(k.pid(0)));
    },
  },
  mec3: {
    features: (k) => ({ weather: [{ every: 240, dur: 30, vision: 0.4, key: 'storm', text: 'Sandstorm! Visibility is dropping.' }], caravans: [{ tag: 'caravan', stops: ['oasisN', 'oasisE', 'oasisS', 'oasisW'].map(k.at), every: 90, bonus: 250 }] }),
    setup: (r, k) => fort(r, k.pid(0), [k.at('tollFort'), [k.at('tollFort')[0] + 12, k.at('tollFort')[1] + 6]], 'toll'),
    tick: (r, k) => r.every('raid', 180, 120, 10, (n) => { const m = r.w.buildings.find((b) => b.owner === r.me && b.type === 'market' && !b.dead); towards(r, k.pid(0), { jeep: 2 + (n >> 1), squad: 2 + (n >> 1), rpg: n > 2 ? 2 : 0, tank: n > 5 ? 1 : 0 }, k.at('lanternHq'), m ? [m.cx, m.cz] : centerOf(r.live('caravan') as Unit[], k.at('hq'))); }),
  },
  usa4: {
    others: wendingWake(300),
    features: () => ({ flood: WENDING_FLOOD }),
    setup(r, k) {
      const g = k.pid(1), nests = ['aa1', 'aa2', 'aa3'].map(k.at); fort(r, g, nests, 'aa', 'flak'); gaoHoldsDam(r, k);
      for (const [x, z] of nests) { r.place('flak', g, x + 10, z + 6); garrison(r, g, [r.place('bunker', g, x - 8, z + 10)], 2); }
      if (runHolds(r, ['haloRescued'])) r.spawn('heli', r.me, ...k.at('westHq'), 2, 'halo');
    },
    tick(r, k) {
      rivalPush(r, k, 'eastHq');
      r.once('lz', r.st[1] === 'done', () => {
        const lz = k.at('lz'); r.tag('hero', r.drop(HERO.aegis, 1, ...lz)); r.drop('tank', 3, ...lz); r.drop('builder', 1, ...lz);
      });
      // w.allowed is not saved, so base building is reopened every step.
      if (r.flags.lz && !r.w.allowed?.units?.length) r.w.allowed = { pid: r.me, ...allowOf(r.m.id, true) };
      r.once('rival', r.units(k.pid(0)).some((u) => r.w.visible(r.team, u.x, u.z)), () => {});
    },
  },
  chn4: {
    others: wendingWake(60),
    features: (k) => ({ flood: WENDING_FLOOD, escapes: [{ tag: 'bao', on: 'event:baoTaken', to: [k.at('riverbed')[0], k.size - 3] }] }),
    setup: placeGunTowers,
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
    stealth: (k) => ({ watchers: ['guard'], range: 26, cone: 70, towers: ['spot'], towerRange: 36, active: (r) => r.st[0] !== 'done', onAlarm(r) { towards(r, k.pid(0), { squad: 4 }, k.at('gate'), centerOf(r.live('cmdo') as Unit[], k.at('prison'))); r.wake(k.pid(0)); } }),
    others: (o) => { o[0].wake = 600; },
    setup(r, k) { r.spawn('squad', k.pid(0), ...k.at('prison'), 3, 'guard'); fort(r, k.pid(0), [[k.at('prison')[0] + 14, k.at('prison')[1] - 10]], 'spot', 'tower'); },
    tick(r, k) {
      r.once('labTaken', r.st[0] === 'done', () => barricadeLab(r, k));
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
      for (const t of r.w.buildings.filter((b) => b.owner === r.me && b.type === getFaction(r.p.faction).defense)) r.tag(`line${riverRoute(t.cz)}`, [t]);
    },
    tick(r, k) {
      const v = k.pid(0), routes = ['ford', 'bridge', 'ridge'];
      if (r.st[0] === 'active') r.every('wave', 75, 75, 7, (n) => { const [x, z] = k.at(routes[n % 3]); towards(r, v, { tank: n > 2 ? 1 + (n >> 2) : 0, squad: 2 + (n >> 1), rpg: 1 }, [x + 45, z], k.at(`gen${n % 3 + 1}`)); r.say(`Voss is coming over the ${routes[n % 3]}!`); });
      if (r.st[0] === 'active' && runHolds(r, ['defectorSafe'])) r.every('ping', 40, 75, 8, (n) => r.w.addMarker(r.me, 'defend', ...k.at(routes[n % 3])));
      r.every('arty', 240, 20, 18, (n) => { if (r.live('arty').length && r.st[0] === 'active') shellHill(r, k, v, n); });
      const down = [0, 1, 2].filter((i) => r.flags[`pw:gen${i}`]).length; if (down > (r.flags.gensDown ?? 0)) { r.flags.gensDown = down; r.fire('event:gen'); }
      r.once('dawnHalo', r.st[0] === 'done' && runHolds(r, ['haloRescued']), () => r.drop('heli', 2, ...k.at('hq'), 'halo'));
      r.once('turtle', r.st[0] === 'done', () => r.w.orderMove(r.units(v), ...k.at('vossCamp'), true));
      if (r.st[0] === 'done') stopAiPlanning(r, v);
      r.once('voss', r.st[2] === 'done', () => { const us = r.spawn('jeep', r.foes[0], ...k.at('vossCamp'), 1, 'voss'); for (const u of us) u.hp = u.maxHp = ARMORED_CAR_HP; r.w.orderMove(us, k.size - 4, k.at('vossCamp')[1]); r.say('Voss is running for the east road. Disable his jeep and take him alive!'); });
    },
  },
  mec5: {
    features: (k) => ({ escapes: [{ tag: 'yacht', on: ['objective:4:reveal', 120], to: [k.size - 3, k.at('pier')[1]], key: 'yacht', text: 'The Lantern\'s yacht is leaving the pier!' }] }),
    patrols: (k) => ({ cliff: [k.at('cliffPath'), [k.at('seaGate')[0] - 40, k.at('cliffPath')[1] - 20], k.at('seaGate')] }),
    stealth: (k) => ({ watchers: ['cliff'], range: 28, cone: 70, towers: ['spot'], towerRange: 38, active: (r) => r.st[2] !== 'done', onAlarm: (r) => alarmAtSeaGate(r, k) }),
    setup(r, k) {
      const f = k.pid(0); r.tag('team', [...r.live('su'), ...r.live('hero')]);
      r.spawn('squad', f, ...k.at('cliffPath'), 1, 'cliff'); r.place('warehouse', f, ...k.at('seaGate'), 'gatectl'); fort(r, f, [k.at('lighthouse')], 'spot', 'tower');
      fort(r, f, ['bat1', 'bat2', 'bat3'].map(k.at), 'battery'); r.spawn('jeep', f, ...k.at('pier'), 1, 'yacht');
    },
    lose: (r) => (r.st[2] !== 'done' && r.total('team') && !r.live('team').length ? 'Phantom and Su were lost.' : undefined),
    tick(r, k) {
      r.charges('gatectl', 'team'); if (!r.flags['esc:yacht']) holdAtPost(r, 'yacht');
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
