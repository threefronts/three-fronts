import type { BuildingType } from '../../sim/config';
import { NOT_SEEN, checkPlacement, inSight } from '../../sim/placement';
import type { Ctx } from '../ctx';
import { buildBlock } from '../hud';
import type { Feedback } from './feedback';
import { mineOf } from './rules';

export class BuildPlacement {
  constructor(private ctx: Ctx, private fb: Feedback) {}

  press() {
    const c = this.ctx;
    if (c.mode === 'build' && c.build.ghost?.ok) { c.build.anchor = { x: c.build.ghost.cx, z: c.build.ghost.cz }; c.build.dir = c.build.yaw + Math.PI / 2; }
  }

  release(shift: boolean): boolean {
    const c = this.ctx;
    if (!(c.mode === 'build' && c.build.type)) return false;
    const yaw = c.build.yaw, dir = c.build.dir ?? (yaw + Math.PI / 2);
    if (c.build.ghost?.ok && c.build.convoy !== null) {
      c.client.send({ c: 'unpack', pid: c.me, uid: c.build.convoy, x: c.build.ghost.cx, z: c.build.ghost.cz, dir, yaw });
      this.fb.ping(c.build.ghost.cx, c.build.ghost.cz, '#d9b46a'); this.fb.ack('build'); c.mode = null; c.build.ghost = null; c.build.convoy = null;
    } else if (c.build.ghost?.ok) {
      c.client.send({ c: 'build', pid: c.me, type: c.build.type, x: c.build.ghost.cx, z: c.build.ghost.cz, dir, yaw, q: shift, ids: mineOf(c).filter((u) => u.kind === 'builder' || u.kind === 'worker').map((u) => u.id) });
      this.fb.ack('build');
      if (!shift) { c.mode = null; c.build.ghost = null; }
    }
    c.build.anchor = null; c.build.dir = null;
    return true;
  }

  update(): string {
    const c = this.ctx, blocked = c.build.type && c.build.convoy === null ? buildBlock(c, c.build.type) : '';
    if (blocked) { c.build.ghost = null; c.build.anchor = null; c.build.dir = null; }
    else if (c.mode === 'build' && c.build.type && c.hover.ok) this.preview(c.build.type);
    return blocked;
  }

  private preview(type: BuildingType) {
    const c = this.ctx, d = c.cfg.buildings[type], env = c.client.placeEnv(c.cfg), a = c.build.anchor;
    if (a) { const dx = c.hover.x - a.x, dz = c.hover.z - a.z; if (Math.hypot(dx, dz) > 2.0) { c.build.dir = Math.atan2(dz, dx); c.build.yaw = c.build.dir - Math.PI / 2; } }
    const g = checkPlacement(env, d.w, d.d, a?.x ?? c.hover.x, a?.z ?? c.hover.z, c.build.yaw);
    c.build.ghost = g.ok && c.build.convoy === null && !inSight((x, z) => c.client.seeing(x, z), g.cx, g.cz, d.w, d.d) ? { ...g, ok: false, reason: NOT_SEEN } : g;
  }
}
