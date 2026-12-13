import { HERO } from '../sim/config';
import { getFaction } from '../sim/factions';
import { MAPS, getMap } from '../sim/maps';
import { NORMAL, type CampCtx } from './difficulty';
import { DESIGN_BEATS, holds, runHolds, type ScriptCtx } from './designScripts';
import { captureUnit, delivered, earn, floodLosses, holdNear, keepAtLeast, ownIn, race, restraint, trainStopped } from './objectives';
import { fmt, hqDown, reach, timed, type Goal, type MissionDef, type Pred, type Run, type Side } from './mission';
import { goalOf, holdArea } from './side';
import { ORDER, STORY, type At, type MissionDesign, type MissionId, type ObjectiveSpec, type StoryMission } from './story';

type P = [number, number];
const N = (v: unknown) => v as number;
export const pickOf = (camp: CampCtx) => camp.flags.find((f) => f.startsWith('pick:'))?.slice(5);
const fallbackMapFor = (slotCount: number) => (slotCount <= 4 ? 'm_quarter' : 'dunes');
const mapOr = (id: string, slotCount: number) => (MAPS.some((m) => m.id === id) ? id : fallbackMapFor(slotCount));
const story = (id: string) => STORY.missions.find((s) => s.id === id) as StoryMission & { design: MissionDesign };
const nearestFoe = (r: Run, [x, z]: P) => r.foes.slice().sort((a, b) => { const p = r.w.players[a], q = r.w.players[b]; return Math.hypot(p.baseX - x, p.baseZ - z) - Math.hypot(q.baseX - x, q.baseZ - z); })[0];
const where = (r: Run, k: ScriptCtx, at: At): P => (typeof at !== 'string' ? at : at === 'beach' ? [r.p.baseX, r.p.baseZ] : k.at(at));
const labHold = ([x, z]: P, secs: number): Pred => ({
  test: (r) => { const pt = r.point(x, z); return pt && pt.owner >= 0 && pt.owner !== r.team ? 'failed' : r.w.time - r.t0 >= secs ? 'done' : undefined; },
  prog: (r) => fmt(secs - (r.w.time - r.t0)),
});
const CUSTOM: Record<string, (a: unknown[], k: ScriptCtx) => Pred> = {
  marketsAtOases: ([n], k) => ownIn(k.matching(/^oasis/), 30, N(n)),
  caravans: ([n]) => delivered('caravan', N(n)),
  trainStopped: () => trainStopped('train'),
  freeSu: () => holdNear('prison', 3),
  tracker: () => holdNear('vault', 4, 6, 'hero'),
  floodLosses: ([n]) => floodLosses(N(n)),
  genAlive: ([n]) => keepAtLeast('gen', N(n)),
  captureVoss: () => captureUnit('voss'),
  freeBao: (_, k) => reach(...k.at('prison'), 12, 'cmdo'),
  labHold: ([s], k) => labHold(k.at('lab'), N(s)),
  beacon: ([s], k) => holdArea(...k.at('lighthouse'), 10, N(s)),
  beachhead: () => ({ test: (r) => holdArea(r.p.baseX, r.p.baseZ, 40, 45).test(r), prog: (r) => `${Math.max(0, Math.ceil(45 - r.mem))}s` }),
};
function predD(o: ObjectiveSpec, k: ScriptCtx): Pred | undefined {
  const a = o.args;
  switch (o.pred) {
    case 'earn': return earn(N(a[0]));
    case 'race': return race(N(a[0]), N(a[1]), k.pid(N(a[2])));
    case 'restraint': return restraint(N(a[0]), k.pid(N(a[1])));
    case 'hqDown': return o.at ? hqDown((r) => [nearestFoe(r, o.at!)]) : undefined;
    case 'custom': return CUSTOM[a[0] as string]?.(a.slice(1), k);
  }
}
export function goalD(o: ObjectiveSpec, k: ScriptCtx): Goal {
  const p = predD(o, k), g: Goal = p ? { tier: o.tier, text: o.text, at: o.at, after: o.after, hidden: o.hidden, ...(o.limit ? timed(o.limit, p) : p) } : goalOf(o);
  return o.when ? { ...g, hidden: true, reveal: (r) => runHolds(r, o.when) } : g;
}

