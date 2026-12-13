import * as THREE from 'three';
import type { ViewBuilding, ViewPoint, ViewUnit, ViewWreck } from '../client/client';
import { B, HERO, isHero, isInf, type BuildingType, type UnitKind } from '../sim/config';
import type { Ctx } from './ctx';
import { UNIT_NAMES } from '../sim/names';
import { classic, factionOf, nameOf, unitDef, unitPrice } from './ctx';
import { KEYS, buildFor } from './keys';
import { checkPlacement } from '../sim/placement';
import { buildBlock } from './hud';

export class Controls {
  keys = new Set<string>(); private note = ''; private noteT = 0; private mx = -1; private my = -1; private down = -1; private sx = 0; private sy = 0; private mmb = false; private lastClick = 0; private focused = true;
  private ray = { o: new THREE.Vector3(), d: new THREE.Vector3() }; private pr = { x: 0, y: 0, z: 0 };

  constructor(private ctx: Ctx, private canvas: HTMLElement) {
    window.addEventListener('keydown', (e: KeyboardEvent) => this.onKey(e, true)); window.addEventListener('keyup', (e: KeyboardEvent) => this.onKey(e, false));
    canvas.addEventListener('mousedown', (e) => this.onDown(e)); window.addEventListener('mousemove', (e: MouseEvent) => this.onMove(e)); window.addEventListener('mouseup', (e: MouseEvent) => this.onUp(e));
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); const s = ctx.stage; s.zoomGoal = Math.min(170, Math.max(26, s.zoomGoal * (e.deltaY > 0 ? 1.12 : 0.89))); }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => { this.keys.clear(); this.focused = false; ctx.rosterOpen = false; document.getElementById('roster')?.classList.remove('on'); }); window.addEventListener('focus', () => (this.focused = true));
    document.addEventListener('mouseleave', () => { this.mx = this.my = -1; });
  }

  private mine(): ViewUnit[] { const c = this.ctx; return c.client.units.filter((u) => c.sel.has(u.id)); }
  private howitzers() { const c = this.ctx; return [...c.sel].some((id) => { const u = c.client.unitById.get(id); return u?.owner === c.me && u.kind === 'howitzer'; }); }

  ground(sx: number, sy: number) {
    const c = this.ctx, r = c.stage.ray(sx, sy, this.ray);
    const hit = c.client.terrain.rayHit(r.o.x, r.o.y, r.o.z, r.d.x, r.d.y, r.d.z, (x, z) => c.client.surface(x, z));
    return hit;
  }

  pickUnit(sx: number, sy: number, filter?: (u: ViewUnit) => boolean): ViewUnit | null {
    const c = this.ctx; let best: ViewUnit | null = null, bd = 18 * 18;
    for (const u of c.client.units) {
      if (filter && !filter(u)) continue;
      if (u.garrison) continue;
      const p = c.stage.project(u.x, u.y + (u.kind === 'heli' ? 0 : 1), u.z, this.pr), d = (p.x - sx) ** 2 + (p.y - sy) ** 2;
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  }

  updateHover() {
    const c = this.ctx, h = c.hover; if (this.mx < 0) return;
    const g = this.ground(this.mx, this.my);
    h.ok = !!g; h.unit = this.pickUnit(this.mx, this.my); h.bld = null; h.pt = null;
    if (g) {
      h.x = g[0]; h.z = g[2]; h.pt = this.pointAt(g[0], g[2]);
      const b = c.client.buildingAt(g[0], g[2]); if (b && g[1] > c.client.terrain.heightAt(g[0], g[2]) + 0.3) h.bld = b;
    }
  }

  private pointAt(x: number, z: number): ViewPoint | null {
    const c = this.ctx; let best: ViewPoint | null = null, bd = 1e9;
    for (const p of c.client.points) { if (!c.client.explored(p.x, p.z)) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < c.cfg.points[p.kind as 'rig'].radius + 2 && d < bd) { bd = d; best = p; } }
    return best;
  }

  private trainTarget() { const c = this.ctx, b = c.selB !== null ? c.client.bById.get(c.selB) : undefined; return b && b.owner === c.me && b.state === 0 && b.construct >= 1 ? b.id : undefined; }

  private rallyTarget() { const id = this.trainTarget(), b = id !== undefined ? this.ctx.client.bById.get(id) : undefined; return b && (b.type === 'tunnel' || Object.values(this.ctx.cfg.units).some((u) => u.producedBy.includes(b.type as 'hq'))) ? id : undefined; }

  private workable(b: ViewBuilding) { return (b.owner === this.ctx.me && b.construct < 1) || ((b.owner === this.ctx.me || b.owner < 0) && this.hurt(b)); }
  private hurt(b: ViewBuilding) { return b.state === 0 && (b.frac < 1 || b.dmg.some((d) => d > 0)); }

  private myTeam() { return this.ctx.client.players[this.ctx.me]?.team ?? 0; }
  private isEnemyB(b: ViewBuilding) { return b.team >= 0 ? b.team !== this.myTeam() : b.gTeam >= 0 && b.gTeam !== this.myTeam(); }

  private pickWreck(sx: number, sy: number): ViewWreck | null {
    const c = this.ctx; let best: ViewWreck | null = null, bd = 20 * 20;
    for (const w of c.client.wrecks) { const p = c.stage.project(w.x, w.y + 1, w.z, this.pr), d = (p.x - sx) ** 2 + (p.y - sy) ** 2; if (d < bd) { bd = d; best = w; } }
    return best;
  }
  private rubbleAt(x: number, z: number) { return this.ctx.client.buildings.find((b) => b.state === 2 && !b.spent && x >= b.gx && x <= b.gx + b.w * B && z >= b.gz && z <= b.gz + b.d * B && this.ctx.client.explored(b.cx, b.cz)); }
  private habit(fid: string) { return !classic(this.ctx) && factionOf(this.ctx)?.id === fid; }
  private recoverableWreck(sx: number, sy: number) { const w = this.pickWreck(sx, sy); return w && w.owner === this.ctx.me && w.rec >= 0 ? w : null; }
  private cancelMode() { const c = this.ctx; c.mode = null; c.carpet = null; c.build.ghost = null; c.build.anchor = null; c.build.dir = null; c.build.convoy = null; }

  private alertIdx = 0;
  jumpAlert() {
    const c = this.ctx, now = c.client.time, list = c.recentAlerts.filter((a) => now - a.t < 45).reverse(); if (!list.length) { this.flash('No recent alerts'); return; }
    const a = list[this.alertIdx++ % list.length]; c.stage.target.x = a.x; c.stage.target.z = a.z; this.flash(a.text);
  }
  private armyIdx = 0;
  nextIdleArmy() {
    const c = this.ctx, l = c.client.units.filter((u) => u.owner === c.me && u.idle && !u.garrison && u.kind !== 'builder' && u.kind !== 'truck'); if (!l.length) { this.flash('No idle combat units'); return; }
    const u = l[this.armyIdx++ % l.length]; c.sel = new Set([u.id]); c.selB = null; c.stage.target.x = u.x; c.stage.target.z = u.z; this.ack('select');
  }

  private onKey(e: KeyboardEvent, down: boolean) {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    const k = e.key.toLowerCase(), c = this.ctx;
    if (down) this.keys.add(k); else this.keys.delete(k);
    if (k === 'tab') { e.preventDefault(); c.rosterOpen = down && !c.menuOpen; document.getElementById('roster')?.classList.toggle('on', c.rosterOpen); return; }
    if (!down) return;
    if (c.menuOpen) { if (k === 'escape') c.menu(false); return; }
    if (c.spectate) { if (k === 'q') c.stage.yawGoal += Math.PI / 2; if (k === 'e') c.stage.yawGoal -= Math.PI / 2; if (k === 'escape') c.menu(true); return; }
    if (e.ctrlKey && k === 'a') { e.preventDefault(); c.sel = new Set(c.client.units.filter((u) => u.owner === c.me && !u.garrison).map((u) => u.id)); c.selB = null; return; }
    const gn = /^Digit(\d)$/.exec(e.code)?.[1];
    if (gn !== undefined && !e.metaKey && (e.ctrlKey || e.altKey)) { e.preventDefault(); this.group(+gn, e.ctrlKey); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'q') c.stage.yawGoal += Math.PI / 2; if (k === 'e') c.stage.yawGoal -= Math.PI / 2;
    if (k === 'escape') { if (c.mode) this.cancelMode(); else c.menu(true); }
    if (k === 'backspace') { e.preventDefault(); this.jumpAlert(); return; }
    if (k === '.') { this.nextIdleArmy(); return; }
    if (e.shiftKey) {
      if (k === 'a') { this.selectArmy(); return; }
      if (k === 'g' && this.habit('militia')) { c.mode = 'storm'; return; }
      if (k === 'l') { c.mode = 'flare'; return; }
      if (k === 'f') { const fid = factionOf(c)?.id; c.mode = fid === 'dominion' ? 'frenzy' : fid === 'militia' ? 'reveal' : 'repair'; return; }
      if (k === 'h') { const hk = HERO[factionOf(c)?.id ?? '']; if (hk) c.client.send({ c: 'queue', pid: c.me, kind: hk }); return; }
      const sk = (Object.keys(KEYS) as UnitKind[]).find((x) => KEYS[x] === '⇧' + k && !isHero(x));
      if (sk) { c.client.send({ c: 'queue', pid: c.me, kind: sk, bid: this.trainTarget() }); return; }
      return;
    }
    const bt = buildFor(c, k); if (bt) c.startBuild(bt);
    if (k === 'a') c.mode = 'attackMove'; if (k === 'r') c.mode = 'barrage'; if (k === 't') c.mode = 'carpet'; if (k === 'z') c.mode = 'markA'; if (k === 'x') c.mode = 'markD';
    if (k === 's') c.client.send({ c: 'stop', ids: [...c.sel] });
    if (k === 'j' && c.sel.size) { c.client.send({ c: 'hold', ids: [...c.sel] }); this.flash('Hold Position'); }
    if (k === 'g' && c.sel.size) c.mode = 'guard';
    if (k === 'v' && c.sel.size) { c.client.send({ c: 'scatter', ids: [...c.sel] }); this.ack('move'); this.flash('Scatter!'); }
    if (k === 'd' && this.howitzers()) c.client.send({ c: 'deploy', ids: [...c.sel] });
    if (k === 'u') { const b = c.selB !== null ? c.client.bById.get(c.selB) : undefined; if (b?.capacity) c.client.send({ c: 'unload', pid: c.me, bid: b.id }); for (const u of this.mine()) if (u.owner === c.me && u.kind === 'apc') c.client.send({ c: 'unload', pid: c.me, bid: u.id }); }
    if (k === ' ' || k === 'h') { e.preventDefault(); this.centerBase(); }
    if (k === 'i') this.nextIdle();
    if (k === 'p') c.client.send({ c: 'pause', v: !c.client.paused });
    for (const kind of Object.keys(KEYS) as UnitKind[]) if (k === KEYS[kind]) {
      const cost = unitPrice(c, kind);
      if ((c.client.players[c.me]?.money ?? 0) < cost) this.flash(`Need $${cost} for ${nameOf(c, kind)}`);
      c.client.send({ c: 'queue', pid: c.me, kind, bid: this.trainTarget() });
    }
  }

  private groups = new Map<number, number[]>(); private groupN = -1; private groupT = 0; private bCycle = new Map<string, number>();
  private group(n: number, assign: boolean) {
    const c = this.ctx, own = (id: number) => c.client.unitById.get(id)?.owner === c.me;
    if (assign) { const ids = [...c.sel].filter(own); if (ids.length) { this.groups.set(n, ids); this.flash(`Group ${n} set · ${ids.length} units`); } return; }
    this.recallGroup(n, false);
  }
  recallGroup(n: number, forceCenter = false) {
    const c = this.ctx, own = (id: number) => c.client.unitById.get(id)?.owner === c.me;
    const ids = (this.groups.get(n) ?? []).filter(own); this.groups.set(n, ids); if (!ids.length) return;
    c.sel = new Set(ids); c.selB = null; this.ack('select');
    const now = performance.now();
    if (forceCenter || (this.groupN === n && now - this.groupT < 400)) { const us = ids.map((id) => c.client.unitById.get(id)!); c.stage.target.x = us.reduce((a, u) => a + u.x, 0) / us.length; c.stage.target.z = us.reduce((a, u) => a + u.z, 0) / us.length; }
    this.groupN = n; this.groupT = now;
  }
  getGroups(): { n: number; count: number; kind: UnitKind }[] {
    const c = this.ctx, out: { n: number; count: number; kind: UnitKind }[] = [];
    for (let n = 1; n <= 9; n++) {
      const ids = this.groups.get(n); if (!ids?.length) continue;
      let count = 0; let kind: UnitKind | null = null;
      for (const id of ids) { const u = c.client.unitById.get(id); if (u && u.owner === c.me) { count++; if (!kind) kind = u.kind; } }
      if (count && kind) out.push({ n, count, kind });
    }
    return out;
  }
  woundedUnits() { const c = this.ctx; return c.client.units.filter((u) => u.owner === c.me && !u.garrison && u.hp < u.maxHp * 0.85); }
  selectWounded() {
    const c = this.ctx, w = this.woundedUnits(); if (!w.length) return;
    c.sel = new Set(w.map((u) => u.id)); c.selB = null; this.ack('select');
  }
  cycleBuilding(type: BuildingType, center = false) {
    const c = this.ctx, list = c.client.buildings.filter((b) => b.owner === c.me && b.type === type && b.construct >= 1 && b.state === 0);
    if (!list.length) return;
    const idx = (this.bCycle.get(type) ?? 0) % list.length;
    const b = list[idx];
    this.bCycle.set(type, idx + 1);
    c.sel.clear(); c.selB = b.id; c.mode = null; this.ack('select');
    if (center) { c.stage.target.x = b.cx; c.stage.target.z = b.cz; }
  }

  private idleIdx = 0;
  idleBuilders() { const c = this.ctx; return c.client.units.filter((u) => u.owner === c.me && u.kind === 'builder' && u.idle); }
  nextIdle() {
    const c = this.ctx, l = this.idleBuilders(); if (!l.length) return;
    const u = l[this.idleIdx++ % l.length]; c.sel = new Set([u.id]); c.selB = null; c.stage.target.x = u.x; c.stage.target.z = u.z; this.ack('select');
  }
  selectArmy() {
    const c = this.ctx, a = c.client.units.filter((u) => u.owner === c.me && !u.garrison && u.kind !== 'builder' && u.kind !== 'truck');
    c.sel = new Set(a.map((u) => u.id)); c.selB = null; if (a.length) this.ack('select');
  }
  centerBase() { const c = this.ctx, hq = c.client.buildings.find((b) => b.type === 'hq' && b.owner === c.me); if (hq) { c.stage.target.x = hq.cx; c.stage.target.z = hq.cz; } }

  private onDown(e: MouseEvent) {
    this.mx = e.clientX; this.my = e.clientY; this.down = e.button; this.sx = e.clientX; this.sy = e.clientY;
    const c = this.ctx;
    if (e.button === 1) { this.mmb = true; e.preventDefault(); return; }
    this.updateHover();
    if (e.button === 0 && c.mode === 'carpet' && c.hover.ok) c.carpet = { x: c.hover.x, z: c.hover.z };
    if (e.button === 0 && c.mode === 'build' && c.build.ghost?.ok) {
      c.build.anchor = { x: c.build.ghost.cx, z: c.build.ghost.cz };
      c.build.dir = c.build.yaw + Math.PI / 2;
    }
    if (e.button === 2) { if (c.spectate) return; if (c.mode) { this.cancelMode(); return; } this.command(e.shiftKey, e.ctrlKey || e.metaKey); }
  }

  private onMove(e: MouseEvent) {
    const dx = e.clientX - this.mx, dy = e.clientY - this.my; this.mx = e.clientX; this.my = e.clientY;
    const c = this.ctx;
    if (this.mmb) { const u = c.stage.zoom / innerHeight; this.pan(-dx * u, dy * u * 1.55); }
    if (this.down === 0 && !c.mode && Math.hypot(e.clientX - this.sx, e.clientY - this.sy) > 6) c.box = { x0: this.sx, y0: this.sy, x1: e.clientX, y1: e.clientY };
  }

  private onUp(e: MouseEvent) {
    const c = this.ctx; const b = e.button, fromMap = this.down === b; this.down = -1; if (b === 1) { this.mmb = false; return; }
    if (b !== 0 || !fromMap) { c.box = null; c.build.anchor = null; c.build.dir = null; return; }
    this.mx = e.clientX; this.my = e.clientY; this.updateHover();
    const h = c.hover;
    if (c.spectate) { const u = this.pickUnit(e.clientX, e.clientY); c.sel = new Set(u ? [u.id] : []); c.selB = !u && h.bld ? h.bld.id : null; c.box = null; return; }
    if (c.mode === 'build' && c.build.type) {
      const yaw = c.build.yaw, dir = c.build.dir ?? (yaw + Math.PI / 2);
      if (c.build.ghost?.ok && c.build.convoy !== null) { c.client.send({ c: 'unpack', pid: c.me, uid: c.build.convoy, x: c.build.ghost.cx, z: c.build.ghost.cz, dir, yaw }); this.ping(c.build.ghost.cx, c.build.ghost.cz, '#d9b46a'); c.mode = null; c.build.ghost = null; c.build.convoy = null; }
      else if (c.build.ghost?.ok) { c.client.send({ c: 'build', pid: c.me, type: c.build.type, x: c.build.ghost.cx, z: c.build.ghost.cz, dir, yaw, q: e.shiftKey, ids: this.mine().filter((u) => u.kind === 'builder').map((u) => u.id) }); if (!e.shiftKey) { c.mode = null; c.build.ghost = null; } }
      c.build.anchor = null; c.build.dir = null;
      return;
    }
    if (c.mode === 'attackMove') { if (h.ok) { this.ping(h.x, h.z, '#ff7a45'); c.client.send({ c: 'move', ids: [...c.sel], x: h.x, z: h.z, attack: true, q: e.shiftKey }); this.ack('attack'); } if (!e.shiftKey) c.mode = null; return; }
    if (c.mode === 'guard') {
      if (h.ok) {
        const ids = [...c.sel];
        if (h.unit && h.unit.team === this.myTeam()) { this.ping(h.unit.x, h.unit.z, '#7ec8ff'); c.client.send({ c: 'guard', ids, x: h.unit.x, z: h.unit.z, tk: 'u', tid: h.unit.id }); }
        else if (h.bld && h.bld.team === this.myTeam()) { this.ping(h.bld.cx, h.bld.cz, '#7ec8ff'); c.client.send({ c: 'guard', ids, x: h.bld.cx, z: h.bld.cz, tk: 'b', tid: h.bld.id }); }
        else { this.ping(h.x, h.z, '#7ec8ff'); c.client.send({ c: 'guard', ids, x: h.x, z: h.z }); }
        this.ack('move');
      }
      c.mode = null; return;
    }
    if ((c.mode === 'barrage' || c.mode === 'repair' || c.mode === 'frenzy' || c.mode === 'reveal' || c.mode === 'storm' || c.mode === 'flare') && h.ok) { c.client.send({ c: 'power', pid: c.me, kind: c.mode, x: h.x, z: h.z, x2: h.x, z2: h.z }); c.mode = null; return; }
    if (c.mode === 'carpet' && c.carpet) {
      const s = c.carpet; let dx = h.x - s.x, dz = h.z - s.z; const l = Math.hypot(dx, dz);
      if (l < 8) { const hq = c.client.buildings.find((x) => x.type === 'hq' && x.owner === c.me); dx = s.x - (hq?.cx ?? 0); dz = s.z - (hq?.cz ?? 0); }
      const n = Math.hypot(dx, dz) || 1;
      c.client.send({ c: 'power', pid: c.me, kind: 'carpet', x: s.x - dx / n * 45, z: s.z - dz / n * 45, x2: s.x + dx / n * 45, z2: s.z + dz / n * 45 }); c.mode = null; c.carpet = null; return;
    }
    if ((c.mode === 'markA' || c.mode === 'markD') && h.ok) { c.client.send({ c: 'marker', pid: c.me, kind: c.mode === 'markA' ? 'attack' : 'defend', x: h.x, z: h.z }); c.mode = null; return; }
    if (c.debug.clickSpawn && h.ok) { c.client.send({ c: 'debug', op: 'spawn', pid: c.debug.spawnOwner, kind: c.debug.spawnKind, n: c.debug.spawnN, x: h.x, z: h.z }); return; }
    const now = performance.now();
    if (c.box) {
      const { x0, y0, x1, y1 } = c.box, xa = Math.min(x0, x1), xb = Math.max(x0, x1), ya = Math.min(y0, y1), yb = Math.max(y0, y1);
      const picked = c.client.units.filter((u) => { if (u.owner !== c.me || u.garrison) return false; const p = c.stage.project(u.x, u.y, u.z, this.pr); return p.x >= xa && p.x <= xb && p.y >= ya && p.y <= yb; });
      if (!e.shiftKey) c.sel.clear(); picked.forEach((u) => c.sel.add(u.id)); c.selB = null; c.box = null; if (picked.length) this.ack('select'); return;
    }
    const u = this.pickUnit(e.clientX, e.clientY);
    if (u && u.owner === c.me) {
      if (e.ctrlKey || e.metaKey) { c.sel = new Set(c.client.units.filter((v) => v.owner === c.me && v.kind === u.kind && !v.garrison).map((v) => v.id)); }
      else if (now - this.lastClick < 320) {
        const same = c.client.units.filter((v) => v.owner === c.me && v.kind === u.kind && !v.garrison && this.onScreen(v));
        c.sel = new Set(same.map((v) => v.id));
      } else if (e.shiftKey) { c.sel.has(u.id) ? c.sel.delete(u.id) : c.sel.add(u.id); } else c.sel = new Set([u.id]);
      c.selB = null; this.lastClick = now; this.ack('select'); return;
    }
    if (h.pt && c.sel.size && !h.bld && !(u && u.owner === c.me) && this.mine().length) { this.command(e.shiftKey); return; }
    if (h.bld) {
      if (!e.shiftKey) c.sel.clear();
      c.selB = h.bld.id; return;
    }
    if (!e.shiftKey) c.sel.clear(); c.selB = null;
  }

  private onScreen(u: ViewUnit) { const p = this.ctx.stage.project(u.x, u.y, u.z, this.pr); return p.x > 0 && p.x < innerWidth && p.y > 0 && p.y < innerHeight; }
  private ack(what: 'select' | 'move' | 'attack') {
    const c = this.ctx;
    if ([...c.sel].some((id) => c.client.unitById.get(id)?.owner === c.me)) c.sfx.ack(what);
  }
  private ping(x: number, z: number, c: string) { this.ctx.pings.push({ x, z, t: performance.now(), c }); }
  flash(text: string) { this.note = text; this.noteT = performance.now() + 1800; }

  private command(shift: boolean, force = false) {
    const c = this.ctx, ids = [...c.sel].filter((id) => c.client.unitById.get(id)?.owner === c.me), h = c.hover; if (!h.ok) return;
    if (!ids.length) { const bid = this.rallyTarget(); if (bid !== undefined) { this.ping(h.x, h.z, '#7dd3ff'); c.client.send({ c: 'rally', pid: c.me, bid, x: h.x, z: h.z }); } return; }
    if (force) {
      if (h.bld) { this.ping(h.bld.cx, h.bld.cz, '#ff5940'); c.client.send({ c: 'forceFire', ids, x: h.bld.cx, z: h.bld.cz, bid: h.bld.id }); }
      else { this.ping(h.x, h.z, '#ff5940'); c.client.send({ c: 'forceFire', ids, x: h.x, z: h.z }); }
      this.ack('attack'); return;
    }
    const kind = (id: number) => c.client.unitById.get(id)?.kind;
    const squads = ids.filter((id) => isInf(kind(id) ?? 'tank')), builders = ids.filter((id) => kind(id) === 'builder');
    const wreck = builders.length ? this.recoverableWreck(this.mx, this.my) : null;
    if (wreck) { this.ping(wreck.x, wreck.z, '#7dff9a'); c.client.send({ c: 'recover', ids: builders, wid: wreck.id }); this.ack('move'); return; }
    const rubble = builders.length && this.habit('dominion') && !h.bld ? this.rubbleAt(h.x, h.z) : undefined;
    if (rubble) { this.ping(rubble.cx, rubble.cz, '#f2b33d'); c.client.send({ c: 'fort', pid: c.me, bid: rubble.id, ids: builders }); this.ack('move'); return; }
    if (h.unit && h.unit.team !== this.myTeam()) { this.ping(h.unit.x, h.unit.z, '#ff4d4d'); c.client.send({ c: 'attack', ids, tk: 'u', tid: h.unit.id }); this.ack('attack'); return; }
    if (h.unit?.kind === 'apc' && h.unit.owner === c.me && squads.length) { const v = h.unit, rest = ids.filter((id) => !squads.includes(id) && id !== v.id); this.ping(v.x, v.z, '#5ad1ff'); c.client.send({ c: 'board', ids: squads, tid: v.id }); if (rest.length) c.client.send({ c: 'move', ids: rest, x: v.x, z: v.z, attack: false, q: shift }); this.ack('move'); return; }
    if (h.bld) {
      if (this.isEnemyB(h.bld)) { this.ping(h.bld.cx, h.bld.cz, '#ff4d4d'); c.client.send({ c: 'attack', ids, tk: 'b', tid: h.bld.id }); this.ack('attack'); return; }
      if (this.workable(h.bld) && builders.length) { this.ping(h.bld.cx, h.bld.cz, '#f2b33d'); c.client.send({ c: 'buildAt', ids: builders, bid: h.bld.id, q: shift }); const rest = ids.filter((id) => !builders.includes(id)); if (rest.length) c.client.send({ c: 'move', ids: rest, x: h.x, z: h.z, attack: false, q: shift }); return; }
      if (h.bld.type === 'tunnel' && h.bld.owner === c.me && h.bld.construct >= 1) { this.ping(h.bld.cx, h.bld.cz, '#d9b46a'); c.client.send({ c: 'garrison', ids, bid: h.bld.id }); return; }
      if (h.bld.capacity > 0 && squads.length) { this.ping(h.bld.cx, h.bld.cz, '#5ad1ff'); c.client.send({ c: 'garrison', ids: squads, bid: h.bld.id }); return; }
    }
    const tx = h.pt ? h.pt.x : h.x, tz = h.pt ? h.pt.z : h.z;
    this.ping(tx, tz, shift ? '#7dd3ff' : '#7dff9a'); c.client.send({ c: 'move', ids, x: tx, z: tz, attack: false, q: shift }); this.ack('move');
  }

  private cursorHint(): { text: string; col: string } | null {
    const c = this.ctx, h = c.hover, units = this.mine(); if (!h.ok || c.mode || c.spectate) return null;
    if (h.unit && h.unit.team !== this.myTeam()) return units.length ? { text: this.rangeNote(units, h.unit.x, h.unit.z, 'Attack'), col: '#ff6b5a' } : null;
    if (h.bld && this.isEnemyB(h.bld)) return units.length ? { text: this.rangeNote(units, h.bld.cx, h.bld.cz, 'Attack building'), col: '#ff6b5a' } : null;
    if (!units.length) return this.rallyTarget() !== undefined ? { text: 'Set rally point', col: '#7dd3ff' } : h.pt ? this.pointLabel(h.pt) : null;
    const builders = units.some((u) => u.kind === 'builder'), F = c.cfg.fx;
    const wr = builders ? this.recoverableWreck(this.mx, this.my) : null;
    if (wr) return { text: wr.rec > 0 ? `Recovering ${Math.round(wr.rec * 100)}%` : `Recover ${nameOf(c, wr.kind)} · $${Math.round(unitDef(c, wr.kind).cost * F.recovery.cost)}`, col: '#7dff9a' };
    const rb = builders && this.habit('dominion') && !h.bld ? this.rubbleAt(h.x, h.z) : undefined;
    if (rb) return { text: `Raise rubble fort · $${Math.round(c.cfg.buildings.bunker.cost * F.fort.cost)}`, col: '#f2b33d' };
    if (this.habit('militia') && units.some((u) => isInf(u.kind))) { const sw = this.pickWreck(this.mx, this.my); if (sw && sw.scrap > 0) return { text: `Scavenge · ${Math.round(sw.scrap)} scrap`, col: '#ffb35a' }; }
    if (h.bld && this.workable(h.bld) && units.some((u) => u.kind === 'builder')) return { text: h.bld.construct < 1 ? 'Help build' : 'Repair', col: '#f2b33d' };
    if (h.bld?.type === 'tunnel' && h.bld.owner === c.me) return { text: `Enter tunnels ${h.bld.garrison}/${h.bld.capacity}`, col: '#d9b46a' };
    if (h.bld && h.bld.capacity > 0 && units.some((u) => isInf(u.kind))) return { text: `Garrison ${h.bld.garrison}/${h.bld.capacity} · +range, cover`, col: '#5ad1ff' };
    if (h.unit?.kind === 'apc' && h.unit.owner === c.me && units.some((u) => isInf(u.kind))) { const n = c.client.units.filter((u) => u.garrison === h.unit!.id).length, cap = c.cfg.transport.capacity; return { text: n < cap ? `Board ${n}/${cap}` : `Board · full — swaps out the weakest`, col: '#5ad1ff' }; }
    if (h.pt) return this.pointLabel(h.pt);
    return units.some((u) => u.kind === 'apc' && c.client.units.some((p) => p.garrison === u.id)) ? { text: 'Move · U: unload on arrival', col: '#7dff9a' } : { text: 'Move', col: '#7dff9a' };
  }

  private pointLabel(p: ViewPoint) {
    const c = this.ctx, mine = p.owner >= 0 && c.client.players[p.ownerPlayer]?.id === c.me;
    if (p.kind === 'supply') return { text: `Resource depot · $${Math.round(p.stock)} left`, col: '#ffd072' };
    return { text: mine ? `${p.kind} · yours (+$${c.cfg.points[p.kind as 'rig'].income}/s)` : `Capture ${p.kind} (+$${c.cfg.points[p.kind as 'rig'].income}/s)`, col: mine ? '#7dff9a' : '#ffd072' };
  }

  private rangeNote(units: ViewUnit[], x: number, z: number, verb: string) {
    const c = this.ctx, armed = units.filter((u) => unitDef(c, u.kind, u.owner).dmg > 0); if (!armed.length) return verb;
    const inR = armed.filter((u) => Math.hypot(u.x - x, u.z - z) <= unitDef(c, u.kind, u.owner).range).length;
    return inR === armed.length ? `${verb} · in range` : inR ? `${verb} · ${inR}/${armed.length} in range` : `${verb} · move closer`;
  }

  private clampCam() {
    const s = this.ctx.stage, size = this.ctx.client.size, [x0, z0, x1, z1] = this.ctx.client.mission?.env?.play ?? [0, 0, size, size];
    s.target.x = Math.min(x1, Math.max(x0, s.target.x)); s.target.z = Math.min(z1, Math.max(z0, s.target.z));
  }

  private pan(rx: number, fz: number) {
    const s = this.ctx.stage, sn = Math.sin(s.yaw), cs = Math.cos(s.yaw);
    s.target.x += cs * rx - sn * fz; s.target.z += -sn * rx - cs * fz; this.clampCam();
  }

  update(dt: number) {
    const s = this.ctx.stage, k = this.keys; let rx = 0, fz = 0;
    if (k.has('arrowleft')) rx -= 1; if (k.has('arrowright')) rx += 1; if (k.has('arrowup')) fz += 1; if (k.has('arrowdown')) fz -= 1;
    if (k.has('w')) fz += 1; if (k.has('d') && !this.howitzers()) rx += 1; if (k.has('s') && !this.ctx.sel.size) fz -= 1;
    if (k.has('a') && this.ctx.mode !== 'attackMove' && this.ctx.sel.size === 0) rx -= 1;
    if (this.focused && this.mx >= 0) {
      const m = 5; if (this.mx <= m) rx -= 1; if (this.mx >= innerWidth - m) rx += 1; if (this.my <= m) fz += 1; if (this.my >= innerHeight - m) fz -= 1;
    }
    if (rx || fz) {
      const sp = s.zoom * 0.9 * dt * (k.has('shift') ? 2 : 1), sn = Math.sin(s.yaw), cs = Math.cos(s.yaw);
      s.target.x += (cs * rx - sn * fz) * sp; s.target.z += (-sn * rx - cs * fz) * sp;
      this.clampCam();
    }
    this.updateHover();
    const c = this.ctx; const ch = this.cursorHint(); c.cursor = ch && { ...ch, x: this.mx, y: this.my };
    const blocked = c.build.type && c.build.convoy === null ? buildBlock(c, c.build.type) : '';
    if (blocked) { c.build.ghost = null; c.build.anchor = null; c.build.dir = null; }
    else if (c.mode === 'build' && c.build.type && c.hover.ok) {
      const d = c.cfg.buildings[c.build.type], env = c.client.placeEnv(c.cfg);
      if (c.build.anchor) {
        const dx = c.hover.x - c.build.anchor.x, dz = c.hover.z - c.build.anchor.z;
        if (Math.hypot(dx, dz) > 2.0) {
          c.build.dir = Math.atan2(dz, dx);
          c.build.yaw = c.build.dir - Math.PI / 2;
        }
        c.build.ghost = checkPlacement(env, d.w, d.d, c.build.anchor.x, c.build.anchor.z, c.build.yaw);
      } else {
        c.build.ghost = checkPlacement(env, d.w, d.d, c.hover.x, c.hover.z, c.build.yaw);
      }
    }
    c.hint = c.mode === 'build' ? (blocked || (c.build.ghost && !c.build.ghost.ok ? c.build.ghost.reason : c.build.convoy !== null ? 'Unpack: click & hold to rotate · release to set up · Esc cancel' : 'Place building: click · hold & drag to rotate to any angle · Shift keeps placing · Esc cancel')) : c.mode === 'guard' ? 'Guard: click a point or friendly unit/building to defend (Esc cancel)' : c.mode === 'storm' ? 'Sandstorm: click the area to blind' : c.mode === 'flare' ? 'Illumination Flare: click target area to light up the night' : c.mode === 'attackMove' ? 'Attack-move: click target (Esc cancel)' : c.mode === 'barrage' ? 'Artillery Barrage: click target area' : c.mode === 'repair' ? 'Emergency Repair: click your units or base' : c.mode === 'frenzy' ? 'Battle Cry: click your troops' : c.mode === 'reveal' ? 'Informants: click any area to reveal' :c.mode === 'carpet' ? 'Carpet Bomb: press at start, drag to set direction' :
      c.mode === 'markA' ? 'Attack ping: click location' : c.mode === 'markD' ? 'Defend ping: click location' : performance.now() < this.noteT ? this.note : '';
  }
}
