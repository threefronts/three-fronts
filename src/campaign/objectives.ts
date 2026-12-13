import type { BuildingType } from '../sim/config';
import type { Unit } from '../sim/entities';
import { done, type Pred, type Run } from './mission';

type P = [number, number];
const earnedTotal = (r: Run) => r.p.money + r.p.spent;
const killed = (r: Run, pid: number) => r.p.kv?.[pid] ?? 0;
const inZones = (r: Run, zones: P[], rad: number, type: BuildingType) => zones.filter(([x, z]) => r.w.buildings.some((b) => b.owner === r.me && b.type === type && b.done && !b.dead && Math.hypot(b.cx - x, b.cz - z) < rad)).length;

export const earn = (n: number): Pred => ({
  test: (r) => { r.mem ||= earnedTotal(r) || 1e-6; return done(earnedTotal(r) - r.mem >= n); },
  prog: (r) => `$${Math.max(0, Math.floor(earnedTotal(r) - (r.mem || earnedTotal(r))))}/$${n}`,
});
export const race = (x: number, z: number, rivalPid: number): Pred => ({
  test: (r) => { const pt = r.point(x, z); return pt?.owner === r.team ? 'done' : pt && pt.owner >= 0 && pt.owner === r.w.players[rivalPid]?.team ? 'failed' : undefined; },
  prog: (r) => { const pt = r.point(x, z); return pt && pt.capTeam >= 0 && pt.prog > 0 ? `${pt.capTeam === r.team ? 'us' : 'them'} ${Math.round(pt.prog * 100)}%` : ''; },
});
export const restraint = (maxKills: number, pid: number): Pred => ({
  guard: true,
  test: (r) => { r.mem ||= killed(r, pid) + 1; return killed(r, pid) - (r.mem - 1) > maxKills ? 'failed' : r.won ? 'done' : undefined; },
  prog: (r) => `${killed(r, pid) - Math.max(0, r.mem - 1)}/${maxKills}`,
});
export const ownIn = (zones: P[], rad: number, n: number, type: BuildingType = 'market'): Pred => ({
  test: (r) => done(inZones(r, zones, rad, type) >= n), prog: (r) => `${Math.min(n, inZones(r, zones, rad, type))}/${n}`,
});
export const delivered = (tag: string, n: number): Pred => ({ test: (r) => done((r.flags[`${tag}:n`] ?? 0) >= n), prog: (r) => `${Math.min(n, r.flags[`${tag}:n`] ?? 0)}/${n}` });
export const holdNear = (tag: string, secs: number, rad = 6, keeper?: string): Pred => ({
  test: (r) => {
    const ts = r.live(tag), us = (keeper ? r.live(keeper) : r.units()) as Unit[];
    if (r.total(tag) && !ts.length) return 'failed';
    r.mem = ts.some((t) => us.some((u) => Math.hypot(u.x - t.x, u.z - t.z) < rad + ('radius' in t ? t.radius : 0))) ? r.mem + r.dt : 0;
    return done(r.mem >= secs);
  },
  prog: (r) => (r.mem > 0 ? `${Math.ceil(secs - r.mem)}s` : ''),
});
export const trainStopped = (tag: string): Pred => ({ test: (r) => (r.flags[`${tag}:st`] === 2 ? 'done' : r.flags[`${tag}:st`] === 3 ? 'failed' : undefined) });
export const floodLosses = (max: number): Pred => ({ guard: true, test: (r) => ((r.flags.floodLost ?? 0) > max ? 'failed' : r.won ? 'done' : undefined), prog: (r) => `${r.flags.floodLost ?? 0}/${max} drowned` });
export const keepAtLeast = (tag: string, n: number): Pred => ({ guard: true, test: (r) => (r.total(tag) && r.live(tag).length < n ? 'failed' : r.won ? 'done' : undefined), prog: (r) => `${r.live(tag).length} up` });
export const captureUnit = (tag: string, hpFrac = 0.3, rad = 5): Pred => ({
  test: (r) => {
    const [v] = r.live(tag) as Unit[]; if (!v) return r.total(tag) ? 'failed' : undefined;
    if (v.hp > v.maxHp * hpFrac) return undefined;
    v.inv = true; v.order.type = 'idle';
    return done(r.units().some((u) => ['squad', 'rpg', 'sniper', 'phantom'].includes(u.kind) && Math.hypot(u.x - v.x, u.z - v.z) < rad));
  },
  prog: (r) => { const [v] = r.live(tag) as Unit[]; return v ? `${Math.round(v.hp / v.maxHp * 100)}% hp` : ''; },
});
