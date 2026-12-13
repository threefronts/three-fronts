import { installAI } from '../ai/brain';
import { cloneBalance, isInf, type Balance, type BuildingType, type Difficulty, type UnitKind } from '../sim/config';
import { getFaction } from '../sim/factions';
import { checkPlacement } from '../sim/placement';
import { Building, type CapturePoint, type Unit } from '../sim/entities';
import { World, type PlayerSpec, type Ticker } from '../sim/world';
import { dayNightCycle, type DayMode } from '../ui/settings';
import type { Allow } from './allow';
import { applyDifficulty, diffOf, NORMAL, type CampCtx } from './difficulty';
import { blow } from './maps';
import { MISSIONS } from './missions';
import { featuresEnv, featuresFrame, featuresTick, livePlaces, type Env, type Features } from './features';
import { designDefs } from './fromDesign';
import { applyEffects, effectsTick, goalsOf, sideDefs } from './side';
import { STORY } from './story';

export type Tier = 'primary' | 'secondary' | 'bonus';
export type Status = 'active' | 'done' | 'failed';
type P = [number, number];
type Test = (r: Run) => Status | undefined | void;
export interface Goal {
  id?: string; tier: Tier; text: string; test: Test; prog?: (r: Run) => string; hint?: string;
  after?: number; hidden?: boolean; reveal?: (r: Run) => boolean; at?: P; guard?: boolean;
}
export interface Side { name: string; faction: string; sub?: string; ai?: Difficulty; team?: number; money?: number; income?: number; wake?: number; slot?: number }
export interface Stealth { watchers: string[]; range: number; cone: number; towers?: string[]; towerRange?: number; active?: (r: Run) => boolean; onAlarm(r: Run): void }
export interface MissionDef {
  id: string; name: string; faction: string; sub: string; map: string; seed: number; daynight: DayMode; money: number;
  date: string; location: { x: number; y: number; label: string }; brief: string[]; kind: string;
  unlock: Allow; base?: boolean; others: Side[]; goals: () => Goal[];
  campaign?: string; next?: string;
  patrols?: Record<string, P[]>; stealth?: Stealth;
  setup?(r: Run): void; tick?(r: Run): void; lose?(r: Run): string | undefined;
  features?: Features; slot?: number; pickFaction?: boolean; forCamp?(camp: CampCtx): MissionDef;
}
export interface MissionInfo {
  id: string; name: string; t: number; goals: { id?: string; text: string; tier: Tier; st: Status; prog: string; hidden: boolean }[];
  banners: { text: string; t: number }[]; cam: { x: number; z: number; t: number } | null; alert: number; alarm: boolean;
  result?: 'won' | 'lost'; reason?: string; allow?: Allow;
  trig?: [number, string][]; flags?: Record<string, number>; earned?: string[]; camp?: CampCtx; env?: Env; places?: Record<string, P>;
}
// Everything a running mission knows lives here as plain JSON so a save game can store and restore it.
export interface RunState {
  st: Status[]; rev: number[]; mem: number[]; flags: Record<string, number>; tags: Record<string, number[]>;
  banners: { text: string; t: number }[]; cam: { x: number; z: number; t: number } | null; alert: number; acc: number;
  won: boolean; over: boolean; reason: string; kills0: number; lost0: number;
  camp: CampCtx; trig: [number, string][]; seq: number; hl: number; earned: string[];
}

export const getMission = (id: string) => MISSIONS.find((m) => m.id === id) ?? sideDefs().find((m) => m.id === id) ?? designDefs().find((m) => m.id === id);
const spec = (m: MissionDef, camp: CampCtx) => m.forCamp?.(camp) ?? m;
export const nextMission = (id: string) => { const n = getMission(id)?.next; return n ? getMission(n) : MISSIONS[MISSIONS.findIndex((m) => m.id === id) + 1]; };
const KEYS: (keyof Allow)[] = ['units', 'buildings', 'upgrades', 'powers'];
export const allowOf = (id: string, full = false): Allow => {
  const L = [...MISSIONS, ...designDefs().filter((d) => !MISSIONS.some((x) => x.id === d.id))], i = L.findIndex((m) => m.id === id), m = L[i];
  const out = Object.fromEntries(KEYS.map((k) => [k, [...new Set(L.slice(0, i + 1).flatMap((x) => x.unlock[k] ?? []))]])) as Required<Allow>;
  if (m?.base === false && !full) { out.buildings = []; out.units = []; }
  return out;
};
const FLAG_ON = (id: string) => STORY.missions.find((m) => m.id === id)?.setsFlags ?? [];

