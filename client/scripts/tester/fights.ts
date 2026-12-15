import { cloneBalance, type UnitKind } from '../../src/sim/config';
import { World } from '../../src/sim/world';
import type { Unit, Building } from '../../src/sim/entities';

const kinds: UnitKind[] = ['squad', 'tank', 'howitzer', 'heli'];
const BUDGET = 1200;
const MAX_T = 240;
const seeds = [1, 2, 3];

type Stat = { shots: number; hits: number; dmg: number };
const stats = new Map<World, Stat[]>();
function mkWorld(seed: number) {
  const cfg = cloneBalance(); cfg.terrain.craterScale = +(process.env.CS ?? 1);
  const w = new World([{ name: 'A', human: false, team: 0 }, { name: 'B', human: false, team: 1 }], seed, cfg);
  w.emitFx = false;
  const st: Stat[] = [{ shots: 0, hits: 0, dmg: 0 }, { shots: 0, hits: 0, dmg: 0 }];
  stats.set(w, st);
  const sp = w.spawnProj.bind(w);
  w.spawnProj = (p) => { st[p.owner].shots++; sp(p); };
  const du = w.damageUnit.bind(w);
  w.damageUnit = (u, dmg, by) => { if (u.alive && dmg > 0 && by >= 0) { st[by].hits++; st[by].dmg += Math.min(dmg, u.hp); } du(u, dmg, by); };
  return w;
}
const acc = (w: World, o: number) => { const s = stats.get(w)![o]; return s.shots ? `${(s.dmg).toFixed(0)}dmg/${s.shots}shots(${(100 * s.hits / s.shots).toFixed(0)}%hit)` : '0shots'; };

function findSpot(w: World) {
  let best = { x: 128, z: 128 }, bestOk = -1;
  for (let z = 40; z <= 216; z += 8) for (let x = 40; x <= 216; x += 8) {
    if (w.buildings.some((b) => Math.hypot(b.cx - x, b.cz - z) < 30) || w.points.some((p) => Math.hypot(p.x - x, p.z - z) < 20)) continue;
    let ok = 0, n = 0;
    for (let dx = -30; dx <= 30; dx += 6) for (let dz = -6; dz <= 6; dz += 6) {
      n++; const x2 = x + dx, z2 = z + dz;
      if (w.terrain.heightAt(x2, z2) > w.terrain.waterLevel + 1.5 && w.terrain.slopeAt(x2, z2, 3) < 0.3 && !w.nav.isBlocked(0, x2, z2)) ok++;
    }
    if (ok > bestOk) { bestOk = ok; best = { x, z }; }
  }
  return best;
}

const alive = (w: World, owner: number) => w.units.filter((u) => u.owner === owner && u.alive);
const value = (us: Unit[]) => us.reduce((s, u) => s + u.maxHp, 0);

function duel(seed: number, ka: UnitKind, na: number, kb: UnitKind, nb: number) {
  const w = mkWorld(seed); const s = findSpot(w);
  const A: Unit[] = [], B: Unit[] = [];
  for (let i = 0; i < na; i++) A.push(w.spawnUnit(ka, 0, s.x - 25 + (i % 4) * 2.5, s.z + Math.floor(i / 4) * 2.5 - 2));
  for (let i = 0; i < nb; i++) B.push(w.spawnUnit(kb, 1, s.x + 25 - (i % 4) * 2.5, s.z + Math.floor(i / 4) * 2.5 - 2));
  w.orderMove(A, s.x + 25, s.z, true); w.orderMove(B, s.x - 25, s.z, true);
  let t = 0;
  while (t < MAX_T) {
    w.step(1 / 30); t = w.time;
    const a = alive(w, 0).length, b = alive(w, 1).length;
    if (a === 0 || b === 0) break;
    if (A.some((u) => u.alive) && B.some((u) => u.alive)) continue;
  }
  const a = alive(w, 0), b = alive(w, 1);
  const winner = a.length && !b.length ? 'A' : b.length && !a.length ? 'B' : a.length || b.length ? 'timeout' : 'mutual';
  const hpA = value(a) / value(A) * 100, hpB = value(b) / value(B) * 100;
  return { winner, t: t.toFixed(0), survA: a.length, survB: b.length, hpA: hpA.toFixed(0), hpB: hpB.toFixed(0), sA: acc(w, 0), sB: acc(w, 1) };
}

function garrisonDuel(seed: number, attacker: UnitKind, n: number) {
  const w = mkWorld(seed); const s = findSpot(w);
  const house: Building = w.addBuilding('house', 1, 1, s.x, s.z);
  const sq = w.spawnUnit('squad', 1, s.x + 3, s.z + 3);
  w.orderGarrison([sq], house);
  for (let i = 0; i < 30 * 20 && !sq.garrison; i++) w.step(1 / 30);
  const garrisoned = !!sq.garrison;
  const A: Unit[] = [];
  for (let i = 0; i < n; i++) A.push(w.spawnUnit(attacker, 0, s.x - 25 + (i % 3) * 3, s.z + Math.floor(i / 3) * 3 - 3));
  w.orderAttack(A, house);
  let t = 0;
  while (t < MAX_T) {
    w.step(1 / 30); t = w.time;
    if (house.dead || A.every((u) => !u.alive)) break;
  }
  return { garrisoned, houseDown: house.dead, t: t.toFixed(0), sqAlive: sq.alive, attackersAlive: A.filter((u) => u.alive).length };
}

const cnt = (k: UnitKind) => Math.floor(BUDGET / cloneBalance().units[k].cost);
console.log('budget', BUDGET, 'counts', Object.fromEntries(kinds.map((k) => [k, cnt(k)])));
for (const ka of kinds) for (const kb of kinds) {
  const rs = seeds.map((s) => duel(s, ka, cnt(ka), kb, cnt(kb)));
  const sum = rs.map((r) => `${r.winner}@${r.t}s(${r.survA}v${r.survB})`).join(' ');
  console.log(`${ka}x${cnt(ka)} vs ${kb}x${cnt(kb)}: ${sum}  [A ${rs[0].sA} | B ${rs[0].sB}]`);
}
for (const ka of kinds) {
  const rs = seeds.map((s) => garrisonDuel(s, ka, ka === 'howitzer' ? 2 : 1));
  console.log(`garrison-house vs ${ka}${ka === 'howitzer' ? 'x2' : 'x1'}: ` + rs.map((r) => `garr=${r.garrisoned} houseDown=${r.houseDown}@${r.t}s sqAlive=${r.sqAlive} atk=${r.attackersAlive}`).join(' | '));
}
