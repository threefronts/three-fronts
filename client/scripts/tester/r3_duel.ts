import { cloneBalance, type UnitKind, type BuildingType } from '../../src/sim/config';
import { World } from '../../src/sim/world';
const cfg0 = cloneBalance();
function spot(w: World) { for (let z = 60; z <= 200; z += 8) for (let x = 60; x <= 200; x += 8) {
  if (w.buildings.some((b) => Math.hypot(b.cx - x, b.cz - z) < 40) || w.points.some((p) => Math.hypot(p.x - x, p.z - z) < 25)) continue;
  let ok = true; for (let dx = -45; dx <= 45; dx += 5) { const h = w.terrain.heightAt(x + dx, z); if (h < 3.5 || w.terrain.slopeAt(x + dx, z, 3) > 0.25 || w.nav.isBlocked(0, x + dx, z)) ok = false; }
  if (ok) return { x, z }; } return { x: 128, z: 128 }; }
function fight(a: [UnitKind | BuildingType, number], b: [UnitKind, number], seed = 1, afac = 'aegis', bfac = 'aegis') {
  const w = new World([{ name: 'A', human: false, team: 0, faction: afac }, { name: 'B', human: false, team: 1, faction: bfac }], seed, cloneBalance(), 'valley'); w.emitFx = false;
  for (const u of w.units.slice()) u.alive = false; w.units = [];
  const s = spot(w); const isB = (cfg0.buildings as any)[a[0]] && !(cfg0.units as any)[a[0]];
  let costA = 0;
  for (let i = 0; i < a[1]; i++) { if (isB) { w.addBuilding(a[0] as BuildingType, 0, 0, s.x, s.z + i * 6 - a[1] * 3); costA += cfg0.buildings[a[0] as BuildingType].cost; } else { w.spawnUnit(a[0] as UnitKind, 0, s.x, s.z + i * 2.5 - a[1]); costA += w.players[0].defs[a[0] as UnitKind].cost; } }
  const dist = 50; let costB = 0;
  for (let i = 0; i < b[1]; i++) { w.spawnUnit(b[0], 1, s.x + dist, s.z + i * 2.5 - b[1]); costB += w.players[1].defs[b[0]].cost; }
  const A = w.units.filter((u) => u.owner === 0), Bu = w.units.filter((u) => u.owner === 1);
  if (A.length) w.orderMove(A, s.x + 25, s.z, true); w.orderMove(Bu, s.x - 10, s.z, true);
  for (let t = 0; t < 30 * 150; t++) { w.step(1 / 30); const la = w.units.filter((u) => u.owner === 0 && u.alive).length + (isB ? w.buildings.filter((x) => x.owner === 0 && !x.collapsed && x.type === a[0]).length : 0), lb = w.units.filter((u) => u.owner === 1 && u.alive).length; if (!la || !lb) break; }
  const la = w.units.filter((u) => u.owner === 0 && u.alive).length + (isB ? w.buildings.filter((x) => x.owner === 0 && !x.collapsed && x.type === a[0]).length : 0), lb = w.units.filter((u) => u.owner === 1 && u.alive).length;
  return `${a[1]}x${a[0]}($${costA}) vs ${b[1]}x${b[0]}($${costB}): A left ${la}, B left ${lb} @${w.time.toFixed(0)}s`;
}
const tests: [any, any][] = [[['squad',6],['tank',1]],[['squad',9],['tank',2]],[['rpg',3],['tank',1]],[['rpg',4],['tank',2]],[['squad',4],['rpg',4]],[['tank',2],['rpg',3]],[['tank',2],['squad',8]],[['squad',6],['squad',6]],[['heli',1],['tank',1]],[['rpg',3],['heli',1]],[['squad',6],['heli',1]],[['tank',1],['tank',1]],[['howitzer',1],['tank',1]],
 [['turret',1],['squad',5]],[['turret',1],['tank',1]],[['turret',1],['tank',2]],[['turret',1],['rpg',3]],[['bunker',1],['squad',5]],[['bunker',1],['tank',1]],[['bunker',1],['rpg',3]],[['rocketpit',1],['squad',5]],[['rocketpit',1],['tank',1]],[['rocketpit',1],['rpg',3]],[['rocketpit',2],['tank',2]]];
for (const [a, b] of tests) console.log(fight(a, b));
console.log('FACTION tank vs tank'); for (const [x,y] of [['aegis','dominion'],['aegis','militia'],['dominion','militia']]) console.log(x,y, fight(['tank',3],['tank',3],1,x,y));
