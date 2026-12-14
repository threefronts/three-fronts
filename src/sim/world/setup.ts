import type { PointKind, UnitKind } from '../config';
import { CapturePoint, Unit, type Player } from '../entities';
import { localUnit } from '../factions';
import type { World } from '../world';
import { addBuilding } from './construction';
import { spawnUnit } from './units';

export function addPoint(w: World, k: PointKind, x: number, z: number, stock: number) {
  const p = new CapturePoint(k, x, z); p.baseY = w.terrain.heightAt(x, z); if (k === 'supply') p.stock = p.maxStock = stock; w.points.push(p);
}

export function buildBase(w: World, p: Player) {
  addBuilding(w, 'hq', p.id, p.team, p.baseX, p.baseZ);
  const sx = Math.sign(w.size / 2 - p.baseX) || 1, sz = Math.sign(w.size / 2 - p.baseZ) || 1;
  for (let i = 0; i < w.cfg.build.startSquads; i++) { const u = spawnUnit(w, 'squad', p.id, p.baseX + sx * (10 + i * 2.2), p.baseZ + sz * 9); u.heading = Math.atan2(sz, sx); }
  const bk = localUnit(p.faction, 'builder');
  for (let i = 0; i < w.cfg.build.startBuilders; i++) spawnUnit(w, bk, p.id, p.baseX + sx * (10 + i * 3), p.baseZ - sz * 9);
  for (let i = 0; i < w.cfg.supply.startTrucks; i++) spawnUnit(w, 'truck', p.id, p.baseX - sx * (8 + i * 3), p.baseZ + sz * 11);
}

export function spawnScrapyard(w: World) {
  const kinds: UnitKind[] = ['tank', 'apc', 'howitzer', 'jeep', 'tank', 'apc', 'jeep', 'howitzer'];
  const cx = w.size / 2, cz = w.size / 2;
  for (let i = 0; i < kinds.length; i++) {
    const a = (i / kinds.length) * Math.PI * 2 + 0.35, r = 14 + (i % 3) * 11;
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    if (w.terrain.heightAt(x, z) <= w.terrain.waterLevel + 0.3) continue;
    const k = kinds[i], d = w.cfg.units[k];
    const u = new Unit(k, 0, -1, x, z, d.hp, d.armor);
    u.alive = false; u.hp = 0; u.heading = a + 1.1; u.y = w.terrain.heightAt(x, z);
    u.wreckT = 999; u.scrap = Math.round(d.cost * w.cfg.fx.scrap.wreck);
    w.wrecks.push(u);
  }
}
