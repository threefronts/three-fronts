import { B, canBuildWith, type BuildingType } from '../config';
import { Building, Unit } from '../entities';
import { growBlocks, needsWork, registerBuilding } from '../buildings';
import { buildRequires, paletteOf } from '../factions';
import { checkPlacement, inSight, type PlaceEnv } from '../placement';
import type { World } from '../world';
import { release, tunnels } from './garrison';
import { gridSpeed } from './economy';

export function hasBuilding(w: World, pid: number, type: BuildingType) {
  return w.buildings.some((b) => b.owner === pid && b.type === type && b.done && !b.dead);
}

export function buildEnv(w: World): PlaceEnv {
  return {
    terrain: w.terrain, gap: w.cfg.build.gap,
    rects: w.buildings.filter((b) => !b.collapsed).map((b) => ({
      x0: b.gx, z0: b.gz, x1: b.gx + b.w * B, z1: b.gz + b.d * B,
      cx: b.cx, cz: b.cz, hw: b.w * B / 2, hd: b.d * B / 2, yaw: b.yaw,
    })),
    points: w.points.map((p) => ({ x: p.x, z: p.z, r: w.cfg.points[p.kind].radius })),
  };
}

export function canConstruct(w: World, pid: number, type: BuildingType) {
  const p = w.players[pid];
  return !!p && paletteOf(p.faction, !w.skirmish).includes(type) && w.allows(pid, 'buildings', type);
}

export function placeBuilding(w: World, pid: number, type: BuildingType, x: number, z: number, builderIds: number[] = [], rot = false, queue = false, dir?: number, yaw?: number): Building | null {
  const p = w.players[pid], d0 = w.cfg.buildings[type];
  const hasYaw = yaw !== undefined && Number.isFinite(yaw);
  const useRot = !hasYaw && rot;
  const d = useRot ? { ...d0, w: d0.d, d: d0.w } : d0, cost = Math.round(d.cost * (p?.eff.buildCost ?? 1));
  const angle = hasYaw ? yaw! : 0;
  if (!p || p.defeated || !canConstruct(w, pid, type) || p.money < cost) return null;
  if (buildRequires(p.faction, type, !w.skirmish).some((req) => !hasBuilding(w, pid, req))) return null;
  const r = checkPlacement(buildEnv(w), d.w, d.d, x, z, angle); if (!r.ok || !inSight((sx, sz) => w.visible(p.team, sx, sz), r.cx, r.cz, d.w, d.d)) return null;
  const crew = pickBuilders(w, pid, builderIds, r.cx, r.cz); if (!crew.length) return null;
  p.money -= cost; p.spent += cost;
  const b = addBuilding(w, type, pid, p.team, r.cx, r.cz, useRot, angle); b.construct = 0; b.buildTime = d.buildTime * p.eff.buildTime; b.hp.fill(b.level);
  if (dir !== undefined && Number.isFinite(dir)) b.dir = dir;
  else if (hasYaw) b.dir = angle + Math.PI / 2;
  w.navDirty = true; w.emit({ t: 'construct', x: b.cx, z: b.cz, owner: pid });
  orderBuild(w, crew, b, queue);
  return b;
}

export function pickBuilders(w: World, pid: number, ids: number[], x: number, z: number): Unit[] {
  const mine = w.units.filter((u) => u.alive && u.owner === pid && canBuildWith(u.kind));
  const chosen = mine.filter((u) => ids.includes(u.id));
  if (chosen.length) return chosen;
  const free = mine.filter((u) => (!u.garrison || u.garrison.type === 'tunnel') && !u.ride && (u.order.type !== 'build' || !u.order.building || u.order.building.done));
  const exits = tunnels(w, pid), gap = (u: Unit) => (u.garrison ? Math.min(...exits.map((t) => Math.hypot(t.cx - x, t.cz - z)), 1e4) : Math.hypot(u.x - x, u.z - z)) + (u.order.type === 'harvest' ? 40 : 0);
  free.sort((a, b) => gap(a) - gap(b));
  return free.slice(0, 1);
}

export function orderBuild(w: World, us: Unit[], b: Building, queue = false) {
  for (const u of us) {
    if (!canBuildWith(u.kind)) continue;
    const o = u.order;
    if (queue && o.type === 'build' && o.building && needsWork(o.building)) { if (o.building !== b && !o.queue.includes(b)) o.queue.push(b); continue; }
    o.queue = []; setBuild(w, u, b);
  }
}

export function advanceBuild(w: World, u: Unit) {
  const o = u.order; let n: Building | undefined;
  while ((n = o.queue.shift()) && !needsWork(n));
  if (n) setBuild(w, u, n); else { o.type = 'idle'; o.building = null; }
}

function setBuild(w: World, u: Unit, b: Building) {
  release(w, u, b.cx, b.cz);
  const o = u.order; o.type = 'build'; o.building = b; o.target = null; o.x = b.cx; o.z = b.cz; o.field = w.nav.field(0, b.cx, b.cz); u.target = null;
}

export function addBuilding(w: World, type: BuildingType, owner: number, team: number, cx: number, cz: number, rot = false, yaw = 0) {
  const d = w.cfg.buildings[type];
  const b = new Building(type, owner, team, cx, cz, rot ? d.d : d.w, rot ? d.w : d.d, d.floors, d.blockHp * (w.players[owner]?.eff.buildingHp ?? 1), d.capacity, yaw);
  w.buildings.push(b); registerBuilding(w, b); return b;
}

export function advanceConstruction(w: World, b: Building, dt: number) {
  const crew = b.crew + (b.selfBuild ? 1 : 0); b.crew = 0;
  if (!crew) return;
  const c0 = b.construct;
  b.construct = Math.min(1, b.construct + dt / b.buildTime * (1 + w.cfg.build.crewBonus * (crew - 1)) * gridSpeed(w, b.owner));
  growBlocks(b, b.construct - c0); b.dirty = true;
}
