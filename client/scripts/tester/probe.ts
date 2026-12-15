import { cloneBalance } from '../../src/sim/config';
import { World } from '../../src/sim/world';
const w = new World([{ name: 'A', human: false, team: 0 }, { name: 'B', human: false, team: 1 }], 1, cloneBalance());
let water = 0, slope = 0, blk = 0, n = 0; let hs: number[] = [];
for (let z = 40; z <= 216; z += 12) for (let x = 40; x <= 216; x += 12) { n++; const h = w.terrain.heightAt(x, z); hs.push(h); if (h < w.terrain.waterLevel + 1.5) water++; if (w.terrain.slopeAt(x, z, 3) > 0.3) slope++; if (w.nav.isBlocked(0, x, z)) blk++; }
console.log({ n, water, slope, blk, water_level: w.terrain.waterLevel, hmin: Math.min(...hs), hmax: Math.max(...hs), sampleSlope: w.terrain.slopeAt(128, 128, 3) });
