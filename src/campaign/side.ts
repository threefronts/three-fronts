import { isHero, type UnitKind } from '../sim/config';
import { Building, type Unit } from '../sim/entities';
import { getFaction } from '../sim/factions';
import type { CampCtx } from './difficulty';
import {
  allyStands, built, builtAll, capture, destroy, escort, hold, hqDown, losses, noAlarm, protect, reach, sabotage, survive, timed, within,
  type Goal, type MissionDef, type Pred, type Run, type Status,
} from './mission';
import { holdNear } from './features2';
import { MISSIONS } from './missions';
import { SIDE_MISSIONS, STORY, type At, type Effects, type ObjectiveSpec, type Pt, type SideId, type SideMission } from './story';

export type SideResult = 'won' | 'lost';

// Place names resolve against the story places of the main mission that owns the map, so side missions reuse them.
const placesOf = (map: string) => STORY.missions.find((s) => s.id === MISSIONS.find((m) => m.map === map)?.id)?.places ?? {};
export const where = (r: Run, at: At): Pt => {
  if (typeof at !== 'string') return at;
  const p = placesOf(r.m.map)[at]; if (p) return p;
  return at === 'hq' ? [r.p.baseX, r.p.baseZ] : [r.w.size / 2, r.w.size / 2];
};
const done = (ok: boolean): Status | undefined => (ok ? 'done' : undefined);
const near = (us: (Unit | Building)[], [x, z]: Pt, rad: number) => (us as Unit[]).filter((u) => Math.hypot(u.x - x, u.z - z) < rad);

export const reachAll = (pts: Pt[], rad = 14): Pred => ({
  test: (r) => { pts.forEach((p, i) => { if (!(r.mem & (1 << i)) && near(r.units(), p, rad).length) { r.mem |= 1 << i; r.say(`Marked ${pts.filter((_, j) => r.mem & (1 << j)).length}/${pts.length}.`); } }); return done(r.mem === (1 << pts.length) - 1); },
  prog: (r) => `${pts.filter((_, i) => r.mem & (1 << i)).length}/${pts.length}`,
});
export const escortN = (tag: string, x: number, z: number, rad: number, n: number): Pred => ({
  test: (r) => (near(r.live(tag), [x, z], rad).length >= n ? 'done' : r.total(tag) && r.live(tag).length < n ? 'failed' : undefined),
  prog: (r) => `${near(r.live(tag), [x, z], rad).length}/${n}`,
});
export const intercept = (tag: string, x: number, z: number, rad: number): Pred => ({
  test: (r) => (r.total(tag) && !r.live(tag).length ? 'done' : near(r.live(tag), [x, z], rad).length ? 'failed' : undefined),
  prog: (r) => { const u = r.live(tag)[0] as Unit | undefined; return u ? `${Math.round(Math.hypot(u.x - x, u.z - z))}m to go` : ''; },
});
// Charges are spots, not entities: a team member standing on one for `secs` soaks it.
export const defuse = (spots: Pt[], team: string, secs = 4): Pred => ({
  test: (r) => {
    spots.forEach((p, i) => { if (r.mem & (1 << i)) return; const k = `df${i}`; r.flags[k] = near(r.live(team), p, 5).length ? (r.flags[k] ?? 0) + r.dt : 0; if (r.flags[k] >= secs) { r.mem |= 1 << i; r.unmark(p); r.say('Charge soaked.'); } });
    return r.mem === (1 << spots.length) - 1 ? 'done' : r.total(team) && !r.live(team).length ? 'failed' : undefined;
  },
  prog: (r) => `${spots.filter((_, i) => r.mem & (1 << i)).length}/${spots.length}`,
});
export const holdArea = (x: number, z: number, rad: number, secs: number): Pred => ({
  test: (r) => { if (near(r.units(), [x, z], rad).length) r.mem += r.dt; return done(r.mem >= secs); },
  prog: (r) => `${Math.max(0, Math.ceil(secs - r.mem))}s`,
});
const spotsOf = (at: Pt): Pt[] => [-10, 0, 10].map((d) => [at[0], at[1] + d]);

