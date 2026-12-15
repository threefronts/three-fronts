import type { ViewBuilding, ViewUnit } from '../../client/client';
import { B, carrySeats } from '../../sim/config';
import type { Ctx } from '../ctx';
import { classic, factionOf } from '../ctx';

export const mineOf = (c: Ctx) => c.client.units.filter((u) => c.sel.has(u.id));
export const howitzersSelected = (c: Ctx) => [...c.sel].some((id) => { const u = c.client.unitById.get(id); return u?.owner === c.me && (u.kind === 'howitzer' || u.kind === 'chinook'); });
export const seats = (c: Ctx, u: ViewUnit) => carrySeats(c.cfg, u.kind, factionOf(c, u.owner)?.id ?? '');
export const airborne = (u: ViewUnit) => u.kind === 'heli' || (u.kind === 'chinook' && u.deploy < 2);
export const myTeam = (c: Ctx) => c.client.players[c.me]?.team ?? 0;
export const isEnemyBuilding = (c: Ctx, b: ViewBuilding) => b.team >= 0 ? b.team !== myTeam(c) : b.gTeam >= 0 && b.gTeam !== myTeam(c);
export const hasHabit = (c: Ctx, fid: string) => !classic(c) && factionOf(c)?.id === fid;
export const hurt = (b: ViewBuilding) => b.state === 0 && (b.frac < 1 || b.dmg.some((d) => d > 0));
export const workable = (c: Ctx, b: ViewBuilding) => (b.owner === c.me && b.construct < 1) || ((b.owner === c.me || b.owner < 0) && hurt(b));
export const trainTarget = (c: Ctx) => { const b = c.selB !== null ? c.client.bById.get(c.selB) : undefined; return b && b.owner === c.me && b.state === 0 && b.construct >= 1 ? b.id : undefined; };
export const rallyTarget = (c: Ctx) => { const id = trainTarget(c), b = id !== undefined ? c.client.bById.get(id) : undefined; return b && (b.type === 'tunnel' || Object.values(c.cfg.units).some((u) => u.producedBy.includes(b.type as 'hq'))) ? id : undefined; };
export const ownHq = (c: Ctx) => c.client.buildings.find((b) => b.type === 'hq' && b.owner === c.me);
export const rubbleAt = (c: Ctx, x: number, z: number) => c.client.buildings.find((b) => b.state === 2 && !b.spent && x >= b.gx && x <= b.gx + b.w * B && z >= b.gz && z <= b.gz + b.d * B && c.client.explored(b.cx, b.cz));
