import { isAir, type BuildingType, type PowerKind, type UnitKind } from '../sim/config';
import { Building, Unit } from '../sim/entities';
import type { DayMode } from '../sim/daycycle';
import type { Ticker, World } from '../sim/world';

export type Status = 'active' | 'done' | 'failed';
export type Camp = Record<string, number>;
export type P = [number, number];
export interface Goal { id: string; text: string; bonus?: boolean; hidden?: boolean }
// One camera move of a cutscene. at/to are map points; yaw in degrees; pitch defaults to a low cinematic angle.
export interface Shot { at: P; to?: P; zoom: number; zoomTo?: number; yaw?: number; yawTo?: number; pitch?: number; dur: number; caption?: string; who?: string; line?: string; shake?: number }
export interface Allow { units: string[]; buildings: string[]; powers: PowerKind[]; upgrades: string[] }
export interface Side { name: string; faction: string; sub: string; team: number; slot: number }
export interface MissionDef {
  id: string; campaign: 'aegis' | 'dominion' | 'militia'; name: string; date: string; place: string; requires: string[];
  brief: string[]; map: string; daynight: DayMode; money: number; allow: Allow; goals: Goal[];
  me: Side; foe: Side; ally?: Side; start: P; cines?: Record<string, Shot[]>;
  notes?(camp: Camp): string[];
  setup(r: Run): void; tick(r: Run, dt: number): void;
}
export interface Line { n: number; who: string; text: string }
export interface Mark { id: string; x: number; z: number; label: string }
export interface MissionInfo {
  id: string; name: string; goals: { id: string; text: string; st: Status; bonus: boolean }[];
  timer: { label: string; left: number } | null; meter: { label: string; v: number; alarm: boolean } | null;
  result: 'won' | 'lost' | null; reason: string; flags: Camp; log: Line[]; cine: { n: number; id: string } | null; marks: Mark[];
}
// Plain data only: it lives on World and travels in save games (Unit/Building refs are encoded by id).
interface State {
  goals: Record<string, Status>; shown: string[]; once: string[]; flags: Camp; v: Record<string, number>;
  tags: Record<string, (Unit | Building)[]>; timer: { label: string; until: number } | null; meter: { label: string; v: number; alarm: boolean } | null;
  result: 'won' | 'lost' | null; reason: string; endAt: number; log: Line[]; cine: { n: number; id: string } | null; marks: Mark[];
}

const STEP = 0.25, END_DELAY = 8, LOG_KEEP = 16, SPACING = 3.2;

export class Run implements Ticker {
  me = 0; foe = 1; ally = 2; private acc = 0;
  constructor(public w: World, public m: MissionDef) {}

  get s() { return this.w.campaign!.s as State; }
  get camp() { return this.w.campaign!.camp; }
  get flags() { return this.s.flags; }
  get v() { return this.s.v; }
  get t() { return this.w.time; }
  get p() { return this.w.players[this.me]; }

  static fresh(m: MissionDef): State {
    return { goals: Object.fromEntries(m.goals.map((g) => [g.id, 'active'])), shown: m.goals.filter((g) => !g.hidden).map((g) => g.id), once: [], flags: {}, v: {}, tags: {}, timer: null, meter: null, result: null, reason: '', endAt: -1, log: [], cine: null, marks: [] };
  }

  update(dt: number) {
    const s = this.s;
    if (s.result) { if (s.endAt >= 0 && this.t >= s.endAt) { s.endAt = -1; this.w.winner = s.result === 'won' ? this.p.team : this.w.players[this.foe].team; } return; }
    if ((this.acc += dt) < STEP) return;
    const step = this.acc; this.acc = 0;
    this.m.tick(this, step);
  }

  info(): MissionInfo {
    const s = this.s;
    return {
      id: this.m.id, name: this.m.name, goals: this.m.goals.filter((g) => s.shown.includes(g.id)).map((g) => ({ id: g.id, text: g.text, st: s.goals[g.id], bonus: !!g.bonus })),
      timer: s.timer ? { label: s.timer.label, left: Math.max(0, s.timer.until - this.t) } : null, meter: s.meter, result: s.result, reason: s.reason, flags: s.flags, log: s.log, cine: s.cine, marks: s.marks,
    };
  }

