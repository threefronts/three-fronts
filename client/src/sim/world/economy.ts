import { POWERS, sellValue } from '../config';
import { addCp } from './general';
import type { Building, Unit } from '../entities';
import { farmIncome } from '../habits';
import type { World } from '../world';
import { ejectUnit } from './garrison';
import { cancelResearch } from './research';
import { unitCost } from './units';

export const gridSpeed = (w: World, pid: number) => w.points.reduce((m, pt) => m + (pt.owner >= 0 && pt.ownerPlayer === pid ? w.cfg.points[pt.kind].speed ?? 0 : 0), 1);

export function sellBuilding(w: World, pid: number, bid: number): boolean {
  const b = w.bById.get(bid), p = w.players[pid];
  if (!b || !p || b.owner !== pid || b.dead || b.collapseT >= 0) return false;
  for (const u of b.garrison.slice()) ejectUnit(w, u, b);
  for (const q of b.queue) p.money += q.paid ?? unitCost(w, pid, q.kind);
  cancelResearch(w, pid, bid);
  b.queue = []; p.money += sellValue(w.cfg, b.type) * (b.done ? 1 : b.construct);
  b.collapseT = 0; w.navDirty = true; return true;
}

export function buildingIncome(w: World, b: Building) {
  const base = b.type === 'farm' ? farmIncome(w, b) : w.cfg.buildings[b.type].income ?? 0;
  return base + (b.type === 'market' || b.type === 'farm' ? w.players[b.owner]?.eff.marketIncome ?? 0 : 0);
}

export const repairs = (b: Building) => b.type === 'hq' || b.type === 'helipad' || ((b.type === 'dropzone' || b.type === 'recoverybay') && b.done);

export function stepEconomy(w: World, dt: number) {
  const er = w.cfg.economy, ps = w.players, incs = ps.map(() => er.hqIncome), rep: Building[] = [];
  for (const pt of w.points) if (pt.owner >= 0 && ps[pt.ownerPlayer]) { incs[pt.ownerPlayer] += w.cfg.points[pt.kind].income; if (pt.kind !== 'supply') addCp(w, pt.ownerPlayer, w.cfg.general.point * dt); }
  for (const p of ps) p.uplink = false;
  for (const b of w.buildings) {
    if (repairs(b)) rep.push(b);
    if (b.owner < 0 || !b.done || b.dead) continue;
    if (b.type === 'uplink') ps[b.owner].uplink = true;
    incs[b.owner] += buildingIncome(w, b);
  }
  for (const p of ps) {
    if (p.defeated) { p.income = 0; continue; }
    const inc = incs[p.id] * p.eff.income; p.income = inc + p.gatherRate; p.money += inc * dt; p.earned += inc * dt;
    for (const k of POWERS) p.cd[k] = Math.max(0, p.cd[k] - dt); p.heroCd = Math.max(0, p.heroCd - dt);
  }
  for (const u of w.units) {
    if (!u.alive || u.hp >= u.maxHp) continue;
    if (u.garrison?.type === 'tunnel') { u.hp = Math.min(u.maxHp, u.hp + u.maxHp * er.tunnelHeal * dt); continue; }
    if (u.garrison) continue;
    const p = ps[u.owner];
    for (const b of rep) if (b.owner === p.id && !b.dead && Math.hypot(b.cx - u.x, b.cz - u.z) < er.repairRadius) { u.hp = Math.min(u.maxHp, u.hp + u.maxHp * er.repairRate * p.eff.repairRate * dt); break; }
  }
}

export function measureGatherRate(w: World, dt: number) {
  w.gatherT += dt;
  if (w.gatherT >= 5) { for (const p of w.players) { p.gatherRate = p.gatherRate * 0.5 + (p.gathered / w.gatherT) * 0.5; p.gathered = 0; } w.gatherT = 0; }
}

export function stepPoints(w: World, dt: number) {
  w.pointT += dt; if (w.pointT < 0.25) return;
  const step = w.pointT; w.pointT = 0;
  for (const p of w.points) {
    if (p.kind === 'supply') continue;
    const def = w.cfg.points[p.kind], present = new Map<number, number>(); let first = -1;
    w.hash.each<Unit>(p.x, p.z, def.radius, (u) => {
      if (!u.alive || u.armor === 'air' || Math.hypot(u.x - p.x, u.z - p.z) > def.radius) return;
      present.set(u.team, (present.get(u.team) ?? 0) + 1); if (first < 0) first = u.owner;
    });
    for (const b of w.buildings) if (b.garrison.length && Math.hypot(b.cx - p.x, b.cz - p.z) < def.radius) present.set(b.gTeam, (present.get(b.gTeam) ?? 0) + 2);
    const rate = step / def.captureTime;
    if (present.size === 1) {
      const [team, n] = [...present][0], r = rate * Math.min(2, 0.6 + n * 0.25);
      if (p.owner === team) { p.prog = 0; continue; }
      if (p.capTeam !== team) { p.prog -= r; if (p.prog <= 0) { p.prog = 0; p.capTeam = team; } }
      else { p.prog += r; if (p.prog >= 1) {
        p.owner = team; p.prog = 0; p.ownerPlayer = w.units.find((u) => u.team === team && u.owner >= 0 && Math.hypot(u.x - p.x, u.z - p.z) < def.radius)?.owner ?? first;
        const pl = w.players[p.ownerPlayer], bonus = p.claimed || !pl ? 0 : def.bonus; p.claimed = true; if (pl) pl.tally.captures++;
        if (bonus) { pl.money += bonus; pl.earned += bonus; if (pl.human) w.say(pl.id, `+$${bonus} first-capture bonus`); }
        w.emit({ t: 'captured', x: p.x, z: p.z, team, owner: p.ownerPlayer });
      } }
    } else if (present.size === 0 && p.prog > 0) p.prog = Math.max(0, p.prog - rate * 0.3);
  }
}
