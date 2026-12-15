import { B } from './config';
import { Building } from './entities';
import { CELL } from './nav';
import type { World } from './world';
import { onBuildingDestroyed } from './world/general';

const colorOf: Record<string, number> = { hq: 0x8a8f95, barracks: 0x7d8a6a, factory: 0x8d8478, helipad: 0x9a9a9a, house: 0xb59a7e, hall: 0xa8a090 };

export function footprintCells(b: Building, nc: number, fn: (c: number, i: number, j: number) => void) {
  if (Math.abs(b.yaw) < 1e-4) {
    for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) fn(((b.gz / CELL) + j) * nc + (b.gx / CELL) + i, i, j);
    return;
  }
  const cs = Math.cos(b.yaw), sn = Math.sin(b.yaw), hw = b.w * B / 2, hd = b.d * B / 2;
  const ex = Math.abs(cs) * hw + Math.abs(sn) * hd, ez = Math.abs(sn) * hw + Math.abs(cs) * hd;
  const i0 = Math.max(0, Math.floor((b.cx - ex) / CELL)), i1 = Math.min(nc - 1, Math.floor((b.cx + ex) / CELL));
  const j0 = Math.max(0, Math.floor((b.cz - ez) / CELL)), j1 = Math.min(nc - 1, Math.floor((b.cz + ez) / CELL));
  for (let cj = j0; cj <= j1; cj++) for (let ci = i0; ci <= i1; ci++) {
    const dx = (ci + 0.5) * CELL - b.cx, dz = (cj + 0.5) * CELL - b.cz;
    const lx = dx * cs + dz * sn, lz = -dx * sn + dz * cs;
    if (Math.abs(lx) > hw || Math.abs(lz) > hd) continue;
    const bi = Math.min(b.w - 1, Math.max(0, Math.floor((lx + hw) / B)));
    const bj = Math.min(b.d - 1, Math.max(0, Math.floor((lz + hd) / B)));
    fn(cj * nc + ci, bi, bj);
  }
}

export function registerBuilding(w: World, b: Building) {
  const NC = w.nav.nc, cs = Math.cos(b.yaw), sn = Math.sin(b.yaw), hw = b.w * B / 2, hd = b.d * B / 2;
  let sum = 0, n = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const lx = i * hw, lz = j * hd;
    sum += w.terrain.heightAt(b.cx + lx * cs - lz * sn, b.cz + lx * sn + lz * cs); n++;
  }
  b.baseY = sum / n;
  const ex = Math.abs(cs) * hw + Math.abs(sn) * hd, ez = Math.abs(sn) * hw + Math.abs(cs) * hd;
  w.terrain.flatten(b.cx, b.cz, ex, ez, b.baseY, 3);
  w.bById.set(b.id, b);
  footprintCells(b, NC, (c) => { w.nav.bld[c] = b.id; w.nav.touch(c); });
  refreshAllColumns(w, b);
}

export function refreshAllColumns(w: World, b: Building) {
  const NC = w.nav.nc;
  footprintCells(b, NC, (c, i, j) => {
    let top = -1e9;
    for (let k = b.floors - 1; k >= 0; k--) if (b.alive[b.idx(i, j, k)]) { top = b.baseY + (k + 1) * b.fh; break; }
    w.nav.top[c] = top;
    if (top < 0 && b.collapsed) { w.nav.bld[c] = -1; w.nav.touch(c); }
  });
}

export function refreshColumn(w: World, b: Building, i: number, j: number) {
  if (Math.abs(b.yaw) >= 1e-4) { refreshAllColumns(w, b); return; }
  const NC = w.nav.nc;
  const c = ((b.gz / CELL) + j) * NC + (b.gx / CELL) + i;
  let top = -1e9;
  for (let k = b.floors - 1; k >= 0; k--) if (b.alive[b.idx(i, j, k)]) { top = b.baseY + (k + 1) * b.fh; break; }
  w.nav.top[c] = top;
  if (top < 0 && b.collapsed) { w.nav.bld[c] = -1; w.nav.touch(c); }
}

export function blockAt(w: World, x: number, y: number, z: number): [Building, number] | null {
  const NC = w.nav.nc;
  if (x < 0 || z < 0) return null;
  const ci = (x / CELL) | 0, cj = (z / CELL) | 0;
  if (ci >= NC || cj >= NC) return null;
  const id = w.nav.bld[cj * NC + ci]; if (id < 0) return null;
  const b = w.bById.get(id); if (!b) return null;
  let i: number, j: number;
  if (Math.abs(b.yaw) < 1e-4) {
    i = ci - b.gx / CELL; j = cj - b.gz / CELL;
  } else {
    const cs = Math.cos(b.yaw), sn = Math.sin(b.yaw), dx = x - b.cx, dz = z - b.cz;
    i = Math.floor((dx * cs + dz * sn) / B + b.w / 2);
    j = Math.floor((-dx * sn + dz * cs) / B + b.d / 2);
  }
  const k = Math.floor((y - b.baseY) / b.fh);
  if (k < 0 || k >= b.floors || i < 0 || j < 0 || i >= b.w || j >= b.d) return null;
  const idx = b.idx(i, j, k);
  return b.alive[idx] ? [b, idx] : null;
}

function decode(b: Building, idx: number): [number, number, number] {
  const k = idx % b.floors, ij = (idx / b.floors) | 0; return [ij % b.w, (ij / b.w) | 0, k];
}