  spawn(kind: UnitKind, owner: number, x: number, z: number, n = 1, tag?: string): Unit[] {
    const out: Unit[] = [];
    for (let i = 0; i < n; i++) out.push(this.w.spawnUnit(kind, owner, x + (i % 3) * SPACING - SPACING, z + Math.floor(i / 3) * SPACING));
    if (tag) this.tag(tag, ...out);
    return out;
  }
  place(type: BuildingType, owner: number, x: number, z: number, tag?: string) {
    const b = this.w.addBuilding(type, owner, owner < 0 ? -1 : this.w.players[owner].team, x, z); this.w.navDirty = true;
    if (tag) this.tag(tag, b);
    return b;
  }
  prop(type: BuildingType, x: number, z: number) { return this.w.buildings.find((b) => b.type === type && !b.dead && Math.hypot(b.cx - x, b.cz - z) < 8); }
  tag(tag: string, ...es: (Unit | Building)[]) { (this.s.tags[tag] ??= []).push(...es); }
  tagged<T extends Unit | Building = Unit>(tag: string): T[] { return (this.s.tags[tag] ?? []).filter((e) => e && (e instanceof Unit ? e.alive : !e.dead)) as T[]; }
  wave(owner: number, comp: Partial<Record<UnitKind, number>>, from: P, to: P, tag?: string) {
    const us = Object.entries(comp).flatMap(([k, n], i) => (n ? this.spawn(k as UnitKind, owner, from[0] + i * 4, from[1], n, tag) : []));
    this.w.orderMove(us, to[0], to[1], true);
    return us;
  }
  units(owner: number, f: (u: Unit) => boolean = () => true) { return this.w.units.filter((u) => u.alive && u.owner === owner && f(u)); }
  near(owner: number, x: number, z: number, r: number, ground = false) { return this.units(owner, (u) => Math.hypot(u.x - x, u.z - z) <= r && !u.ride && !u.garrison && (!ground || !isAir(u.kind))); }

  once(key: string, cond: boolean, fn: () => void) { if (cond && !this.s.once.includes(key)) { this.s.once.push(key); fn(); } }
  did(key: string) { return this.s.once.includes(key); }
  goal(id: string, st: Status) { if (this.s.goals[id] === 'active') { this.s.goals[id] = st; this.reveal(id); } }
  reveal(id: string) { if (!this.s.shown.includes(id)) this.s.shown.push(id); }
  st(id: string) { return this.s.goals[id]; }
  timer(label: string, secs: number) { this.s.timer = { label, until: this.t + secs }; }
  untimer() { this.s.timer = null; }
  meter(label: string, v: number, alarm = false) { this.s.meter = v > 0 || alarm ? { label, v: Math.min(1, v), alarm } : null; }
  mark(id: string, x: number, z: number, label: string) { this.unmark(id); this.s.marks.push({ id, x, z, label }); }
  unmark(id: string) { this.s.marks = this.s.marks.filter((m) => m.id !== id); }
  sight(x: number, z: number, r: number, secs: number) { this.w.reveals.push({ team: this.p.team, x, z, r, until: this.t + secs }); this.w.visT = 99; }

  say(who: string, text: string) { const l = this.s.log, n = (l.at(-1)?.n ?? 0) + 1; l.push({ n, who, text }); if (l.length > LOG_KEEP) l.shift(); }
  cine(id: string) { this.s.cine = { n: (this.s.cine?.n ?? 0) + 1, id }; }
  stamp(title: string, sub: string, tone = 'acc') { this.w.emit({ t: 'stamp', title, sub, tone }); }

  win() { this.end('won', ''); }
  lose(reason: string) { this.end('lost', reason); }
  private end(r: 'won' | 'lost', reason: string) {
    const s = this.s; if (s.result) return;
    s.result = r; s.reason = reason; s.endAt = this.t + END_DELAY; s.timer = null; s.meter = null;
    for (const g of this.m.goals) if (s.goals[g.id] === 'active' && (r === 'lost' || g.bonus)) s.goals[g.id] = 'failed';
    this.stamp(r === 'won' ? 'Mission complete' : 'Mission failed', reason || this.m.name, r === 'won' ? 'aegis' : 'warn');
  }
}