export const fmt = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
const STEP = 0.25, MARK = 900000;

export class Run implements Ticker {
  me = 0; team = 0; foes: number[]; goals: Goal[]; s: RunState; i = 0; dt = 0;
  private ents = new Map<number, Unit | Building>();
  constructor(public w: World, public m: MissionDef, camp: CampCtx = NORMAL) {
    m = this.m = spec(m, camp);
    this.team = w.players[0].team; this.foes = w.players.filter((p) => p.team !== this.team).map((p) => p.id);
    this.goals = goalsOf(m, camp);
    this.s = { st: this.goals.map(() => 'active'), rev: this.goals.map(() => -1), mem: this.goals.map(() => 0), flags: {}, tags: {}, banners: [], cam: null, alert: 0, acc: 0, won: false, over: false, reason: '', kills0: 0, lost0: 0, camp: structuredClone(camp), trig: [], seq: 0, hl: 0, earned: [] };
    w.autoWin = false; w.allowed = { pid: this.me, ...allowOf(m.id) };
    m.others.forEach((o, i) => { const p = w.players[i + 1]; if (!p) return; if (o.money !== undefined) p.money = o.money; if (o.income) p.eff.income *= o.income; });
    if (m.base === false) for (const u of this.units(this.me, ['builder'])) u.alive = false;
    applyDifficulty(this); m.setup?.(this); applyEffects(this); w.nav.rebuild();
    this.s.kills0 = this.p.kills; this.s.lost0 = this.p.lost; this.s.hl = this.p.heroLost;
    this.index(); this.reveal(true);
  }
  get camp() { return this.s.camp; }
  get fx() { return this.s.camp.fx; }
  // Deadlines of timed()/within() stretch with difficulty and side-mission carry-over.
  lim(secs: number) { return secs * diffOf(this.camp.diff).timerSlack + (this.fx.timerSlack ?? 0); }
  fire(k: string) {
    const s = this.s; s.trig.push([++s.seq, k]); if (s.trig.length > 40) s.trig.shift();
    for (const f of FLAG_ON(this.m.id)) if (f.on === k && !s.earned.includes(f.flag)) s.earned.push(f.flag);
  }
  private goalFire(i: number, st: string) { const id = this.goals[i].id; this.fire(`objective:${i}:${st}`); if (id) this.fire(`objective:${id}:${st}`); }
  get p() { return this.w.players[this.me]; }
  get st() { return this.s.st; }
  get flags() { return this.s.flags; }
  get won() { return this.s.won; }
  get over() { return this.s.over; }
  get kills() { return this.p.kills - this.s.kills0; }
  get lost() { return this.p.lost - this.s.lost0; }
  get t0() { return this.s.rev[this.i]; }
  get mem() { return this.s.mem[this.i]; }
  set mem(v: number) { this.s.mem[this.i] = v; }
  save(): RunState { return structuredClone(this.s); }
  load(s: RunState) { this.s = { ...structuredClone(s) }; this.m = spec(this.m, this.s.camp ?? NORMAL); this.s.camp ??= NORMAL; this.s.trig ??= []; this.s.seq ??= 0; this.s.hl ??= 0; this.s.earned ??= []; this.goals = goalsOf(this.m, this.s.camp); this.index(); }