const STABLE_GOAL_IDS: Partial<Record<MissionId, string[]>> = {
  chn3: ['gate', 'waystations', 'breakout', 'hero', 'convoy'], usa3: ['officers', 'tower', 'airfield', 'hero', 'restraint'], mec3: ['markets', 'guestList', 'tollFort', 'caravans', 'fast'],
  usa4: ['aa', 'lz', 'control', 'halo', 'hero', 'holdFire'], chn4: ['towers', 'abutment', 'control', 'artillery', 'hero', 'dryFeet'], mec4: ['train', 'su', 'tracker', 'hero', 'escorts'],
  chn5: ['bao', 'lab', 'gaoHq', 'hero', 'armory', 'dawn'], usa5: ['night', 'generators', 'camp', 'voss', 'halo', 'hero', 'allGens'], mec5: ['seaGate', 'gate', 'beacon', 'batteries', 'fortress', 'hero', 'ghost'],
  red1: ['beachhead', 'batteries', 'vault', 'holdVault', 'keep', 'allies', 'fast'],
};

export function missionFromDesign(id: MissionId, camp: CampCtx = NORMAL): MissionDef {
  const sm = story(id), d = sm.design, beat = DESIGN_BEATS[id] ?? {}, fac = d.faction === 'pick' ? pickOf(camp) ?? 'aegis' : d.faction;
  const others: Side[] = d.others.filter((o) => holds(o.when, camp.flags, fac)).map(({ when: _w, ...o }) => ({ ...o }));
  const mapId = typeof d.map === 'string' ? d.map : d.map.id, map = mapOr(mapId, others.length + 1), size = getMap(map).size;
  const places = sm.places, mid: P = [size / 2, size / 2];
  const k: ScriptCtx = {
    size, at: (n) => places[n] ?? mid, matching: (re) => Object.entries(places).filter(([n]) => re.test(n)).map(([, p]) => p),
    pid: (i) => others.findIndex((o) => o.name === d.others[i]?.name) + 1,
  };
  beat.others?.(others, k);
  const slot = typeof d.startSlot === 'object' ? d.startSlot[fac as keyof typeof d.startSlot] : d.startSlot;
  return {
    id, name: d.name, kind: d.kind, faction: fac, sub: d.sub || getFaction(fac).subs[0].id, map, seed: d.seed, daynight: beat.daynight ?? d.daynight, money: d.money,
    date: d.date, location: d.location, brief: d.brief, unlock: d.unlock, base: d.base, others, slot, campaign: sm.campaign, pickFaction: d.faction === 'pick' || undefined,
    features: beat.features?.(k), stealth: beat.stealth?.(k), patrols: beat.patrols?.(k),
    goals: () => d.objectives.map((o, i) => ({ id: STABLE_GOAL_IDS[id]?.[i], ...goalD(o, k) })),
    setup(r) {
      r.remove(r.units());
      for (const b of d.start.buildings) r.place(b.type, r.me, ...where(r, k, b.at), b.tag);
      for (const u of d.start.units) r.spawn(u.kind, r.me, ...where(r, k, u.at), u.n, u.tag);
      if (d.start.hero) r.spawn(HERO[fac], r.me, ...where(r, k, d.start.units[0]?.at ?? 'hq'), 1, 'hero');
      beat.setup?.(r, k);
    },
    tick: beat.tick && ((r) => beat.tick!(r, k)),
    lose: beat.lose ? (r) => beat.lose!(r, k) : d.base ? undefined : (r) => (r.units().length || r.w.time < 5 ? undefined : 'Your force was wiped out.'),
  };
}

let defs: MissionDef[] | undefined;
export const designDefs = () => (defs ??= ORDER.filter((id) => story(id)?.design).map((id) => ({ ...missionFromDesign(id), forCamp: (c: CampCtx) => missionFromDesign(id, c) })));
