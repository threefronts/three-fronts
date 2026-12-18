import type { ViewUnit } from '../../client/client';
import type { BuildingType, UnitKind } from '../../sim/config';
import type { Ctx } from '../ctx';
import type { CameraRig } from './camera';
import type { Feedback } from './feedback';
import { onScreen, pickUnit, screenOf } from './picking';
import { ownHq } from './rules';

export class Selection {
  private groupN = -1; private groupT = 0;
  private cycles = new Map<string, number>(); private idleIdx = 0; private armyIdx = 0; private lastClick = 0;

  constructor(private ctx: Ctx, private fb: Feedback, private camera: CameraRig) {}

  selectAll() { const c = this.ctx; this.replace(c.client.units.filter((u) => u.owner === c.me && !u.garrison).map((u) => u.id)); }
  selectArmy() { const a = this.combatUnits(); this.replace(a.map((u) => u.id)); if (a.length) this.fb.ack('select'); }
  selectWounded() { const w = this.woundedUnits(); if (!w.length) return; this.replace(w.map((u) => u.id)); this.fb.ack('select'); }
  woundedUnits() { const c = this.ctx; return c.client.units.filter((u) => u.owner === c.me && !u.garrison && u.hp < u.maxHp * 0.85); }

  nextIdleArmy() {
    const l = this.combatUnits().filter((u) => u.idle);
    if (!l.length) { this.fb.flash('No idle combat units'); return; }
    this.jumpTo(l[this.armyIdx++ % l.length]);
  }

  nextIdle() { const l = this.idleBuilders(); if (!l.length) return; this.jumpTo(l[this.idleIdx++ % l.length]); }
  selectStart() { const u = this.idleBuilders()[0]; if (u) this.replace([u.id]); else this.ctx.selB = ownHq(this.ctx)?.id ?? null; }
  idleBuilders() { const c = this.ctx; return c.client.units.filter((u) => u.owner === c.me && (u.kind === 'builder' || u.kind === 'worker') && u.idle && !u.garrison); }

  cycleBuilding(type: BuildingType, center: boolean) {
    const c = this.ctx, list = c.client.buildings.filter((b) => b.owner === c.me && b.type === type && b.construct >= 1 && b.state === 0);
    if (!list.length) return;
    const idx = (this.cycles.get(type) ?? 0) % list.length, b = list[idx];
    this.cycles.set(type, idx + 1);
    c.sel.clear(); c.selB = b.id; c.mode = null; this.fb.ack('select');
    if (center) this.camera.focus(b.cx, b.cz);
  }

  group(n: number, assign: boolean) {
    if (!assign) { this.recallGroup(n, false); return; }
    const ids = [...this.ctx.sel].filter((id) => this.owns(id));
    if (ids.length) { this.ctx.groups.set(n, ids); this.fb.flash(`Group ${n} set · ${ids.length} units`); }
  }

  recallGroup(n: number, forceCenter = false) {
    const c = this.ctx, ids = (this.ctx.groups.get(n) ?? []).filter((id) => this.owns(id)); this.ctx.groups.set(n, ids); if (!ids.length) return;
    this.replace(ids); this.fb.ack('select');
    const now = performance.now();
    if (forceCenter || (this.groupN === n && now - this.groupT < 400)) {
      const us = ids.map((id) => c.client.unitById.get(id)!);
      this.camera.focus(us.reduce((a, u) => a + u.x, 0) / us.length, us.reduce((a, u) => a + u.z, 0) / us.length);
    }
    this.groupN = n; this.groupT = now;
  }

  getGroups(): { n: number; count: number; kind: UnitKind }[] {
    const c = this.ctx, out: { n: number; count: number; kind: UnitKind }[] = [];
    for (let n = 1; n <= 9; n++) {
      const ids = this.ctx.groups.get(n); if (!ids?.length) continue;
      let count = 0; let kind: UnitKind | null = null;
      for (const id of ids) { const u = c.client.unitById.get(id); if (u && u.owner === c.me) { count++; if (!kind) kind = u.kind; } }
      if (count && kind) out.push({ n, count, kind });
    }
    return out;
  }

  clickUnit(u: ViewUnit, shift: boolean, ctrl: boolean) {
    const c = this.ctx, now = performance.now(), same = (v: ViewUnit) => v.owner === c.me && v.kind === u.kind && !v.garrison;
    if (ctrl) c.sel = new Set(c.client.units.filter(same).map((v) => v.id));
    else if (now - this.lastClick < 320) c.sel = new Set(c.client.units.filter((v) => same(v) && onScreen(c, v)).map((v) => v.id));
    else if (shift) { if (c.sel.has(u.id)) c.sel.delete(u.id); else c.sel.add(u.id); }
    else c.sel = new Set([u.id]);
    c.selB = null; this.lastClick = now; this.fb.ack('select');
  }

  boxSelect(box: NonNullable<Ctx['box']>, shift: boolean) {
    const c = this.ctx, xa = Math.min(box.x0, box.x1), xb = Math.max(box.x0, box.x1), ya = Math.min(box.y0, box.y1), yb = Math.max(box.y0, box.y1);
    const picked = c.client.units.filter((u) => { if (u.owner !== c.me || u.garrison) return false; const p = screenOf(c, u.x, u.y, u.z); return p.x >= xa && p.x <= xb && p.y >= ya && p.y <= yb; });
    if (!shift) c.sel.clear();
    picked.forEach((u) => c.sel.add(u.id)); c.selB = null;
    if (picked.length) this.fb.ack('select');
  }

  spectatePick(x: number, y: number) {
    const c = this.ctx, u = pickUnit(c, x, y);
    c.sel = new Set(u ? [u.id] : []); c.selB = !u && c.hover.bld ? c.hover.bld.id : null;
  }

  private replace(ids: number[]) { this.ctx.sel = new Set(ids); this.ctx.selB = null; }
  private jumpTo(u: ViewUnit) { this.replace([u.id]); this.camera.focus(u.x, u.z); this.fb.ack('select'); }
  private owns(id: number) { return this.ctx.client.unitById.get(id)?.owner === this.ctx.me; }
  private combatUnits() { const c = this.ctx; return c.client.units.filter((u) => u.owner === c.me && !u.garrison && u.kind !== 'builder' && u.kind !== 'truck' && u.kind !== 'worker'); }
}