  update(dt: number) {
    const s = this.s, w = this.w; if (s.over) return;
    featuresFrame(this, dt);
    if ((s.acc += dt) < STEP) return;
    this.dt = s.acc; s.acc = 0; this.index();
    if (this.p.heroLost > s.hl) { s.hl = this.p.heroLost; this.fire('event:heroLost'); }
    this.sleep(); effectsTick(this); featuresTick(this); this.m.tick?.(this); this.patrol(); this.stealth(); this.reveal(); this.eval();
    if (w.winner === -2) {
      const fail = this.goals.findIndex((g, i) => g.tier === 'primary' && s.st[i] === 'failed'), lose = this.m.lose?.(this);
      if (this.p.defeated) s.reason = 'Your headquarters was destroyed.';
      else if (lose) s.reason = lose;
      else if (fail >= 0) s.reason = `Failed: ${this.goals[fail].text}`;
      if (s.reason) w.winner = w.players[this.foes[0]]?.team ?? -1;
      else if (this.goals.every((g, i) => g.tier !== 'primary' || s.st[i] === 'done' || (g.guard && s.st[i] === 'active'))) w.winner = this.team;
    }
    if (w.winner === -2) return;
    s.won = w.winner === this.team; s.over = true;
    this.eval(); this.fire(s.won ? 'win' : 'lose'); this.say(s.won ? 'Mission complete.' : 'Mission failed.');
  }

  // An AI side with `wake` stays dormant (think timer held back, savings capped) until then or until r.wake(pid) is called.
  private sleep() {
    this.m.others.forEach((o, i) => {
      const k = `wake${i + 1}`; if (!o.wake || this.flags[k]) return;
      const ai = this.w.ais.find((a) => (a as { pid?: number }).pid === i + 1 && 'acc' in a) as { acc: number } | undefined; if (!ai) return;
      const at = o.wake + (this.fx.enemyWakeDelay ?? []).filter((d) => d.side === i).reduce((a, d) => a + d.secs, 0);
      if (this.w.time >= at) this.wake(i + 1); else { ai.acc = -1e6; const p = this.w.players[i + 1]; p.money = Math.min(p.money, o.money ?? this.w.cfg.economy.startMoney); }
    });
  }
  wake(pid: number) { const ai = this.w.ais.find((a) => (a as { pid?: number }).pid === pid && 'acc' in a) as { acc: number } | undefined; if (ai && !this.flags[`wake${pid}`]) { this.flags[`wake${pid}`] = 1; ai.acc = 0; } }
  private index() { this.ents.clear(); for (const u of this.w.units) this.ents.set(u.id, u); }
  visible(i: number) { return this.s.rev[i] >= 0; }
  private reveal(first = false) {
    this.goals.forEach((g, i) => {
      if (this.s.rev[i] >= 0 || (g.after !== undefined && this.s.st[g.after] !== 'done')) return;
      this.i = i; if (g.hidden && !g.reveal?.(this)) return;
      this.s.rev[i] = this.w.time; this.goalFire(i, 'reveal');
      if (g.at && g.tier === 'primary') this.mark(...g.at);
      if (!first || i === 0) this.say(`${first ? '' : 'New objective: '}${first ? g.hint ?? g.text : g.text}`);
      if (!first && g.hint) this.say(g.hint);
    });
  }
  private eval() {
    this.goals.forEach((g, i) => {
      if (this.s.st[i] !== 'active' || !this.visible(i)) return;
      this.i = i; const st = g.test(this); if (!st || st === 'active') return;
      this.s.st[i] = st; if (g.at) this.unmark(g.at); this.goalFire(i, st);
      if (g.tier === 'bonus' && st === 'failed') return;
      this.say(`${st === 'done' ? 'Objective complete' : 'Objective failed'}: ${g.text}`);
    });
  }
  private patrol() {
    for (const [tag, route] of Object.entries(this.m.patrols ?? {})) {
      const us = this.live(tag) as Unit[]; if (!us.length || this.flags.alarm) continue;
      const k = `wp:${tag}`, [x, z] = route[this.flags[k] ?? 0];
      if (us.every((u) => Math.hypot(u.x - x, u.z - z) < 10 || u.order.type === 'idle')) { this.flags[k] = ((this.flags[k] ?? 0) + 1) % route.length; this.w.orderMove(us, ...route[this.flags[k]]); }
    }
  }
  // Detection: patrol units see a forward cone, towers sweep a searchlight; being seen fills the alert meter, at 100 the alarm trips.
  private stealth() {
    const st = this.m.stealth; if (!st || this.flags.alarm || (st.active && !st.active(this))) { if (st && !this.flags.alarm) this.s.alert = Math.max(0, this.s.alert - 10 * this.dt); return; }
    const mine = this.units().filter((u) => !u.garrison), cone = st.cone * Math.PI / 360, sweep = this.w.time * 0.7;
    let seen = 0;
    for (const u of st.watchers.flatMap((t) => this.live(t)) as Unit[]) for (const e of mine) {
      const d = Math.hypot(e.x - u.x, e.z - u.z); if (d > st.range) continue;
      const a = Math.atan2(e.z - u.z, e.x - u.x) - u.heading;
      if (d < st.range * 0.35 || Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < cone) seen += d < st.range * 0.5 ? 2 : 1;
    }
    for (const b of (st.towers ?? []).flatMap((t) => this.live(t))) for (const e of mine) {
      const d = Math.hypot(e.x - b.x, e.z - b.z); if (d > (st.towerRange ?? 40)) continue;
      const a = Math.atan2(e.z - b.z, e.x - b.x) - sweep;
      if (d < 14 || Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.5) seen += 0.7;
    }
    for (const e of mine) if (this.w.time - e.lastHit < 0.5) seen += 3;
    const prev = this.s.alert, tol = diffOf(this.camp.diff).alertTolerance * (this.fx.alertTolerance ?? 1);
    this.s.alert = Math.min(100, Math.max(0, prev + (seen ? 30 * seen / tol : -6) * this.dt));
    if (prev < 50 && this.s.alert >= 50) { this.say('Something moved out there… (alert rising)'); this.fire('event:alert50'); }
    if (this.s.alert >= 100) { this.flags.alarm = 1; this.say('ALARM! You have been spotted.'); this.fire('event:alarm'); st.onAlarm(this); }
  }

