import { isHero, type UnitKind } from '../sim/config';
import { Building, newOrder, type Unit } from '../sim/entities';
import type { Run } from './mission';

// Declarative mission engine features. All state lives in r.flags / r.s.tags (saved with the run) or in saved sim fields
// (terrain.waterLevel, cfg.cycle, World.visionK, Unit.inv), so a save restores them exactly and every step stays deterministic.
type P = [number, number];
// When something happens: mission time (s), a fired trigger key ('objective:0:done', 'event:x', 'win'), 'flag:<run flag>', or [when, delay].
export type On = number | string | [string, number];
export interface FloodSpec { first: number; period: number; dur: number; warn?: number; rise: number; dmg: number; slow?: number; zone?: [number, number, number, number] }
export interface WeatherSpec { first?: number; every: number; dur: number; vision: number; key?: string; text?: string }
export interface TrainSpec {
  tag: string; owner: number; path: P[]; speed: number; start: On; cars: { kind: UnitKind; tag?: string }[]; gap?: number; shield?: boolean;
  stops?: { at: P; tag: string }[]; branch?: { at: number; flag: string; path: P[] }; keys?: { start?: string; stop?: string; gone?: string };
}
export type Rect = [number, number, number, number];
// Scripted support on a fixed clock: a drop of units at a friendly point, or a shelling run on a point.
export interface SupportSpec { kind: 'drop' | 'strike'; every: number; first?: number; at: P; n?: number; unit?: UnitKind; max?: number; text?: string }
export interface MutateSpec { on: On; blow: [number, number, number]; text?: string }
// Playable rect for own units (they cannot step out of it); `grow` widens it once `on` fires.
export interface PlaySpec { rect: Rect; grow?: { on: On; rect: Rect; text?: string } }
export interface Features {
  flood?: FloodSpec; weather?: WeatherSpec[]; dawn?: { at: On; ramp?: number }; trains?: TrainSpec[];
  support?: SupportSpec[]; mutate?: MutateSpec[]; play?: PlaySpec;
  power?: { gen: string; turrets: string; name?: string }[];
  corridor?: { path: P[]; width: number };
  shield?: string[];
  flips?: { on: On; pid: number; team: number; wake?: boolean; text?: string }[];
  handover?: { on: On; tag: string; to: number | 'me'; text?: string }[];
  defect?: { leader: string; group: string; to?: number; text?: string }[];
  escapes?: { tag: string; on: On; to: P; key?: string; text?: string }[];
  switches?: { flag: string; at: P; rad: number; secs: number; text?: string }[];
  caravans?: { tag: string; stops: P[]; every: number; first?: number; owned?: number; bonus: number; kind?: UnitKind; max?: number }[];
}
export interface Env { water?: number; vision?: number; cycle?: Run['w']['cfg']['cycle']; flood?: number; play?: Rect }

// Shared by usa4 and chn4 so both banks of Wending Dam flood on the same mission clock.
export const WENDING_FLOOD: FloodSpec = { first: 150, period: 150, dur: 25, warn: 10, rise: 4.5, dmg: 0.08, slow: 0.5 };

export const seen = (r: Run, k: string) => (k.startsWith('flag:') ? r.flags[k.slice(5)] : r.flags[`@${k}`]);
export function when(r: Run, on: On): boolean {
  if (typeof on === 'number') return r.w.time >= on;
  if (Array.isArray(on)) { const t = seen(r, on[0]); return !!t && r.w.time >= t + on[1]; }
  return !!seen(r, on);
}
export const pidOf = (r: Run, to: number | 'me') => (to === 'me' ? r.me : to);

export function flipTeam(r: Run, pid: number, team: number) {
  const w = r.w, p = w.players[pid]; if (!p) return; p.team = team;
  for (const u of w.units) if (u.owner === pid) { u.team = team; u.target = null; }
  for (const b of w.buildings) if (b.owner === pid) b.team = team;
  for (const pt of w.points) if (pt.ownerPlayer === pid && pt.owner >= 0) pt.owner = team;
  r.foes = w.players.filter((q) => q.team !== r.team).map((q) => q.id);
}
export function handOver(r: Run, us: Unit[], owner: number) {
  const team = r.w.players[owner].team;
  for (const u of us) { u.owner = owner; u.team = team; u.order = newOrder(); u.target = null; u.deployT = -1; }
  return us;
}
export const shield = (us: Unit[], on = true) => { for (const u of us) u.inv = on; };

