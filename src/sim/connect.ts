import { CELL } from './nav';
import { smooth } from './rng';
import type { World } from './world';

const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function flood(w: World, sx: number, sz: number, cls: 0 | 1 = 0) {
  const NC = w.nav.nc, bl = w.nav.blocked[cls], seen = new Uint8Array(NC * NC), q: number[] = [];
  const s = w.nav.nearestOpen(cls, sx, sz); if (!s) return seen;
  seen[s[1] * NC + s[0]] = 1; q.push(s[1] * NC + s[0]);
  for (let h = 0; h < q.length; h++) {
    const c = q[h], cx = c % NC, cz = (c / NC) | 0;
    for (const [dx, dz] of D4) { const x = cx + dx, z = cz + dz; if (x < 0 || z < 0 || x >= NC || z >= NC) continue; const k = z * NC + x; if (!seen[k] && !bl[k]) { seen[k] = 1; q.push(k); } }
  }
  return seen;
}

function dropBuildingsOn(w: World, x0: number, z0: number, x1: number, z1: number, half: number) {
  const hit = (b: { gx: number; gz: number; w: number; d: number }) => {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 2);
    for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; if (x > b.gx - half && x < b.gx + b.w * 2 + half && z > b.gz - half && z < b.gz + b.d * 2 + half) return true; }
    return false;
  };
  const NC = w.nav.nc;
  for (const b of w.buildings.slice()) {
    if (b.owner >= 0 || !hit(b)) continue;
    for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) { const c = (b.gz / CELL + j) * NC + b.gx / CELL + i; w.nav.bld[c] = -1; w.nav.top[c] = -1e9; w.nav.touch(c); }
    w.buildings.splice(w.buildings.indexOf(b), 1); w.bById.delete(b.id);
  }
}

function carve(w: World, x0: number, z0: number, x1: number, z1: number) {
  const t = w.terrain, N = t.n, h0 = Math.max(t.heightAt(x0, z0), t.waterLevel + 0.9), h1 = Math.max(t.heightAt(x1, z1), t.waterLevel + 0.9);
  const len = Math.hypot(x1 - x0, z1 - z0), steps = Math.ceil(len), R = 5;
  dropBuildingsOn(w, x0, z0, x1, z1, 4);
  for (let s = 0; s <= steps; s++) {
    const f = s / steps, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f, h = h0 + (h1 - h0) * f;
    for (let j = Math.max(0, Math.floor(z - R)); j <= Math.min(N - 1, Math.ceil(z + R)); j++) for (let i = Math.max(0, Math.floor(x - R)); i <= Math.min(N - 1, Math.ceil(x + R)); i++) {
      const d = Math.hypot(i - x, j - z); if (d > R) continue;
      const k = j * N + i, a = 1 - smooth(R * 0.45, R, d); t.h[k] += (h - t.h[k]) * a;
      if (w.map.biome !== 'desert' && d < R * 0.5 && t.paved[k] < 0.3) t.paved[k] = 0.3;
    }
  }
  t.markDirty();
}

export function unreachable(w: World, cls: 0 | 1 = 0) {
  const targets = [...w.players.map((p) => [p.baseX, p.baseZ] as const), ...w.points.map((p) => [p.x, p.z] as const)];
  const cell = (v: number) => Math.max(0, Math.min(w.nav.nc - 1, (v / CELL) | 0)), NC = w.nav.nc;
  const seen = flood(w, cell(w.players[0].baseX), cell(w.players[0].baseZ), cls);
  const lost = targets.filter(([x, z]) => { const o = w.nav.nearestOpen(cls, cell(x), cell(z)); return !o || !seen[o[1] * NC + o[0]]; });
  return { seen, lost };
}

export function ensureConnected(w: World) {
  for (let it = 0; it < 40; it++) {
    const { seen, lost } = unreachable(w, 0), NC = w.nav.nc;
    if (!lost.length) return;
    const [x, z] = lost[0]; let best = 1e9, bx = 0, bz = 0;
    for (let k = 0; k < seen.length; k += 2) if (seen[k]) { const cx = (k % NC) * CELL, cz = ((k / NC) | 0) * CELL, d = Math.hypot(cx - x, cz - z); if (d < best) { best = d; bx = cx; bz = cz; } }
    if (best >= 1e9) return;
    carve(w, x, z, bx, bz); w.nav.rebuild();
  }
}