  info(): MissionInfo {
    const w = this.w, s = this.s;
    return {
      id: this.m.id, name: this.m.name, t: w.time, banners: s.banners.filter((b) => w.time - b.t < 9).slice(-3), cam: s.cam, alert: s.alert / 100, alarm: !!this.flags.alarm,
      goals: this.goals.map((g, i) => { this.i = i; return { id: g.id, text: g.text, tier: g.tier, st: s.st[i], hidden: !this.visible(i), prog: s.st[i] === 'active' && this.visible(i) && g.prog ? g.prog(this) : '' }; }),
      result: s.over ? (s.won ? 'won' : 'lost') : undefined, reason: s.reason || undefined, allow: w.allowed ?? undefined,
      trig: s.trig, flags: s.flags, earned: s.earned, camp: s.camp, env: featuresEnv(this), places: this.m.features ? livePlaces(this) : undefined,
    };
  }

  say(text: string) { this.s.banners.push({ text, t: this.w.time }); if (this.s.banners.length > 12) this.s.banners.shift(); }
  cam(x: number, z: number, text?: string) { this.s.cam = { x, z, t: this.w.time }; if (text) this.say(text); }
  once(key: string, cond: boolean, fn: () => void) { if (cond && !this.flags[key]) { this.flags[key] = 1; fn(); this.fire(`event:${key}`); } }
  every(key: string, start: number, gap: number, n: number, fn: (k: number) => void) {
    const k = this.flags[key] ?? 0; if (k < n && this.w.time >= start + (this.fx.wavesDelayedBy ?? 0) + k * gap) { this.flags[key] = k + 1; fn(k); this.fire(`event:${key}`); }
  }
  tag(name: string, xs: (Unit | Building)[]) { (this.s.tags[name] ??= []).push(...xs.map((x) => x.id)); for (const x of xs) if (!(x instanceof Building)) this.ents.set(x.id, x); return xs; }
  live(name: string): (Unit | Building)[] {
    return (this.s.tags[name] ?? []).map((id) => this.ents.get(id) ?? this.w.bById.get(id)).filter((x): x is Unit | Building => !!x && (x instanceof Building ? !x.dead : x.alive));
  }
  total(name: string) { return this.s.tags[name]?.length ?? 0; }
  count(type: BuildingType, pid = this.me) { return this.w.buildings.filter((b) => b.owner === pid && b.type === type && b.done && !b.dead).length; }
  units(pid = this.me, kinds?: UnitKind[]) { return this.w.units.filter((u) => u.alive && u.owner === pid && (!kinds || kinds.includes(u.kind))); }
  point(x: number, z: number): CapturePoint { return this.w.points.filter((p) => p.kind !== 'supply').sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; }
  owns(pt: CapturePoint) { return pt.owner === this.team; }
  near(x: number, z: number, r: number, pid = this.me) { return this.units(pid).some((u) => Math.hypot(u.x - x, u.z - z) < r); }