const N = (v: unknown) => v as number, S = (v: unknown) => v as string;
function predOf(o: ObjectiveSpec): Pred {
  const a = o.args;
  switch (o.pred) {
    case 'reach': return reach(N(a[0]), N(a[1]), N(a[2] ?? 14), a[3] as string | undefined);
    case 'reachAll': return reachAll(a[0] as Pt[]);
    case 'destroy': return destroy(S(a[0]), a[1] as number | undefined);
    case 'capture': return capture(N(a[0]), N(a[1]));
    case 'hold': return hold(N(a[0]), N(a[1]), N(a[2]));
    case 'escort': return escort(S(a[0]), N(a[1]), N(a[2]), N(a[3] ?? 14));
    case 'escortN': return escortN(S(a[0]), N(a[1]), N(a[2]), N(a[3]), N(a[4]));
    case 'sabotage': return sabotage(S(a[0]), S(a[1]));
    case 'defuse': return defuse(spotsOf(o.at ?? [0, 0]), S(a[1]));
    case 'intercept': return intercept(S(a[0]), N(a[1]), N(a[2]), N(a[3]));
    case 'protect': return protect(S(a[0]));
    case 'within': return within(N(a[0]));
    case 'losses': return losses(N(a[0]));
    case 'noAlarm': return noAlarm();
    case 'survive': return survive(N(a[0]));
    case 'built': return built(a[0] as never, a[1] as number | undefined);
    case 'builtAll': return builtAll(a[0] as never);
    case 'hqDown': return hqDown();
    case 'allyStands': return allyStands();
    case 'custom': if (a[0] === 'holdArea') return holdArea(N(a[1]), N(a[2]), N(a[3]), N(a[4])); if (a[0] === 'stealCodes') return holdNear(S(a[1]), N(a[2]), 6, 'team');
  }
  return { test: () => undefined };
}
export const goalOf = (o: ObjectiveSpec): Goal => {
  const p = predOf(o);
  return { tier: o.tier, text: o.text, at: o.at, after: o.after, ...(o.limit ? timed(o.limit, p) : p) };
};
export const goalsOf = (m: MissionDef, camp: CampCtx) => [...m.goals(), ...(camp.fx.extraObjective ? [goalOf(camp.fx.extraObjective)] : [])];

