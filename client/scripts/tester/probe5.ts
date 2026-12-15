import { cloneBalance } from '../../src/sim/config';
import { World } from '../../src/sim/world';
const w = new World([{ name: 'A', human: false, team: 0 }, { name: 'B', human: false, team: 1 }], 1, cloneBalance());
w.emitFx = false;
const s = { x: 104, z: 56 };
const A = w.spawnUnit('tank', 0, s.x - 25, s.z - 2);
const B = w.spawnUnit('tank', 1, s.x + 25, s.z - 2);
const sp = w.spawnProj.bind(w);
let logged = false;
w.spawnProj = (p) => {
  sp(p);
  if (!logged) { logged = true; console.log(`fire from (${A.x.toFixed(1)},${A.y.toFixed(1)}) target tank (${B.x.toFixed(1)},${B.y.toFixed(1)}) proj v=(${p.vx.toFixed(1)},${p.vy.toFixed(1)},${p.vz.toFixed(1)}) dmg=${p.dmg} splash=${p.splash}`); }
};
A.order.type = 'attack'; A.order.target = B;
w.units.push(); 
for (let i = 0; i < 30 * 3 && !logged; i++) w.step(1 / 30);
const pr = w.projectiles[0];
console.log('projectile count', w.projectiles.length);
for (let i = 0; i < 40 && w.projectiles.length; i++) {
  const p = w.projectiles[0];
  console.log(`tick${i} pos(${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}) ground=${w.terrain.heightAt(p.x, p.z).toFixed(2)} life=${p.life.toFixed(2)}`);
  w.step(1 / 30);
}