  spawn(kind: UnitKind, owner: number, x: number, z: number, n = 1, tag?: string) {
    const S = this.w.size, us = Array.from({ length: n }, (_, i) => this.w.spawnUnit(kind, owner, Math.min(S - 6, Math.max(6, x + (i % 4) * 3.2)), Math.min(S - 6, Math.max(6, z + Math.floor(i / 4) * 3.2))));
    if (tag) this.tag(tag, us); else for (const u of us) this.ents.set(u.id, u);
    return us;
  }
  wave(owner: number, comp: Partial<Record<UnitKind, number>>, [x, z]: P, [tx, tz]: P, tag?: string) {
    const k = this.foes.includes(owner) ? diffOf(this.camp.diff).waveSize : 1, sz = (n = 0) => (n ? Math.max(1, Math.ceil(n * k)) : 0);
    const us = Object.entries(comp).flatMap(([kd, n], i) => this.spawn(kd as UnitKind, owner, x + i * 4, z, sz(n), tag));
    this.w.orderMove(us, tx, tz, true); return us;
  }
  drop(kind: UnitKind, n: number, x: number, z: number, tag?: string) { this.w.emit({ t: 'incoming', x, z, r: 8, d: 1, owner: this.me }); return this.spawn(kind, this.me, x, z, n, tag); }
  place(type: BuildingType, owner: number, x: number, z: number, tag?: string, exact = false): Building | null {
    const w = this.w, d = w.cfg.buildings[type], team = owner >= 0 ? w.players[owner].team : -1;
    for (let k = 0; k < (exact ? 1 : 300); k++) {
      const a = k * 2.4, rr = Math.sqrt(k) * 4, r = checkPlacement(w.buildEnv(), d.w, d.d, x + Math.cos(a) * rr, z + Math.sin(a) * rr);
      if (!r.ok) continue;
      const b = w.addBuilding(type, owner, team, r.cx, r.cz); w.navDirty = true;
      if (tag) this.tag(tag, [b]); return b;
    }
    return null;
  }
  mark(x: number, z: number, kind: 'attack' | 'defend' = 'attack') { this.w.markers.push({ id: MARK + this.w.markers.length + Math.round(x * 1000 + z), kind, team: this.team, owner: this.me, x, z, t: this.w.time, ttl: 1e9 }); }
  unmark(at?: P) { this.w.markers = this.w.markers.filter((m) => m.id < MARK || (at && Math.hypot(m.x - at[0], m.z - at[1]) > 1)); }
  blow(x: number, z: number, r: number) { blow(this.w.terrain, x, z, r); this.w.nav.rebuild(); }
  remove(us: Unit[]) { for (const u of us) u.alive = false; }
  // Demolition charges: a team member standing at a target building for `secs` brings it down.
  charges(target: string, team: string, secs = 6) {
    const us = this.live(team) as Unit[];
    for (const b of this.live(target) as Building[]) {
      const k = `ch${b.id}`, near = us.some((u) => Math.hypot(u.x - b.cx, u.z - b.cz) < b.radius + 6);
      if (!near) { if (this.flags[k]) this.flags[k] = 0; continue; }
      if (!this.flags[k]) { this.say('Planting charges…'); this.once('charges', true, () => {}); }
      if ((this.flags[k] = (this.flags[k] ?? 0) + this.dt) >= secs) { b.collapseT = 0; this.w.navDirty = true; this.w.emit({ t: 'expl', x: b.cx, z: b.cz, r: 8 }); this.say('Charges blown!'); }
    }
  }
}

