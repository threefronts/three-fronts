import { visionMult } from '../daycycle';
import { stormMult } from '../habits';
import type { World } from '../world';
import { unitDef } from './units';

export function visible(w: World, team: number, x: number, z: number) {
  const g = w.vis[team]; if (!g) return false;
  return g[Math.min(w.vn - 1, Math.max(0, (z / w.vcell) | 0)) * w.vn + Math.min(w.vn - 1, Math.max(0, (x / w.vcell) | 0))] === 1;
}

export function stepVision(w: World, dt: number) {
  w.visT += dt; if (w.visT < 0.25) return; w.visT = 0; w.visN++;
  const n = w.vn = Math.ceil(w.size / w.vcell), C = w.vcell;
  for (const p of w.players) if (!w.vis[p.team]) { w.vis[p.team] = new Uint8Array(n * n); w.expl[p.team] = new Uint8Array(n * n); }
  for (const g of w.vis) g?.fill(0);
  const stamp = (team: number, x: number, z: number, r: number) => {
    const g = w.vis[team], e = w.expl[team], i0 = Math.max(0, ((x - r) / C) | 0), i1 = Math.min(n - 1, ((x + r) / C) | 0), j0 = Math.max(0, ((z - r) / C) | 0), j1 = Math.min(n - 1, ((z + r) / C) | 0), r2 = r * r;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = (i + 0.5) * C - x, dz = (j + 0.5) * C - z; if (dx * dx + dz * dz <= r2) g[j * n + i] = e[j * n + i] = 1; }
  };
  const vm = visionMult(w.cfg.cycle, w.time) * w.visionK;
  const flares = w.zones.filter((z) => z.kind === 'flare' && z.until > w.time);
  const lit = (x: number, z: number) => flares.some((f) => Math.hypot(x - f.x, z - f.z) <= f.r);
  const storm = w.zones.length > 0, uplinkTeams = new Set(w.players.filter((p) => p.uplink).map((p) => p.team)), R = w.cfg.fx.paint.reveal;
  for (const u of w.units) if (u.alive) {
    const uvm = flares.length && lit(u.x, u.z) ? Math.max(vm, w.visionK) : vm;
    stamp(u.team, u.x, u.z, unitDef(w, u.owner, u.kind).vision * uvm * (storm ? stormMult(w, u, 'vision') : 1));
    if (u.paintT > w.time && uplinkTeams.has(u.paintTeam)) stamp(u.paintTeam, u.x, u.z, R);
  }
  for (const b of w.buildings) if (b.owner >= 0 && !b.dead) {
    const bvm = flares.length && lit(b.cx, b.cz) ? Math.max(vm, w.visionK) : vm;
    stamp(b.team, b.cx, b.cz, (!b.done ? 26 : w.cfg.buildings[b.type].vision ?? 42) * bvm);
  }
  for (const p of w.points) if (p.kind !== 'supply' && p.owner >= 0) stamp(p.owner, p.x, p.z, w.cfg.economy.pointVision * vm);
  w.reveals = w.reveals.filter((r) => r.until > w.time); for (const r of w.reveals) stamp(r.team, r.x, r.z, r.r);
}