// Arc-length helpers for train paths.
const segs = (path: P[]) => path.slice(1).map((b, i) => Math.hypot(b[0] - path[i][0], b[1] - path[i][1]));
export const length = (path: P[]) => segs(path).reduce((a, b) => a + b, 0);
export function along(path: P[], d: number): [number, number, number] {
  const L = segs(path);
  for (let i = 0; i < L.length; i++) {
    const [a, b] = [path[i], path[i + 1]], h = Math.atan2(b[1] - a[1], b[0] - a[0]);
    if (d <= L[i] || i === L.length - 1) { const t = i === L.length - 1 ? Math.min(d, L[i]) : d; return [a[0] + Math.cos(h) * t, a[1] + Math.sin(h) * t, h]; }
    d -= L[i];
  }
  return [path[0][0], path[0][1], 0];
}
export function project(path: P[], [x, z]: P) {
  let best = 1e9, at = 0, acc = 0;
  segs(path).forEach((l, i) => {
    const [a, b] = [path[i], path[i + 1]], t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / (l * l || 1)));
    const d = Math.hypot(a[0] + (b[0] - a[0]) * t - x, a[1] + (b[1] - a[1]) * t - z); if (d < best) { best = d; at = acc + l * t; } acc += l;
  });
  return { d: at, off: best };
}
const route = (r: Run, t: TrainSpec) => (t.branch && r.flags[`${t.tag}:br`] === 1 ? [...t.path.slice(0, t.branch.at + 1), ...t.branch.path] : t.path);
const cars = (r: Run, tag: string) => { const ids = r.s.tags[tag] ?? [], out: (Unit | undefined)[] = ids.map(() => undefined); for (const u of r.w.units) { const k = ids.indexOf(u.id); if (k >= 0 && u.alive) out[k] = u; } return out; };
export const trainPos = (r: Run, tag: string): P | undefined => { const u = cars(r, tag).find((c) => c); return u && [u.x, u.z]; };

function trainStart(r: Run, t: TrainSpec) {
  const k = `${t.tag}:st`; if (r.flags[k] || !when(r, t.start)) return;
  r.flags[k] = 1; r.flags[`${t.tag}:d`] = 0;
  t.cars.forEach((c, i) => { const [x, z] = along(t.path, -i * (t.gap ?? 7)); const u = r.spawn(c.kind, t.owner, x, z, 1, t.tag); if (c.tag) r.tag(c.tag, u); });
  trainFrame(r, t, 0); r.once(t.keys?.start ?? t.tag, true, () => {});
}
// Cars are ordinary units pinned to the rail each sim step; trucks are held still with deployT so the idle→harvest rule cannot pull them off.
function trainFrame(r: Run, t: TrainSpec, dt: number) {
  const st = `${t.tag}:st`, dk = `${t.tag}:d`; if (r.flags[st] !== 1) return;
  const path = route(r, t), L = length(path), gap = t.gap ?? 7, j = t.branch ? length(t.path.slice(0, t.branch.at + 1)) : 0;
  let d = (r.flags[dk] ?? 0) + t.speed * dt, stop = Infinity;
  if (t.branch && !r.flags[`${t.tag}:br`]) { if (r.flags[t.branch.flag] && d < j) r.flags[`${t.tag}:br`] = 1; else if (d >= j) r.flags[`${t.tag}:br`] = -1; }
  for (const s of t.stops ?? []) { const p = project(path, s.at); if (p.off < 20 && p.d > (r.flags[dk] ?? 0) + 2 && r.total(s.tag) > r.live(s.tag).length) stop = Math.min(stop, p.d - 10); }
  const end = d >= Math.min(stop, L);
  d = Math.min(d, stop, L); r.flags[dk] = d;
  const cs = cars(r, t.tag);
  cs.forEach((u, i) => { if (!u) return; const [x, z, h] = along(path, d - i * gap); u.x = x; u.z = z; u.heading = h; u.order.type = 'idle'; if (u.kind === 'truck') u.deployT = 0; if (i === 0) u.inv = !!t.shield; });
  if (!end) return;
  if (stop <= L || r.flags[`${t.tag}:br`] === 1) {
    r.flags[st] = 2; for (const u of cs) if (u) { u.deployT = -1; u.inv = false; }
    r.once(t.keys?.stop ?? `${t.tag}Stop`, true, () => r.say('The train has stopped!'));
  } else { r.flags[st] = 3; r.remove(cs.filter((u): u is Unit => !!u)); r.once(t.keys?.gone ?? `${t.tag}Gone`, true, () => r.say('The train got away.')); }
}