const dead = (r: Run, tag: string) => r.total(tag) - r.live(tag).length;
const done = (ok: boolean): Status | undefined => (ok ? 'done' : undefined);
// guard: a must-not-happen goal (protect, never-alarm) that counts as met while still active.
export type Pred = { test: Test; prog?: (r: Run) => string; guard?: boolean };

// Objective predicates: each returns the test (+ progress text) half of a Goal; per-goal memory is r.mem, time since reveal is w.time - r.t0.
export const built = (type: BuildingType, n = 1): Pred => ({ test: (r) => done(r.count(type) >= n), prog: (r) => `${Math.min(n, r.count(type))}/${n}` });
export const builtAll = (types: BuildingType[]): Pred => ({ test: (r) => done(types.every((t) => r.count(t) > 0)), prog: (r) => `${types.filter((t) => r.count(t) > 0).length}/${types.length}` });
export const army = (n: number, kinds?: UnitKind[]): Pred => {
  const c = (r: Run) => r.units(r.me, kinds).filter((u) => u.kind !== 'builder' && u.kind !== 'truck').length;
  return { test: (r) => done(c(r) >= n), prog: (r) => `${Math.min(n, c(r))}/${n}` };
};
export const infantry = (n: number) => army(n, (['squad', 'rpg', 'sniper'] as UnitKind[]).filter(isInf));
export const capture = (x: number, z: number): Pred => ({ test: (r) => done(r.owns(r.point(x, z))) });
export const inOrder = (pts: P[]): Pred => ({
  test: (r) => { while (r.mem < pts.length && r.owns(r.point(...pts[r.mem]))) { r.mem++; if (r.mem < pts.length) { r.say(`Point secured. Next: ${r.mem + 1}/${pts.length}.`); r.mark(...pts[r.mem]); } } return done(r.mem >= pts.length); },
  prog: (r) => `${r.mem}/${pts.length}`,
});
export const hold = (x: number, z: number, secs: number): Pred => ({
  test: (r) => { if (r.owns(r.point(x, z))) r.mem += r.dt; return done(r.mem >= secs); },
  prog: (r) => `${r.owns(r.point(x, z)) ? 'holding' : 'not held'} · ${fmt(secs - r.mem)}`,
});
export const destroy = (tag: string, n?: number): Pred => ({ test: (r) => done(r.total(tag) > 0 && dead(r, tag) >= (n ?? r.total(tag))), prog: (r) => `${dead(r, tag)}/${n ?? r.total(tag)}` });
const hqAlive = (r: Run, pid: number) => r.w.buildings.some((b) => b.owner === pid && b.type === 'hq' && !b.collapsed);
export const hqDown = (pick?: (r: Run) => number[]): Pred => {
  const list = (r: Run) => pick?.(r) ?? r.foes;
  return { test: (r) => done(list(r).every((p) => !hqAlive(r, p))), prog: (r) => `${list(r).filter((p) => !hqAlive(r, p)).length}/${list(r).length}` };
};
export const survive = (secs: number): Pred => ({ test: (r) => done(r.w.time - r.t0 >= secs), prog: (r) => fmt(secs - (r.w.time - r.t0)) });
export const reach = (x: number, z: number, rad = 14, tag?: string): Pred => ({
  test: (r) => (tag && r.total(tag) && !r.live(tag).length ? 'failed' : done((tag ? r.live(tag) as Unit[] : r.units()).some((u) => Math.hypot(u.x - x, u.z - z) < rad))),
});
export const escort = (tag: string, x: number, z: number, rad = 14): Pred => ({
  test: (r) => { const us = r.live(tag) as Unit[]; if (us.some((u) => Math.hypot(u.x - x, u.z - z) < rad)) return 'done'; return r.total(tag) && !us.length ? 'failed' : undefined; },
  prog: (r) => { const u = (r.live(tag) as Unit[])[0]; return u ? `${Math.round(Math.hypot(u.x - x, u.z - z))}m` : ''; },
});
export const sabotage = (target: string, team: string): Pred => ({
  test: (r) => (r.total(target) && !r.live(target).length ? 'done' : r.total(team) && !r.live(team).length ? 'failed' : undefined),
  prog: (r) => `${r.live(team).length} left`,
});
export const protect = (tag: string): Pred => ({ guard: true, test: (r) => (r.total(tag) && r.live(tag).length < r.total(tag) ? 'failed' : r.won ? 'done' : undefined) });
export const timed = (secs: number, inner: Pred): Pred => ({
  test: (r) => inner.test(r) || (r.w.time - r.t0 > r.lim(secs) ? 'failed' : undefined),
  prog: (r) => [inner.prog?.(r), fmt(r.lim(secs) - (r.w.time - r.t0))].filter(Boolean).join(' · '),
});
export const kills = (n: number): Pred => ({ test: (r) => done(r.kills >= n), prog: (r) => `${Math.min(n, r.kills)}/${n}` });
export const within = (secs: number): Pred => ({ test: (r) => (r.w.time > r.lim(secs) ? 'failed' : r.won ? 'done' : undefined), prog: (r) => fmt(r.lim(secs) - r.w.time) });
export const losses = (max: number): Pred => ({ test: (r) => (r.lost > max ? 'failed' : r.won ? 'done' : undefined), prog: (r) => `${r.lost}/${max} lost` });
export const noAlarm = (): Pred => ({ guard: true, test: (r) => (r.flags.alarm ? 'failed' : r.won ? 'done' : undefined) });
export const usedPower = (): Pred => ({ test: (r) => done(Object.values(r.p.cd).some((v) => v > 0)) });
export const allyStands = (): Pred => ({ test: (r) => (r.w.players.some((p) => p.id !== r.me && p.team === r.team && p.defeated) ? 'failed' : r.won ? 'done' : undefined) });
export const researched = (id?: string): Pred => ({ test: (r) => done(id ? r.p.upgrades.has(id) : r.p.upgrades.size > 0) });
export const hasUpgrade = (cfg: Balance, id: string) => !!(cfg.upgrades as Record<string, unknown>)[id];

