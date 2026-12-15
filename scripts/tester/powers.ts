import { cloneBalance, type UnitKind } from '../../src/sim/config';
import { World } from '../../src/sim/world';
import type { Unit } from '../../src/sim/entities';

function spot(w: World) {
  let best = { x: 128, z: 128 }, bo = -1;
  for (let z = 40; z <= 216; z += 8) for (let x = 40; x <= 216; x += 8) {
    if (w.buildings.some((b) => Math.hypot(b.cx - x, b.cz - z) < 30) || w.points.some((p) => Math.hypot(p.x - x, p.z - z) < 20)) continue;
    let ok = 0; for (let dx = -30; dx <= 30; dx += 6) for (let dz = -6; dz <= 6; dz += 6) { const x2 = x + dx, z2 = z + dz; if (w.terrain.heightAt(x2, z2) > w.terrain.waterLevel + 1.5 && w.terrain.slopeAt(x2, z2, 3) < 0.3 && !w.nav.isBlocked(0, x2, z2)) ok++; }
    if (ok > bo) { bo = ok; best = { x, z }; }
  }
  return best;
}

function scenario(seed: number, kind: 'barrage' | 'carpet', layout: 'cluster' | 'spread' | 'line', unit: UnitKind, n: number) {
  const cfg = cloneBalance();
  const w = new World([{ name: 'A', human: false, team: 0 }, { name: 'B', human: false, team: 1 }], seed, cfg);
  w.emitFx = false; w.players[0].picks.push(kind);
  const s = spot(w);
  const T: Unit[] = [];
  for (let i = 0; i < n; i++) {
    let x = s.x, z = s.z;
    if (layout === 'cluster') { const a = (i / n) * 6.28; x += Math.cos(a) * 3; z += Math.sin(a) * 3; }
    if (layout === 'spread') { x += (i % 4) * 7 - 10; z += Math.floor(i / 4) * 8 - 8; }
    if (layout === 'line') { x += (i % 4) * 8 - 12; z += Math.floor(i / 4) * 5 - 5; }
    T.push(w.spawnUnit(unit, 1, x, z));
  }
  const before = T.reduce((a, u) => a + u.hp, 0);
  for (const u of T) u.order.type = 'idle';
  w.stop(T);
  const ok = kind === 'barrage' ? w.usePower(0, 'barrage', s.x, s.z) : w.usePower(0, 'carpet', s.x - 5, s.z, s.x + 85, s.z);
  if (!ok) throw new Error('power not used');
  const cost = cfg.powers[kind].worth;
  for (let i = 0; i < 30 * 25; i++) w.step(1 / 30);
  const hpLeft = T.reduce((a, u) => a + Math.max(0, u.hp), 0);
  const value = T.reduce((a, u) => a + cfg.units[unit].cost * (1 - Math.max(0, u.hp) / u.maxHp), 0);
  const alive = T.filter((u) => u.alive).length;
  return { value: Math.round(value), alive, lostPct: Math.round((1 - hpLeft / before) * 100), perCost: (value / cost).toFixed(2) };
}

const rows: [string, () => ReturnType<typeof scenario>][] = [];
for (const seed of [1, 2, 3]) {
  rows.push([`barrage 12 squad cluster s${seed}`, () => scenario(seed, 'barrage', 'cluster', 'squad', 12)]);
  rows.push([`barrage 12 squad spread s${seed}`, () => scenario(seed, 'barrage', 'spread', 'squad', 12)]);
  rows.push([`barrage 3 tank spread s${seed}`, () => scenario(seed, 'barrage', 'spread', 'tank', 3)]);
  rows.push([`carpet 12 squad line s${seed}`, () => scenario(seed, 'carpet', 'line', 'squad', 12)]);
  rows.push([`carpet 3 tank line s${seed}`, () => scenario(seed, 'carpet', 'line', 'tank', 3)]);
}
const agg = new Map<string, { v: number[]; a: number[]; l: number[] }>();
for (const [name, f] of rows) {
  const r = f(); const key = name.replace(/ s\d$/, '');
  const g = agg.get(key) ?? { v: [], a: [], l: [] }; g.v.push(r.value); g.a.push(r.alive); g.l.push(r.lostPct); agg.set(key, g);
}
for (const [k, g] of agg) {
  const m = (x: number[]) => (x.reduce((a, b) => a + b, 0) / x.length);
  console.log(`${k}: killedValue avg ${m(g.v).toFixed(0)} (per cost ${(m(g.v) / (k.startsWith('barrage') ? 350 : 550)).toFixed(2)}), survivors avg ${m(g.a).toFixed(1)}, hpLost% ${m(g.l).toFixed(0)}`);
}
