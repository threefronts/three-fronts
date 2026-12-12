import type { BuildingType } from '../sim/config';
import type { Unit } from '../sim/entities';
import { fmt, type Pred, type Run, type Status } from './mission';

type P = [number, number];
const done = (ok: boolean): Status | undefined => (ok ? 'done' : undefined);
const cash = (r: Run) => r.p.money + r.p.spent;

// Income (not spending power) since the goal was revealed: money + spent only grows by earning.
export const earn = (n: number): Pred => ({
  test: (r) => { r.mem ||= cash(r) || 1e-6; return done(cash(r) - r.mem >= n); },
  prog: (r) => `$${Math.max(0, Math.floor(cash(r) - (r.mem || cash(r))))}/$${n}`,
});
// First to own the point wins; `pid` is the rival player.
export const race = (x: number, z: number, pid: number): Pred => ({
  test: (r) => { const pt = r.point(x, z); return pt?.owner === r.team ? 'done' : pt && pt.owner >= 0 && pt.owner === r.w.players[pid]?.team ? 'failed' : undefined; },
  prog: (r) => { const pt = r.point(x, z); return pt && pt.capTeam >= 0 && pt.prog > 0 ? `${pt.capTeam === r.team ? 'us' : 'them'} ${Math.round(pt.prog * 100)}%` : ''; },
});
const killed = (r: Run, pid: number) => r.p.kv?.[pid] ?? 0;
// Kill at most `max` units of player `pid` (counted from the first check, so units already lost before reveal do not count).
export const restraint = (max: number, pid: number): Pred => ({
  guard: true,
  test: (r) => { r.mem ||= killed(r, pid) + 1; return killed(r, pid) - (r.mem - 1) > max ? 'failed' : r.won ? 'done' : undefined; },
  prog: (r) => `${killed(r, pid) - Math.max(0, r.mem - 1)}/${max}`,
});
const inZones = (r: Run, zones: P[], rad: number, type: BuildingType) => zones.filter(([x, z]) => r.w.buildings.some((b) => b.owner === r.me && b.type === type && b.done && !b.dead && Math.hypot(b.cx - x, b.cz - z) < rad)).length;
// Own a finished `type` building inside n distinct zones.
export const ownIn = (zones: P[], rad: number, n: number, type: BuildingType = 'market'): Pred => ({
  test: (r) => done(inZones(r, zones, rad, type) >= n), prog: (r) => `${Math.min(n, inZones(r, zones, rad, type))}/${n}`,
});
// Counted by a caravans feature (or anything bumping `<tag>:n`).
export const delivered = (tag: string, n: number): Pred => ({ test: (r) => done((r.flags[`${tag}:n`] ?? 0) >= n), prog: (r) => `${Math.min(n, r.flags[`${tag}:n`] ?? 0)}/${n}` });
// Keep one of `who` (tag, or any own unit) within `rad` of a live `tag` target for `secs`; fails once the target is gone.
export const holdNear = (tag: string, secs: number, rad = 6, who?: string): Pred => ({
  test: (r) => {
    const ts = r.live(tag), us = (who ? r.live(who) : r.units()) as Unit[];
    if (r.total(tag) && !ts.length) return 'failed';
    r.mem = ts.some((t) => us.some((u) => Math.hypot(u.x - t.x, u.z - t.z) < rad + ('radius' in t ? t.radius : 0))) ? r.mem + r.dt : 0;
    return done(r.mem >= secs);
  },
  prog: (r) => (r.mem > 0 ? `${Math.ceil(secs - r.mem)}s` : ''),
});
export const trainStopped = (tag: string): Pred => ({ test: (r) => (r.flags[`${tag}:st`] === 2 ? 'done' : r.flags[`${tag}:st`] === 3 ? 'failed' : undefined) });
export const floodLosses = (max: number): Pred => ({ guard: true, test: (r) => ((r.flags.floodLost ?? 0) > max ? 'failed' : r.won ? 'done' : undefined), prog: (r) => `${r.flags.floodLost ?? 0}/${max} drowned` });
// Keep at least n of tag alive (a must-not-happen primary).
export const keepN = (tag: string, n: number): Pred => ({ guard: true, test: (r) => (r.total(tag) && r.live(tag).length < n ? 'failed' : r.won ? 'done' : undefined), prog: (r) => `${r.live(tag).length} up` });
export const flagged = (flag: string): Pred => ({ test: (r) => done(!!r.flags[flag]) });
// Bring a tagged unit to ≤ hpFrac and touch it with infantry; killing it fails.
export const captureUnit = (tag: string, hpFrac = 0.3, rad = 5): Pred => ({
  test: (r) => {
    const [v] = r.live(tag) as Unit[]; if (!v) return r.total(tag) ? 'failed' : undefined;
    if (v.hp > v.maxHp * hpFrac) return undefined;
    v.inv = true; v.order.type = 'idle';
    return done(r.units().some((u) => ['squad', 'rpg', 'sniper', 'phantom'].includes(u.kind) && Math.hypot(u.x - v.x, u.z - v.z) < rad));
  },
  prog: (r) => { const [v] = r.live(tag) as Unit[]; return v ? `${Math.round(v.hp / v.maxHp * 100)}% hp` : ''; },
});
export const holdFor = (secs: number, inner: (r: Run) => boolean): Pred => ({ test: (r) => { r.mem = inner(r) ? r.mem + r.dt : 0; return done(r.mem >= secs); }, prog: (r) => fmt(secs - r.mem) });