const ENEMY: Record<string, string> = { aegis: 'US Forces', dominion: 'PLA Garrison', militia: 'Coalition Raiders' };
// World-map label layout (shared with briefing.ts): a neighbour just to the right on about the same line pushes a mission label left.
export const labelW = (m: MissionDef) => m.name.length * 6.3 + 30;
export const labelLeft = (m: MissionDef) => m.location.x > 760 || MISSIONS.some((o) => o.location.x > m.location.x && o.location.x - m.location.x < labelW(m) + 20 && Math.abs(o.location.y - m.location.y) < 22);
const box = (x: number, y: number, w: number, left: boolean) => [left ? x - 13 - w : x - 12, left ? x + 12 : x + 13 + w, y - 12, y + 12];
const hit = (a: number[], b: number[]) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
export const sideLabelW = (name: string) => (name.length + 5) * 6.6 + 12;
// Side markers take the first slot above/below their next mission that clears every mission marker+label and every side marker that can be on offer at the same time.
let spots: Record<string, { x: number; y: number }> | undefined;
const spotOf = (id: string) => (spots ??= (() => {
  const ix = (id: string) => MISSIONS.findIndex((m) => m.id === id), win = (sm: SideMission) => [Math.max(...[sm.after].flat().map(ix)), ix(sm.next)];
  const fixed = MISSIONS.map((m) => box(m.location.x, m.location.y, labelW(m), labelLeft(m))), placed: [SideMission, number[]][] = [], out: Record<string, { x: number; y: number }> = {};
  for (const sm of SIDE_MISSIONS) {
    const { x, y } = MISSIONS.find((m) => m.id === sm.next)?.location ?? { x: 500, y: 250 }, w = sideLabelW(sm.name), [a, b] = win(sm);
    const taken = [...fixed, ...placed.filter(([o]) => { const [c, d] = win(o); return a < d && c < b; }).map(([, bx]) => bx)];
    const [cx, cy] = [-30, 30, -54, 54, -78, 78, -102, 102].map((dy) => [x, y + dy]).find(([px, py]) => !taken.some((t) => hit(box(px, py, w, false), t))) ?? [x, y + 30];
    placed.push([sm, box(cx, cy, w, false)]); out[sm.id] = { x: cx, y: cy };
  }
  return out;
})())[id];
const sideDef = (sm: SideMission): MissionDef => {
  const fac = sm.faction === 'pick' ? 'aegis' : sm.faction, next = MISSIONS.find((m) => m.id === sm.next);
  return {
    id: sm.id, name: sm.name, kind: sm.kind, faction: fac, sub: sm.sub || getFaction(fac).subs[0].id, map: sm.map, seed: sm.seed, daynight: sm.daynight, money: sm.money, base: false,
    date: next?.date ?? '', location: { ...spotOf(sm.id), label: next?.location.label ?? '' },
    brief: sm.brief, unlock: {}, next: sm.next, campaign: next?.campaign,
    others: [{ name: ENEMY[sm.enemy.faction] ?? 'Enemy', faction: sm.enemy.faction, sub: sm.enemy.sub, ai: sm.enemy.ai }],
    patrols: sm.enemy.patrols,
    features: { ...sm.features, play: { rect: sm.bounds, grow: sm.grow } },
    stealth: sm.stealth && {
      ...sm.stealth,
      onAlarm(r) {
        const us = r.live('team') as Unit[], c: Pt = us.length ? [us.reduce((s, u) => s + u.x, 0) / us.length, us.reduce((s, u) => s + u.z, 0) / us.length] : [r.p.baseX, r.p.baseZ];
        for (const t of sm.stealth!.watchers) r.w.orderMove(r.live(t) as Unit[], ...c, true);
        r.say('They know we are here!');
      },
    },
    goals: () => sm.objectives.map(goalOf),
    setup(r) {
      const f = r.foes[0];
      r.remove(r.units()); r.remove(r.units(f).filter((u) => u.kind === 'builder'));
      for (const s of sm.start) { const us = r.spawn(s.kind, r.me, ...where(r, s.at), s.n, s.tag ?? 'team'); if (sm.hero && isHero(s.kind)) r.tag('hero', us); }
      for (const u of sm.enemy.units) r.spawn(u.kind, f, ...where(r, u.at), u.n, u.tag);
      for (const b of sm.enemy.buildings) r.place(b.type, f, ...where(r, b.at), b.tag);
      for (const o of sm.objectives) if (o.pred === 'defuse') for (const p of spotsOf(o.at ?? [0, 0])) r.mark(...p, 'defend');
      SCRIPTS[sm.id]?.setup?.(r);
    },
    tick(r) {
      const f = r.foes[0];
      sm.enemy.waves?.forEach((wv, i) => r.once(`wave${i}`, r.w.time >= wv.at, () => { r.wave(f, Object.fromEntries(wv.units.map((u) => [u.kind, u.n])), wv.from, where(r, wv.to)); r.say('Enemy reinforcements are moving in!'); }));
      sm.enemy.orders?.forEach((o, i) => r.once(`order${i}`, r.w.time >= o.at, () => r.w.orderMove(r.live(o.tag) as Unit[], ...where(r, o.to))));
      SCRIPTS[sm.id]?.tick?.(r);
    },
    // Builders alone cannot finish any side op, so losing every fighter ends it instead of soft-locking.
    lose: (r) => (r.total('team') && !(r.live('team') as Unit[]).some((u) => u.kind !== 'builder') ? 'Your team was lost.' : undefined),
  };
};
// The few beats the declarative spec cannot express.
const SCRIPTS: Partial<Record<SideId, { setup?(r: Run): void; tick?(r: Run): void }>> = {
  sm_littlehawk: { tick: (r) => r.once('scouts', r.total('guard') > 0 && !r.live('guard').length, () => { r.spawn('squad', r.me, 66, 56, 3, 'scouts'); r.say('Rafi\'s scouts are free. Lead them out.'); }) },
  // The defector is hiding: nobody can hurt him until the team reaches him.
  sm_witness: { setup: (r) => { for (const u of r.live('vip') as Unit[]) u.inv = true; }, tick: (r) => r.once('found', r.st[0] === 'done', () => { for (const u of r.live('vip') as Unit[]) u.inv = false; }) },
};
let defs: MissionDef[] | undefined;
export const sideDefs = () => (defs ??= SIDE_MISSIONS.map(sideDef));
export const isSide = (id: string) => id.startsWith('sm_');