function flood(r: Run, f: FloodSpec) {
  const w = r.w, t = w.terrain, ph = w.time - f.first, k = Math.floor(ph / f.period), inP = ph - k * f.period;
  const on = ph >= 0 && inP < f.dur, warn = f.warn ?? 10;
  if (ph < 0 ? ph > -warn : inP > f.period - warn) r.once(`floodWarn${k + 1}`, true, () => r.say('Sirens at the dam: the floodgates are about to open!'));
  r.flags.floodBase ??= t.waterLevel;
  if (on !== !!r.flags.flood) {
    r.flags.flood = on ? 1 : 0; t.waterLevel = r.flags.floodBase + (on ? f.rise : 0); w.nav.rebuild();
    if (on) { r.say('Flood! Get out of the riverbed!'); r.once('flood', true, () => {}); } else r.say('The water is receding.');
  }
  if (!on) return;
  const [x0, z0, x1, z1] = f.zone ?? [0, 0, w.size, w.size], dmg = f.dmg * (r.flags.floodK ?? 1) * r.dt;
  for (const u of w.units) {
    if (!u.alive || u.garrison || u.kind === 'heli' || u.x < x0 || u.x > x1 || u.z < z0 || u.z > z1 || t.heightAt(u.x, u.z) > t.waterLevel + 0.1) continue;
    w.damageUnit(u, u.maxHp * dmg, -1); if (!u.alive && u.owner === r.me) r.flags.floodLost = (r.flags.floodLost ?? 0) + 1;
  }
}

function caravans(r: Run, c: NonNullable<Features['caravans']>[number]) {
  const owned = c.stops.map((p, i) => [p, i] as const).filter(([p]) => r.w.buildings.some((b) => b.owner === r.me && !b.dead && Math.hypot(b.cx - p[0], b.cz - p[1]) < (c.owned ?? 30)));
  const nk = `${c.tag}:t`, n = r.flags[nk] ?? 0, sent = r.flags[`${c.tag}:sent`] ?? 0;
  if (r.w.time >= (c.first ?? c.every) + n * c.every) {
    r.flags[nk] = n + 1;
    if (owned.length > 1 && sent < (c.max ?? Infinity)) {
      const j = n % owned.length, [[x, z]] = owned[j], to = owned[(j + 1) % owned.length][1], [u] = r.spawn(c.kind ?? 'truck', r.me, x + 6, z, 1, c.tag);
      r.flags[`cv${u.id}`] = to + 1; r.flags[`${c.tag}:sent`] = sent + 1; r.w.orderMove([u], ...c.stops[to]); r.say('A caravan sets out.');
    }
  }
  for (const u of r.live(c.tag) as Unit[]) {
    const to = (r.flags[`cv${u.id}`] ?? 0) - 1; if (to < 0) continue;
    const [x, z] = c.stops[to]; if (Math.hypot(u.x - x, u.z - z) > 12) { if (u.order.type !== 'move') r.w.orderMove([u], x, z); continue; }
    r.p.money += c.bonus; r.flags[`${c.tag}:n`] = (r.flags[`${c.tag}:n`] ?? 0) + 1; delete r.flags[`cv${u.id}`]; r.remove([u]); r.say(`Caravan arrived: +$${c.bonus}.`);
  }
}