export function killBlock(w: World, b: Building, idx: number, silent = false) {
  if (!b.alive[idx]) return;
  b.alive[idx] = 0; b.hp[idx] = 0; b.aliveCount--; b.dirty = true; b.lastHit = w.time;
  const [i, j, k] = decode(b, idx); const [x, y, z] = b.blockPos(i, j, k);
  if (w.emitFx) { const ox = x - b.cx, oz = z - b.cz, ol = Math.hypot(ox, oz) || 1; w.emit({ t: 'debris', x, y, z, n: silent ? 3 : 2, color: colorOf[b.type] ?? 0x999999, b: b.type, dx: ox / ol, dz: oz / ol }); }
  if (k === 0) w.terrain.raise(x, z, 2.2, 0.18);
  refreshColumn(w, b, i, j);
  if (!silent) for (const u of [...b.garrison]) w.damageUnit(u, w.cfg.garrison.blockCasualty, -1);
}

function supported(b: Building, i: number, j: number, k: number): boolean {
  if (k === 0 || b.alive[b.idx(i, j, k - 1)]) return true;
  let n = 0;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x = i + dx, z = j + dz;
    if (x < 0 || z < 0 || x >= b.w || z >= b.d) continue;
    if (b.alive[b.idx(x, z, k)] && (k === 0 || b.alive[b.idx(x, z, k - 1)])) n++;
  }
  return n >= 2;
}

export function settle(w: World, b: Building) {
  for (let pass = 0; pass < b.floors; pass++) {
    let changed = false;
    for (let k = 1; k < b.floors; k++) for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) {
      const idx = b.idx(i, j, k);
      if (b.alive[idx] && !supported(b, i, j, k)) { killBlock(w, b, idx, true); changed = true; }
    }
    if (!changed) break;
  }
}

export function damageBlocks(w: World, b: Building, x: number, y: number, z: number, r: number, dmg: number, by = -1) {
  if (b.dead) return;
  dmg *= w.cfg.combat.buildingDamageScale;
  const reach = r + 1.4; let hit = false;
  for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) for (let k = 0; k < b.floors; k++) {
    const idx = b.idx(i, j, k); if (!b.alive[idx]) continue;
    const [bx, by, bz] = b.blockPos(i, j, k);
    const d = Math.hypot(bx - x, (by - y) * 0.8, bz - z); if (d > reach) continue;
    b.hp[idx] -= dmg * (1 - d / reach * 0.8); hit = true; b.dirty = true;
    if (b.hp[idx] <= 0) killBlock(w, b, idx);
  }
  if (!hit) return;
  b.lastHit = w.time; if (by >= 0) b.lastBy = by;
  settle(w, b);
  if (b.frac < w.cfg.combat.collapseFraction && b.collapseT < 0) b.collapseT = 0;
}

const HP_DRIFT_SLACK = 0.5;
export const damaged = (b: Building) => { if (b.aliveCount < b.total) return true; const L = b.level - HP_DRIFT_SLACK; for (let i = 0; i < b.total; i++) if (b.hp[i] < L) return true; return false; };
export const needsWork = (b: Building) => !b.dead && (!b.done || damaged(b));

export function repairBlocks(w: World, b: Building, amount: number) {
  const L = b.level;
  for (let k = 0; k < b.floors; k++) for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) {
    const idx = b.idx(i, j, k);
    if (b.alive[idx]) { if (b.hp[idx] >= L - 0.5) continue; b.hp[idx] = Math.min(L, b.hp[idx] + amount); b.dirty = true; return; }
    if (k > 0 && !b.alive[b.idx(i, j, k - 1)]) continue;
    b.alive[idx] = 1; b.hp[idx] = Math.min(L, amount); b.aliveCount++; b.dirty = true; refreshColumn(w, b, i, j); w.navDirty = true; return;
  }
}

export function growBlocks(b: Building, frac: number) {
  const add = frac * b.maxBlockHp, m = b.maxBlockHp;
  for (let i = 0; i < b.total; i++) if (b.alive[i]) b.hp[i] = Math.min(m, b.hp[i] + add);
}

export function stepCollapse(w: World, b: Building, dt: number) {
  b.collapseT += dt;
  const lvl = b.floors - 1 - Math.floor(b.collapseT / 0.45);
  for (let k = Math.max(lvl, 0); k < b.floors; k++)
    for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) { const idx = b.idx(i, j, k); if (b.alive[idx]) killBlock(w, b, idx, true); }
  if (lvl <= 0 && b.aliveCount === 0 || b.collapseT > b.floors * 0.45 + 0.5) finalize(w, b);
}

function finalize(w: World, b: Building) {
  for (let idx = 0; idx < b.total; idx++) if (b.alive[idx]) killBlock(w, b, idx, true);
  b.collapsed = true; b.dirty = true;
  if (b.owner >= 0) w.players[b.owner].tally.bldLost++;
  onBuildingDestroyed(w, b);
  w.onBuildingLost(b);
  for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) refreshColumn(w, b, i, j);
  w.terrain.raise(b.cx, b.cz, Math.max(b.w, b.d) * B * 0.55, 0.55);
  const dmg = w.cfg.garrison.collapseDamage;
  for (const u of [...b.garrison]) {
    w.ejectUnit(u, b);
    w.damageUnit(u, u.maxHp * dmg, -1);
  }
  w.navDirty = true;
  if (w.emitFx) w.emit({ t: 'collapse', x: b.cx, y: b.baseY, z: b.cz, r: b.radius, b: b.type });
  if (b.type === 'hq') w.checkVictory();
}