// Every side mission feeding `next`: won → onSuccess, lost → onFail, never played → onSkip.
export function sideEffects(next: string, results: Record<string, SideResult>): { fx: Effects; lines: string[] } {
  const fx: Effects = {}, lines: string[] = [];
  for (const sm of SIDE_MISSIONS.filter((s) => s.next === next)) {
    const res = results[sm.id], e = res === 'won' ? sm.onSuccess : res === 'lost' ? sm.onFail : sm.onSkip, l = sm.consequence[res === 'won' ? 'success' : res === 'lost' ? 'fail' : 'skip'];
    if (l) lines.push(l);
    for (const [k, v] of Object.entries(e) as [keyof Effects, unknown][]) {
      const cur = fx[k] as unknown;
      (fx as Record<string, unknown>)[k] = Array.isArray(v) ? [...((cur as unknown[]) ?? []), ...v] : typeof v === 'number' ? (k === 'alertTolerance' ? ((cur as number) ?? 1) * v : ((cur as number) ?? 0) + v) : v;
    }
  }
  return { fx, lines };
}
export const offeredSides = (done: string[]) => sideDefs().filter((d) => { const sm = SIDE_MISSIONS.find((s) => s.id === d.id)!; return [sm.after].flat().every((a) => done.includes(a)) && !done.includes(sm.next) && MISSIONS.some((m) => m.id === sm.next); });

export function applyEffects(r: Run) {
  const fx = r.fx, w = r.w, f = r.foes[0];
  for (const u of fx.bonusUnits ?? []) r.spawn(u.kind, r.me, ...where(r, u.at), u.n, u.tag);
  for (const b of fx.bonusBuildings ?? []) r.place(b.type, r.me, ...where(r, b.at), b.tag);
  for (const u of f === undefined ? [] : fx.enemyExtra ?? []) r.spawn(u.kind, f, ...where(r, u.at), u.n, u.tag);
  for (const pen of fx.enemyStartPenalty ?? []) {
    const xs = pen.tag ? r.live(pen.tag) : r.foes.flatMap((p) => r.units(p, pen.kind ? [pen.kind] : undefined));
    if (pen.hp !== undefined) for (const x of xs) { if (x instanceof Building) { for (let k = 0; k < x.hp.length; k++) x.hp[k] *= pen.hp; x.dirty = true; } else x.hp *= pen.hp; }
    if (pen.n) r.remove((xs.filter((x) => !(x instanceof Building)) as Unit[]).slice(0, pen.n));
  }
  for (const m of fx.enemyMoney ?? []) { const p = w.players[m.side + 1]; if (p) p.money = Math.max(0, p.money + m.delta); }
  if (fx.enemyAlertStart) for (const p of r.foes) r.wake(p);
  for (const a of fx.revealArea ?? []) { const [x, z] = typeof a === 'string' ? where(r, a) : a.at, rad = typeof a === 'string' ? 40 : a.r; w.reveals.push({ team: r.team, x, z, r: rad, until: w.time + 25 }); }
  if (fx.extraUnlock && w.allowed) for (const [k, v] of Object.entries(fx.extraUnlock) as [keyof typeof fx.extraUnlock, string[]][]) w.allowed[k] = [...new Set([...(w.allowed[k] ?? []), ...v])];
  for (const u of r.units().filter((u) => isHero(u.kind))) for (let k = 0; k < (fx.heroStartRank ?? 0); k++) { u.rank++; u.maxHp *= 1 + w.cfg.vet.hp; u.hp = u.maxHp; }
  for (const [x, z] of fx.pointOwned ?? []) { const p = r.point(x, z); if (p) { p.owner = r.team; p.ownerPlayer = r.me; p.capTeam = r.team; p.prog = 1; } }
  for (const g of fx.objectiveSkipped ?? []) { const i = typeof g === 'number' ? g : r.goals.findIndex((x) => x.id === g); if (i >= 0) { r.s.st[i] = 'done'; r.s.rev[i] = 0; } }
}

// Timed carry-over: supply drops and allied reinforcements arrive on the mission clock.
export function effectsTick(r: Run) {
  const fx = r.fx, sd = fx.supplyDrop;
  if (sd) r.once('fxDrop', r.w.time >= sd.at, () => { const [x, z] = where(r, sd.where); r.p.money += sd.money ?? 0; for (const u of sd.units ?? []) r.drop(u.kind as UnitKind, u.n, x, z); r.say(`Supply drop${sd.money ? `: +$${sd.money}` : ''}.`); });
  (fx.allyHelp ?? []).forEach((h, i) => r.once(`fxHelp${i}`, r.w.time >= h.at, () => { r.w.orderMove(r.spawn(h.kind, r.me, ...where(r, h.from), h.n), ...where(r, h.to)); r.say('Reinforcements have arrived.'); }));
}