// Every mission step (0.25 s).
export function featuresTick(r: Run) {
  const F = r.m.features; if (!F) return;
  const s = r.s, w = r.w, from = r.flags['@seq'] ?? 0;
  for (const [n, k] of s.trig) if (n > from) r.flags[`@${k}`] ??= w.time || 1e-6;
  r.flags['@seq'] = s.seq;
  if (F.flood) flood(r, F.flood);
  if (F.weather) {
    let v = 1; F.weather.forEach((x, i) => { const ph = w.time - (x.first ?? x.every), on = ph >= 0 && ph % x.every < x.dur; if (on) v *= x.vision; if (on && !r.flags[`wx${i}`]) { r.say(x.text ?? 'A storm rolls in. Visibility is dropping.'); r.once(x.key ?? 'storm', true, () => {}); } r.flags[`wx${i}`] = on ? 1 : 0; });
    w.visionK = v;
  }
  const dn = F.dawn;
  if (dn && when(r, dn.at) && (r.flags.dawn ?? 0) < 2) {
    const ramp = dn.ramp ?? 20, cy = w.cfg.cycle, t0 = r.flags.dawnT ??= w.time, L = ramp / 0.37;
    if (!r.flags.dawn) { r.flags.dawn = 1; w.cfg.cycle = { ...cy, enabled: true, dayLength: L, start: -0.12 - t0 / L }; r.say('Dawn is breaking.'); r.fire('event:dawn'); }
    else if (w.time >= t0 + ramp) { r.flags.dawn = 2; w.cfg.cycle = { ...cy, enabled: true, dayLength: 1e9, start: 0.25 - w.time / 1e9 }; }
  }
  for (const l of F.power ?? []) {
    const on = r.live(l.gen).length > 0 || !r.total(l.gen), k = `pw:${l.gen}`;
    if (!on) for (const b of r.live(l.turrets) as Building[]) b.cd = Math.max(b.cd, 0.5);
    if (!on && !r.flags[k]) { r.flags[k] = 1; r.say(`${l.name ?? 'A turret line'} has lost power!`); r.once(`powerOff:${l.gen}`, true, () => {}); }
  }
  for (const t of F.shield ?? []) shield(r.live(t).filter((x): x is Unit => !(x instanceof Building)));
  F.flips?.forEach((f, i) => r.once(`flip${i}`, when(r, f.on), () => { flipTeam(r, f.pid, f.team); if (f.wake) r.wake(f.pid); if (f.text) r.say(f.text); }));
  F.handover?.forEach((h, i) => r.once(`handover${i}`, when(r, h.on), () => { handOver(r, r.live(h.tag) as Unit[], pidOf(r, h.to)); if (h.text) r.say(h.text); }));
  F.defect?.forEach((d) => r.once(`defect:${d.group}`, r.total(d.leader) > 0 && !r.live(d.leader).length, () => { handOver(r, r.live(d.group) as Unit[], d.to ?? r.me); r.say(d.text ?? 'Without their officer, the soldiers lay down arms and join us.'); r.once('defect', true, () => {}); }));
  F.escapes?.forEach((e) => {
    const k = `esc:${e.tag}`, us = r.live(e.tag) as Unit[];
    if (!r.flags[k] && when(r, e.on)) { r.flags[k] = 1; shield(us); r.w.orderMove(us, ...e.to); if (e.text) r.say(e.text); r.once(e.key ?? `${e.tag}Escape`, true, () => {}); }
    if (r.flags[k] === 1) { const gone = us.filter((u) => Math.hypot(u.x - e.to[0], u.z - e.to[1]) < 8 || u.order.type !== 'move'); for (const u of us) u.inv = true; r.remove(gone); if (us.length === gone.length) r.flags[k] = 2; }
  });
  for (const sw of F.switches ?? []) {
    if (r.flags[sw.flag]) continue; const k = `sw:${sw.flag}`;
    r.flags[k] = r.near(...sw.at, sw.rad) ? (r.flags[k] ?? 0) + r.dt : 0;
    if (r.flags[k] >= sw.secs) { r.flags[sw.flag] = 1; r.say(sw.text ?? 'Switch thrown.'); r.fire(`event:${sw.flag}`); }
  }
  for (const t of F.trains ?? []) trainStart(r, t);
  for (const c of F.caravans ?? []) caravans(r, c);
  F.mutate?.forEach((m, i) => r.once(`mut${i}`, when(r, m.on), () => { const [x, z, rad] = m.blow; r.blow(x, z, rad); if (m.text) r.say(m.text); }));
  F.support?.forEach((s, i) => {
    const k = `sup${i}`, n = r.flags[k] ?? 0;
    if (n >= (s.max ?? Infinity) || w.time < (s.first ?? s.every) + n * s.every) return;
    r.flags[k] = n + 1; const [x, z] = s.at;
    if (s.kind === 'drop') r.drop(s.unit ?? 'squad', s.n ?? 2, x, z);
    else { for (let j = 0; j < 3; j++) w.schedule(1.5 + j * 0.6, { k: 'shell', x: x + (j - 1) * 4, z, dmg: 110, splash: 6, w: 'shell', pid: r.me }); w.emit({ t: 'incoming', x, z, r: 14, d: 1.5, owner: r.me }); }
    if (s.text) r.say(s.text);
  });
  if (F.play?.grow) { const g = F.play.grow; r.once('play:grow', when(r, g.on), () => { const [x0, z0, x1, z1] = g.rect; r.w.reveals.push({ team: r.team, x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.max(x1 - x0, z1 - z0) / 2, until: 1e9 }); if (g.text) r.say(g.text); }); }
}

