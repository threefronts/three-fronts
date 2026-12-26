import { actionFor, panKey, type PanDir } from '../bindings';
import type { Ctx } from '../ctx';
import type { Feedback } from './feedback';
import type { Pointer } from './pointer';
import { deployablesSelected, tandemSelected, ownHq, lockers } from './rules';

const EDGE = 5;

export class CameraRig {
  private alertIdx = 0;

  constructor(private ctx: Ctx, private fb: Feedback) {}

  focus(x: number, z: number) { const t = this.ctx.stage.target; t.x = x; t.z = z; }
  centerBase() { const hq = ownHq(this.ctx); if (hq) this.focus(hq.cx, hq.cz); }
  zoom(deltaY: number) { const s = this.ctx.stage; s.zoomGoal = Math.min(170, Math.max(26, s.zoomGoal * (deltaY > 0 ? 1.12 : 0.89))); }
  rotate(dir: number) { this.ctx.stage.yawGoal += dir * Math.PI / 2; }
  dragPan(dx: number, dy: number) { const u = this.ctx.stage.zoom / innerHeight; this.translate(-dx * u, dy * u * 1.55, 1); }

  jumpAlert() {
    const c = this.ctx, now = c.client.time, list = c.recentAlerts.filter((a) => now - a.t < 45).reverse();
    if (!list.length) { this.fb.flash('No recent alerts'); return; }
    const a = list[this.alertIdx++ % list.length]; this.focus(a.x, a.z); this.fb.flash(a.text);
  }

  update(dt: number, held: Set<string>, edge: Pointer | null) {
    const c = this.ctx, k = held; let rx = 0, fz = 0;
    if (k.has('arrowleft')) rx -= 1; if (k.has('arrowright')) rx += 1; if (k.has('arrowup')) fz += 1; if (k.has('arrowdown')) fz -= 1;
    const pan = (d: PanDir) => k.has(panKey(d)) && !this.orderOwns(panKey(d));
    if (pan('up')) fz += 1; if (pan('down')) fz -= 1; if (pan('right')) rx += 1; if (pan('left')) rx -= 1;
    if (edge && edge.x >= 0) { if (edge.x <= EDGE) rx -= 1; if (edge.x >= innerWidth - EDGE) rx += 1; if (edge.y <= EDGE) fz += 1; if (edge.y >= innerHeight - EDGE) fz -= 1; }
    if (rx || fz) this.translate(rx, fz, c.stage.zoom * 0.9 * dt * (k.has('shift') ? 2 : 1));
  }

  private orderOwns(key: string) {
    const c = this.ctx, a = actionFor(key);
    return !!a && c.sel.size > 0 && (a !== 'deploy' || deployablesSelected(c) || tandemSelected(c) || lockers(c).length > 0);
  }

  private translate(rx: number, fz: number, scale: number) {
    const s = this.ctx.stage, sn = Math.sin(s.yaw), cs = Math.cos(s.yaw);
    s.target.x += (cs * rx - sn * fz) * scale; s.target.z += (-sn * rx - cs * fz) * scale; this.clamp();
  }

  private clamp() {
    const c = this.ctx, s = c.stage, size = c.client.size, [x0, z0, x1, z1] = [0, 0, size, size];
    s.target.x = Math.min(x1, Math.max(x0, s.target.x)); s.target.z = Math.min(z1, Math.max(z0, s.target.z));
  }
}
