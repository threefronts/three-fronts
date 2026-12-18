import type { ViewUnit } from '../client/client';
import { POWERS, type BuildingType, type PowerKind } from '../sim/config';
import { UF } from '../host/protocol';
import type { Ctx } from './ctx';
import { CameraRig } from './input/camera';
import { Commands } from './input/commands';
import { Feedback } from './input/feedback';
import { Hotkeys } from './input/hotkeys';
import { cursorHint, modeHint } from './input/hints';
import { cancelMode, releaseMode } from './input/modes';
import { BuildPlacement } from './input/placement';
import { ground, pickUnit, refreshHover } from './input/picking';
import { Pointer } from './input/pointer';
import { Selection } from './input/selection';
import { mineOf } from './input/rules';

export class Controls {
  private pointer = new Pointer();
  private feedback: Feedback; private camera: CameraRig; private selection: Selection; private commands: Commands; private placement: BuildPlacement; private hotkeys: Hotkeys;

  constructor(private ctx: Ctx, private canvas: HTMLElement) {
    this.feedback = new Feedback(ctx); this.camera = new CameraRig(ctx, this.feedback); this.selection = new Selection(ctx, this.feedback, this.camera);
    this.commands = new Commands(ctx, this.feedback, this.pointer); this.placement = new BuildPlacement(ctx, this.feedback);
    this.hotkeys = new Hotkeys(ctx, this.feedback, this.camera, this.selection);
    window.addEventListener('keydown', (e: KeyboardEvent) => this.hotkeys.onKey(e, true)); window.addEventListener('keyup', (e: KeyboardEvent) => this.hotkeys.onKey(e, false));
    canvas.addEventListener('mousedown', (e) => this.onDown(e)); window.addEventListener('mousemove', (e: MouseEvent) => this.onMove(e)); window.addEventListener('mouseup', (e: MouseEvent) => this.onUp(e));
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.camera.zoom(e.deltaY); }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => this.hotkeys.blur()); window.addEventListener('focus', () => this.hotkeys.focus());
    document.addEventListener('mouseleave', () => this.pointer.leave());
  }

  get keys() { return this.hotkeys.held; }
  ground(sx: number, sy: number) { return ground(this.ctx, sx, sy); }
  pickUnit(sx: number, sy: number, filter?: (u: ViewUnit) => boolean) { return pickUnit(this.ctx, sx, sy, filter); }
  updateHover() { refreshHover(this.ctx, this.pointer.x, this.pointer.y); }
  centerBase() { this.camera.centerBase(); }
  flash(text: string) { this.feedback.flash(text); }
  jumpAlert() { this.camera.jumpAlert(); }
  nextIdle() { this.selection.nextIdle(); }
  selectStart() { this.selection.selectStart(); }
  nextIdleArmy() { this.selection.nextIdleArmy(); }
  idleBuilders() { return this.selection.idleBuilders(); }
  selectArmy() { this.selection.selectArmy(); }
  selectWounded() { this.selection.selectWounded(); }
  woundedUnits() { return this.selection.woundedUnits(); }
  cycleBuilding(type: BuildingType, center = false) { this.selection.cycleBuilding(type, center); }
  recallGroup(n: number, forceCenter = false) { this.selection.recallGroup(n, forceCenter); }
  getGroups() { return this.selection.getGroups(); }

  update(dt: number) {
    for (const id of this.ctx.sel) if ((this.ctx.client.unitById.get(id)?.flags ?? 0) & UF.locked) this.ctx.sel.delete(id);
    const c = this.ctx, p = this.pointer;
    this.camera.update(dt, this.hotkeys.held, this.hotkeys.focused ? p : null);
    refreshHover(c, p.x, p.y);
    const ch = cursorHint(c, p.x, p.y, this.hotkeys.held.has('control') || this.hotkeys.held.has('meta')); c.cursor = ch && { ...ch, x: p.x, y: p.y };
    c.hint = modeHint(c, this.placement.update(), this.feedback.currentNote());
    this.canvas.style.cursor = POWERS.includes(c.mode as PowerKind) ? 'cell' : '';
  }

  private onDown(e: MouseEvent) {
    const c = this.ctx, p = this.pointer;
    p.press(e);
    if (e.button === 1) { p.middle = true; e.preventDefault(); return; }
    refreshHover(c, p.x, p.y);
    if (e.button === 0 && (c.mode === 'carpet' || c.mode === 'strafe') && c.hover.ok) c.carpet = { x: c.hover.x, z: c.hover.z };
    if (e.button === 0) this.placement.press();
    if (e.button === 2) { if (c.spectate) return; if (c.mode) { cancelMode(c); return; } this.commands.issue(e.shiftKey, e.ctrlKey || e.metaKey); }
  }

  private onMove(e: MouseEvent) {
    const c = this.ctx, p = this.pointer, d = p.move(e);
    if (p.middle) this.camera.dragPan(d.dx, d.dy);
    if (p.button === 0 && !c.mode && p.dragged(e)) c.box = { x0: p.startX, y0: p.startY, x1: e.clientX, y1: e.clientY };
  }

  private onUp(e: MouseEvent) {
    const c = this.ctx, p = this.pointer, b = e.button, fromMap = p.release(b);
    if (b === 1) { p.middle = false; return; }
    if (b !== 0 || !fromMap) { c.box = null; c.build.anchor = null; c.build.dir = null; return; }
    p.track(e); refreshHover(c, p.x, p.y);
    const h = c.hover;
    if (c.spectate) { this.selection.spectatePick(e.clientX, e.clientY); c.box = null; return; }
    if (this.placement.release(e.shiftKey)) return;
    if (releaseMode(c, this.feedback, e.shiftKey)) return;
    if (c.box) { this.selection.boxSelect(c.box, e.shiftKey); c.box = null; return; }
    const u = pickUnit(c, e.clientX, e.clientY);
    if (u && u.owner === c.me) { this.selection.clickUnit(u, e.shiftKey, e.ctrlKey || e.metaKey); return; }
    if (h.pt && c.sel.size && !h.bld && mineOf(c).length) { this.commands.issue(e.shiftKey); return; }
    if (h.bld) { if (!e.shiftKey) c.sel.clear(); c.selB = h.bld.id; return; }
    if (!e.shiftKey) c.sel.clear();
    c.selB = null;
  }
}