// Every sim step (1/30 s): things that must move smoothly or cannot leak between mission steps.
export function featuresFrame(r: Run, dt: number) {
  const F = r.m.features; if (!F) return;
  for (const t of F.trains ?? []) trainFrame(r, t, dt);
  const c = F.corridor;
  // ponytail: non-heroes can only move toward path[0] inside the corridor instead of being routed around it; a hero-aware nav class would let paths avoid it.
  if (c) for (const u of r.w.units) {
    if (!u.alive || u.kind === 'heli' || isHero(u.kind)) continue;
    const now = project(c.path, [u.x, u.z]), was = project(c.path, [u.px, u.pz]);
    if (now.off < c.width / 2 && (was.off >= c.width / 2 || now.d > was.d)) { u.x = u.px; u.z = u.pz; }
  }
  if (F.play) {
    const [x0, z0, x1, z1] = playRect(r)!, inside = (x: number, z: number) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
    for (const u of r.units()) if (!inside(u.x, u.z) && inside(u.px, u.pz)) { u.x = u.px; u.z = u.pz; }
  }
  const f = F.flood, t = r.w.terrain;
  if (f?.slow && r.flags.flood) for (const u of r.w.units) if (u.alive && u.kind !== 'heli' && t.heightAt(u.x, u.z) < t.waterLevel + 0.1) { u.x = u.px + (u.x - u.px) * f.slow; u.z = u.pz + (u.z - u.pz) * f.slow; }
}

export const playRect = (r: Run): Rect | undefined => { const p = r.m.features?.play; if (!p) return undefined; const g = p.grow; return g && when(r, g.on) ? g.rect : p.rect; };
export const featuresEnv = (r: Run): Env | undefined => (r.m.features ? { water: r.w.terrain.waterLevel, vision: r.w.visionK, cycle: r.w.cfg.cycle, flood: r.flags.flood ?? 0, play: playRect(r) } : undefined);
// Places that move with the battle: 'beach' = the player's landing slot, 'train' = the lead car of the first train still running.
export function livePlaces(r: Run): Record<string, P> {
  const out: Record<string, P> = { beach: [r.p.baseX, r.p.baseZ] }, t = r.m.features?.trains?.[0], at = t && trainPos(r, t.tag);
  if (at) out.train = at;
  return out;
}