// Allied AIs keep their authored level; only hostile ones follow the difficulty table.
export function missionSetup(id: string, camp: CampCtx = NORMAL): { specs: PlayerSpec[]; ai: { pid: number; diff: Difficulty }[] } {
  const m = spec(getMission(id)!, camp), D = diffOf(camp.diff);
  return {
    specs: [{ name: 'You', human: true, team: 0, faction: m.faction, sub: m.sub, slot: m.slot ?? 0 }, ...m.others.map((o, i) => ({ name: o.name, human: false, team: o.team ?? 1, faction: o.faction, sub: o.sub ?? getFaction(o.faction).subs[0].id, slot: o.slot ?? i + 1 }))],
    ai: m.others.flatMap((o, i) => (o.ai ? [{ pid: i + 1, diff: (o.team ?? 1) === 0 ? o.ai : D.ai[o.ai] }] : [])),
  };
}

export function installMission(w: World, id: string, camp?: CampCtx) {
  const m = getMission(id); if (!m) return null;
  const r = new Run(w, m, camp); w.ais.push(r); return r;
}

export function missionWorld(id: string, cfg: Balance = cloneBalance(), camp: CampCtx = NORMAL) {
  const m = spec(getMission(id)!, camp), { specs, ai } = missionSetup(id, camp);
  cfg.cycle = dayNightCycle(cfg.cycle, m.daynight); cfg.economy.startMoney = m.money;
  const w = new World(specs, m.seed, cfg, m.map); w.emitFx = false;
  installAI(w, ai);
  return { w, r: installMission(w, id, camp)! };
}
