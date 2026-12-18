import type { ViewUnit } from '../client/client';
import { classic, factionOf, nameOf, unitDef, type Ctx } from './ctx';
import { floorH, isHero, isInf } from '../sim/config';
import { UF } from '../host/protocol';

const LZ_R = 8, LZ_SECS = 14, LZ_LABEL: Record<string, string> = { airlift: 'LANDING ZONE', paradrop: 'DROP ZONE', ambush: 'AMBUSH POINT' };
const HEX = new Map<number, string>(), hex = (n: number) => { let s = HEX.get(n); if (s === undefined) HEX.set(n, (s = '#' + n.toString(16).padStart(6, '0'))); return s; };
const hpCol = (f: number) => (f > 0.6 ? '#5be37a' : f > 0.3 ? '#f0c040' : '#ff5a4a');

export class Overlay {
  g: CanvasRenderingContext2D; private warn: { x: number; z: number; r: number; until: number; start: number; owner: number }[] = [];
  private rangeKey = ''; private rangePoly: [number, number][] = []; private rangeAt = 0; private dpr = 1;
  private cameraKey = ''; private ringPaths = new Map<string, { cameraKey: string; terrainVersion: number; path: Path2D }>();
  constructor(private ctx: Ctx, private canvas: HTMLCanvasElement) { this.g = canvas.getContext('2d')!; }

  resize() { this.dpr = Math.min(1.5, devicePixelRatio); this.canvas.width = innerWidth * this.dpr; this.canvas.height = innerHeight * this.dpr; this.canvas.style.width = innerWidth + 'px'; this.canvas.style.height = innerHeight + 'px'; }
  private P(x: number, y: number, z: number) { return this.ctx.stage.project(x, y, z, { x: 0, y: 0, z: 0 }); }

  private ring(x: number, y: number, z: number, r: number, fill: string | null, stroke: string, lw = 2, n = 28) {
    const g = this.g, terrainVersion = this.ctx.client.terrainVersion, key = `${x}|${z}|${r}|${n}`;
    let cached = this.ringPaths.get(key);
    if (!cached || cached.cameraKey !== this.cameraKey || cached.terrainVersion !== terrainVersion) {
      const path = new Path2D();
      for (let i = 0; i <= n; i++) {
        const a = i / n * 6.2832, wx = x + Math.cos(a) * r, wz = z + Math.sin(a) * r;
        const p = this.P(wx, this.ctx.client.terrain.heightAt(wx, wz) + 0.3, wz);
        i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y);
      }
      cached = { cameraKey: this.cameraKey, terrainVersion, path }; this.ringPaths.set(key, cached);
      if (this.ringPaths.size > 256) this.ringPaths.delete(this.ringPaths.keys().next().value!);
    }
    if (fill) { g.fillStyle = fill; g.fill(cached.path); } g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(cached.path);
  }
  private bar(x: number, y: number, w: number, f: number, col: string) {
    const g = this.g, x0 = x - w / 2;
    g.beginPath(); g.rect(x0 - 2, y - 2, w + 4, 8); g.fillStyle = '#05070a'; g.fill();
    const fw = w * Math.max(0, Math.min(1, f)); if (fw > 0.5) { g.fillStyle = col; g.fillRect(x0, y, fw, 4); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x0, y, fw, 1); }
  }
  private text(s: string, x: number, y: number, col = '#fff', size = 11, bold = true) {
    const g = this.g; g.font = `${bold ? '600 ' : ''}${size}px system-ui, sans-serif`; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y);
  }
  private chevrons(x: number, y: number, n: number) {
    const g = this.g; g.lineJoin = 'round';
    for (let i = 0; i < n; i++) {
      const yy = y - i * 3.6; g.beginPath(); g.moveTo(x - 3.5, yy - 2.5); g.lineTo(x, yy); g.lineTo(x + 3.5, yy - 2.5);
      g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = 3.5; g.stroke(); g.strokeStyle = '#ffd34d'; g.lineWidth = 1.6; g.stroke();
    }
  }
  private textW(s: string) { this.g.font = '600 11px system-ui, sans-serif'; return this.g.measureText(s).width; }
  private placed: number[][] = [];
  private lockBeam(a: ViewUnit, t: ViewUnit, now: number) {
    const g = this.g, p = this.P(a.x, a.y + 1.3, a.z), x0 = p.x, y0 = p.y, q = this.P(t.x, t.y + 1, t.z);
    g.strokeStyle = `rgba(255,50,40,${0.3 + 0.6 * a.lock})`; g.lineWidth = a.lock >= 1 ? 1.6 : 1;
    if (a.lock < 1) { g.setLineDash([3, 5]); g.lineDashOffset = -now / 30; }
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(q.x, q.y); g.stroke(); g.setLineDash([]);
  }

  private lockMark(t: ViewUnit, k: number, mine: boolean, now: number) {
    const g = this.g, p = this.P(t.x, t.y + 1, t.z), done = k >= 1, s = (isInf(t.kind) ? 10 : 16) + 16 * (1 - k) + (done ? Math.sin(now / 90) * 1.5 : 0), L = s * 0.45;
    g.strokeStyle = done ? '#ff3b30' : 'rgba(255,110,70,.9)'; g.lineWidth = 2;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const cx = p.x + sx * s, cy = p.y + sy * s; g.beginPath(); g.moveTo(cx - sx * L, cy); g.lineTo(cx, cy); g.lineTo(cx, cy - sy * L); g.stroke(); }
    if (done || mine) this.pill(done ? 'LOCKED' : 'JAVELIN LOCK', p.x, p.y - s - 10, '#ff3b30', 9);
  }

  private pill(s: string, x: number, y: number, col = '#fff', size = 10, f = -1, stack = false) {
    const g = this.g; g.font = `600 ${size}px system-ui, sans-serif`; g.textAlign = 'center';
    const w = g.measureText(s).width + 12, h = size + 7;
    if (stack) { for (let i = 0; i < 6 && this.placed.some(([a, b, c, d]) => x - w / 2 < c && x + w / 2 > a && y - size - 3 < d && y - size - 3 + h > b); i++) y -= h + 2; this.placed.push([x - w / 2, y - size - 3, x + w / 2, y - size - 3 + h]); }
    g.beginPath(); g.roundRect(x - w / 2, y - size - 3, w, h, h / 2); g.fillStyle = 'rgba(8,11,15,.8)'; g.fill();
    if (f >= 0) { g.save(); g.clip(); g.fillStyle = col + '55'; g.fillRect(x - w / 2, y - size - 3, w * Math.min(1, f), h); g.restore(); }
    g.strokeStyle = col + '88'; g.lineWidth = 1; g.stroke();
    g.fillStyle = col; g.fillText(s, x, y);
  }

  private hitSeen = new Map<number, number>(); private lockWarnT = -99;
  private collectAlerts() {
    const c = this.ctx, cl = c.client, myTeam = cl.players[c.me]?.team ?? 0, t = cl.time, push = (x: number, z: number, text: string, gap = 6) => {
      if (c.recentAlerts.some((a) => t - a.t < gap && Math.hypot(a.x - x, a.z - z) < 30)) return;
      c.recentAlerts.push({ x, z, t, text }); if (c.recentAlerts.length > 20) c.recentAlerts.shift();
    };
    for (const e of cl.events) {
      const mine = e.owner === c.me, foe = e.owner !== undefined && cl.players[e.owner] && cl.players[e.owner].team !== myTeam;
      if (e.t === 'death' && mine) push(e.x, e.z, `${nameOf(c, e.k)} lost`);
      else if (e.t === 'incoming' && foe) push(e.x, e.z, 'Incoming strike', 2);
      else if (e.t === 'ambush') { push(e.x, e.z, mine ? 'Ambush sprung' : 'Enemy ambush', 2); if (!mine) c.controls?.flash(e.power ? 'Ambush: enemy fighters rise from cover' : 'Ambush! Enemy fighters pour out of a hidden cache'); }
      else if (mine && e.t === 'rankUp') c.controls?.flash(`Promoted to General rank ${e.rank} · pick a command power`);
      else if (e.t === 'storm' && foe) push(e.x, e.z, 'Sandstorm', 2);
      else if (mine && e.t === 'lockOn') { push(e.x, e.z, `${nameOf(c, e.k)} locked by a Javelin`, 4); if (t - this.lockWarnT > 12) { this.lockWarnT = t; c.controls?.flash(`Javelin lock on your ${nameOf(c, e.k)} · break line of sight or kill the team`); } }
    }
    for (const b of cl.buildings) {
      if (b.owner !== c.me || b.state !== 0 || b.lastHit < 0) continue;
      const seen = this.hitSeen.get(b.id); this.hitSeen.set(b.id, b.lastHit);
      if (seen !== undefined && b.lastHit > seen && t - b.lastHit < 2) push(b.cx, b.cz, `${nameOf(c, b.type)} under attack`, 8);
    }
  }

  private drawHabits(now: number, myTeam: number) {
    const c = this.ctx, cl = c.client, g = this.g, W = innerWidth, H = innerHeight, on = (p: { x: number; y: number }) => p.x > -40 && p.x < W + 40 && p.y > -40 && p.y < H + 40;
    for (const z of cl.zones) {
      if (z.until <= cl.time) continue;
      const pulse = 0.5 + 0.5 * Math.sin(now / 400), y = cl.terrain.heightAt(z.x, z.z);
      if (z.kind === 'flare') {
        this.ring(z.x, y, z.z, z.r, `rgba(255,244,190,${0.08 + pulse * 0.05})`, 'rgba(255,232,140,.7)', 2, 40);
        const p = this.P(z.x, y + 6, z.z); if (on(p)) this.pill(`FLARE ${Math.ceil(z.until - cl.time)}s`, p.x, p.y, '#ffe896', 10);
      } else if (z.kind === 'smoke') {
        this.ring(z.x, y, z.z, z.r, `rgba(170,175,180,${0.1 + pulse * 0.05})`, z.team === myTeam ? 'rgba(200,205,210,.55)' : 'rgba(255,150,70,.8)', 2, 40);
        const p = this.P(z.x, y + 6, z.z); if (on(p)) this.pill(`SMOKE ${Math.ceil(z.until - cl.time)}s`, p.x, p.y, '#c8cdd2', 10);
      } else {
        this.ring(z.x, y, z.z, z.r, `rgba(214,170,96,${0.1 + pulse * 0.05})`, z.team === myTeam ? 'rgba(230,190,110,.55)' : 'rgba(255,150,70,.8)', 2, 40);
        const p = this.P(z.x, y + 6, z.z); if (on(p)) this.pill(`SANDSTORM ${Math.ceil(z.until - cl.time)}s`, p.x, p.y, '#e6be6e', 10);
      }
    }
    for (const w of cl.wrecks) {
      const mine = w.owner === c.me, rec = mine && w.rec >= 0, scrap = !classic(c) && factionOf(c)?.id === 'militia' && w.scrap > 0;
      if (!rec && !scrap) continue;
      const p = this.P(w.x, w.y + 3, w.z); if (!on(p)) continue;
      if (rec) { this.pill(w.rec > 0 ? `RECOVERING ${Math.round(w.rec * 100)}%` : `RECOVER ${Math.max(0, Math.ceil(c.cfg.fx.recovery.window - w.t))}s`, p.x, p.y, '#7dff9a', 9, w.rec > 0 ? w.rec : 1 - w.t / c.cfg.fx.recovery.window, true); this.ring(w.x, w.y, w.z, 3.2, null, 'rgba(125,255,154,.55)', 1.5, 18); }
      else this.pill(`⚙ ${Math.round(w.scrap)}`, p.x, p.y, '#ffb35a', 9, -1, true);
    }
    for (const u of cl.units) {
      if (u.garrison) continue;
      if (u.painted && u.team !== myTeam) {
        const p = this.P(u.x, u.y + 1.2, u.z); if (!on(p)) continue;
        const r = 10 + Math.sin(now / 140) * 1.8, ang = now / 450;
        g.save(); g.translate(p.x, p.y); g.rotate(ang);
        g.strokeStyle = '#ff4d3a'; g.lineWidth = 1.8;
        for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; g.beginPath(); g.arc(0, 0, r, a + 0.25, a + 1.25); g.stroke(); }
        g.restore();
        g.fillStyle = '#ff4d3a'; g.beginPath(); g.arc(p.x, p.y, 2.2, 0, 6.283); g.fill();
        this.text('LOCKED', p.x, p.y - r - 6, '#ff6e5e', 9);
      }
      if (u.dug) { const b = this.P(u.x, cl.terrain.heightAt(u.x, u.z), u.z); if (!on(b)) continue; g.beginPath(); g.ellipse(b.x, b.y + 3, 11, 5, 0, 0.1, Math.PI - 0.1); g.strokeStyle = '#b8955a'; g.lineWidth = 2.5; g.stroke(); }
      if (u.cover) { const b = this.P(u.x, u.y + 1.8, u.z); if (on(b)) this.text('⛨', b.x + 12, b.y - 4, '#8cd8ff', 11); }
    }
    for (const b of cl.buildings) {
      if (b.type === 'speaker' && b.construct >= 1 && b.state === 0 && cl.explored(b.cx, b.cz)) {
        const pl = cl.players[b.owner], m = pl?.morale ?? 0, surge = (pl?.surgeT ?? 0) > 0;
        const period = surge ? 1100 : Math.max(1400, 2600 - m * 10);
        const ph = (now % period) / period, rad = c.cfg.fx.speaker.radius * (0.25 + ph * 0.75);
        const alpha = (1 - ph) * (surge ? 0.55 : 0.32);
        this.ring(b.cx, b.baseY + 0.2, b.cz, rad, null, surge ? `rgba(255,211,107,${alpha.toFixed(2)})` : `rgba(235,88,68,${alpha.toFixed(2)})`, surge ? 2.2 : 1.4, 36);
      }
      if (!b.painted || b.state !== 0) continue;
      const p = this.P(b.cx, b.baseY + b.floors * floorH(b.type) + 2.5, b.cz); if (on(p)) {
        const r = 12 + Math.sin(now / 140) * 1.8;
        g.strokeStyle = '#ff4d3a'; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, r, 0, 6.283); g.stroke();
        this.text('LOCKED', p.x, p.y - r - 6, '#ff6e5e', 9);
      }
    }
    if (c.mode === 'storm' && c.hover.ok) this.ring(c.hover.x, cl.terrain.heightAt(c.hover.x, c.hover.z), c.hover.z, c.cfg.powers.storm.radius, 'rgba(214,170,96,.1)', 'rgba(230,190,110,.9)', 2, 48);
    if (c.mode && LZ_LABEL[c.mode] && c.hover.ok) { const ok = cl.seeing(c.hover.x, c.hover.z), y = cl.terrain.heightAt(c.hover.x, c.hover.z), s = this.P(c.hover.x, y + 6, c.hover.z); this.ring(c.hover.x, y, c.hover.z, LZ_R, ok ? 'rgba(90,200,255,.1)' : 'rgba(255,70,50,.1)', ok ? 'rgba(90,200,255,.9)' : 'rgba(255,70,50,.9)', 2, 40); this.pill(ok ? LZ_LABEL[c.mode] : 'NO VISION', s.x, s.y, ok ? '#7dd3ff' : '#ff6b5a', 10); }
    if (c.mode === 'flare' && c.hover.ok) this.ring(c.hover.x, cl.terrain.heightAt(c.hover.x, c.hover.z), c.hover.z, c.cfg.powers.flare.radius, 'rgba(255,244,190,.12)', 'rgba(255,232,140,.9)', 2, 48);
  }

  draw(now: number) {
    const c = this.ctx, g = this.g, cl = c.client, W = innerWidth, H = innerHeight;
    this.cameraKey = `${c.stage.yaw}|${c.stage.zoom}|${c.stage.pitch}|${c.stage.target.x}|${c.stage.target.y}|${c.stage.target.z}|${W}|${H}`;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, W, H); this.placed = [];
    const myTeam = cl.players[c.me]?.team ?? 0;
    for (const e of cl.events) if ((e.t === 'heroReady' || e.t === 'heroLost') && cl.players[e.owner]) c.controls?.flash(e.owner === c.me ? (e.t === 'heroReady' ? `${nameOf(c, e.k, e.owner)} reporting for duty` : `${nameOf(c, e.k, e.owner)} is down · rebuild in ${c.cfg.hero.respawn}s`) : e.t === 'heroReady' ? `Enemy hero deployed: ${nameOf(c, e.k, e.owner)}` : `Enemy hero destroyed: ${nameOf(c, e.k, e.owner)}`);
    for (const e of cl.events) if (e.t === 'incoming' || e.t === 'airlift') this.warn.push({ x: e.x, z: e.z, r: e.r ?? LZ_R, until: now + (e.d ?? LZ_SECS) * 1000, start: now, owner: e.owner });
    this.warn = this.warn.filter((w) => w.until > now);
    this.collectAlerts();
    this.drawHabits(now, myTeam);

    for (const p of cl.points) {
      if (!cl.explored(p.x, p.z)) continue;
      const y = cl.terrain.heightAt(p.x, p.z), col = p.owner >= 0 ? hex(cl.players[p.ownerPlayer]?.color ?? 0x999999) : '#aaaaaa', r = c.cfg.points[p.kind as 'rig'].radius;
      this.ring(p.x, y, p.z, r, null, col + 'cc', 2);
      const s = this.P(p.x, y + 11, p.z);
      if (p.prog > 0.01 && p.capTeam >= 0) { const tc = hex(cl.players.find((q) => q.team === p.capTeam)?.color ?? 0xffffff); this.bar(s.x, s.y, 46, p.prog, tc); }
      this.pill(p.kind === 'supply' ? `SUPPLY $${Math.round(p.stock)}` : p.kind === 'plant' ? `POWER +${Math.round((c.cfg.points.plant.speed ?? 0) * 100)}% BUILD` : `OIL +${c.cfg.points[p.kind as 'rig'].income}/s`, s.x, s.y - 6, p.kind === 'supply' ? '#ffd072' : col, 10);
      if (p.kind === 'supply' && p.maxStock) this.bar(s.x, s.y + 6, 40, p.stock / p.maxStock, '#ffd072');
    }
    for (const w of this.warn) {
      const k = (now - w.start) / 1000, pulse = 0.5 + 0.5 * Math.sin(now / 120), mine = cl.players[w.owner]?.team === myTeam;
      this.ring(w.x, cl.terrain.heightAt(w.x, w.z), w.z, w.r, mine ? 'rgba(90,200,255,0.04)' : `rgba(255,60,40,${0.06 + pulse * 0.08})`, mine ? 'rgba(90,200,255,.6)' : `rgba(255,70,50,${0.5 + pulse * 0.4})`, 2, 40); void k;
    }
    for (const m of cl.markers) {
      const y = cl.terrain.heightAt(m.x, m.z), a = this.P(m.x, y, m.z), b = this.P(m.x, y + 14, m.z), col = m.kind === 'attack' ? '#ff5a45' : '#4fb4ff';
      g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      g.fillStyle = col; g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x + 22, b.y + 6); g.lineTo(b.x, b.y + 13); g.fill();
      this.pill(`${m.kind === 'attack' ? 'ATTACK' : 'DEFEND'} · ${cl.players[m.owner]?.name ?? ''}`, b.x + 30, b.y - 1, col, 10);
      this.ring(m.x, y, m.z, 6 + Math.sin(now / 250) * 0.8, null, col + '99', 1.5, 20);
    }
    for (const m of cl.mission?.marks ?? []) {
      const y = cl.terrain.heightAt(m.x, m.z), a = this.P(m.x, y, m.z), b = this.P(m.x, y + 16, m.z), col = '#f2b33d';
      g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      g.fillStyle = col; g.beginPath(); g.moveTo(b.x, b.y - 7); g.lineTo(b.x + 7, b.y); g.lineTo(b.x, b.y + 7); g.lineTo(b.x - 7, b.y); g.fill();
      this.pill(m.label.toUpperCase(), b.x, b.y - 18, col, 10);
      this.ring(m.x, y, m.z, 8 + Math.sin(now / 300), null, col + 'aa', 1.5, 24);
    }
    c.pings = c.pings.filter((p) => now - p.t < 700);
    for (const p of c.pings) { const k = (now - p.t) / 700; this.ring(p.x, cl.terrain.heightAt(p.x, p.z), p.z, 0.8 + k * 3.5, null, p.c + Math.round((1 - k) * 255).toString(16).padStart(2, '0'), 2, 18); }

    if (c.debug.showRange) this.drawRange();

    for (const b of cl.buildings) {
      if (b.state === 2) continue;
      const hp = b.hp ?? b.frac, mine = b.owner === c.me, hurt = hp < Math.min(1, b.construct) - 0.01 || b.frac < 0.999, hov = c.hover.bld === b || c.selB === b.id, building = b.construct < 1;
      if (!hurt && !hov && !building && !(mine && (b.queue.length || b.research)) && b.garrison === 0) continue;
      const p = this.P(b.cx, b.baseY + b.floors * floorH(b.type) + 1.5, b.cz); if (p.x < -50 || p.x > W + 50 || p.y < -50 || p.y > H + 50) continue;
      let y = p.y; if (building) { this.bar(p.x, y, 54, b.construct, '#f2b33d'); this.pill(`BUILDING ${(b.construct * 100) | 0}%`, p.x, y - 7, '#f2b33d', 10); y -= 18; }
      if (hurt || hov) { this.bar(p.x, y, 54, hp, hpCol(hp)); y -= 8; }
      if (b.research && mine) { const u = c.cfg.upgrades[b.research.r]; this.pill(`▲ ${(u?.name ?? '').toUpperCase()} ${Math.max(0, Math.ceil(b.research.t))}s`, p.x, y - 4, '#c89bff', 10, 1 - b.research.t / (u?.time ?? 1)); y -= 19; }
      if (b.queue.length && mine) { const q = b.queue[0], tot = unitDef(c, q.kind, b.owner).buildTime; this.pill(`${nameOf(c, q.kind, b.owner).toUpperCase()}${b.queue.length > 1 ? ` +${b.queue.length - 1}` : ''} ${Math.max(0, Math.ceil(q.t))}s`, p.x, y - 4, '#6cb8ff', 10, 1 - q.t / tot); y -= 19; }
      if (b.capacity > 0 && (b.garrison > 0 || hov)) this.text(`⌂ ${b.garrison}/${b.capacity}`, p.x, y, b.gTeam >= 0 ? hex(cl.players.find((q) => q.team === b.gTeam)?.color ?? 0xffffff) : '#ddd', 11);
      if (hov && c.selB === b.id) this.text(`${nameOf(c, b.type, b.owner).toUpperCase()} ${(hp * 100) | 0}%`, p.x, y - 10, '#fff', 11);
    }

    const rb = c.selB !== null ? cl.bById.get(c.selB) : undefined;
    if (rb?.rally && rb.owner === c.me) {
      const { x, z } = rb.rally, y = cl.terrain.heightAt(x, z), a = this.P(rb.cx, rb.baseY + 1, rb.cz), f = this.P(x, y, z), top = this.P(x, y + 7, z);
      g.setLineDash([5, 6]); g.lineDashOffset = -now / 40; g.strokeStyle = 'rgba(125,211,255,.75)'; g.lineWidth = 2; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(f.x, f.y); g.stroke(); g.setLineDash([]);
      g.strokeStyle = '#dff4ff'; g.lineWidth = 2; g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(top.x, top.y); g.stroke();
      const wv = Math.sin(now / 180) * 2; g.fillStyle = '#7dd3ff'; g.beginPath(); g.moveTo(top.x, top.y); g.lineTo(top.x + 16, top.y + 4 + wv); g.lineTo(top.x, top.y + 10); g.fill();
      this.ring(x, y, z, 2.5 + Math.sin(now / 250) * 0.4, null, 'rgba(125,211,255,.8)', 1.5, 20);
    }
    const sel = c.sel, groupOf = new Map<number, number>();
    for (const [n, ids] of c.groups) for (const id of ids) groupOf.set(id, n);
    const lockOf = new Map<number, number>(); for (const u of cl.units) if (u.lock > 0 && u.target) lockOf.set(u.target, Math.max(lockOf.get(u.target) ?? 0, u.lock));
    for (const u of cl.units) {
      if (u.garrison) continue;
      if (u.lock > 0) { const t = cl.unitById.get(u.target); if (t && !t.garrison) this.lockBeam(u, t, now); }
      if (u.flags & UF.lockedOn) this.lockMark(u, u.flags & UF.lockDone ? 1 : lockOf.get(u.id) ?? 0.5 + 0.5 * Math.sin(now / 160), u.owner === c.me, now);
      const mine = u.owner === c.me, selected = sel.has(u.id), hurt = u.hp < u.maxHp - 0.5, hov = c.hover.unit === u;
      if (u.rank > 0) { const p = this.P(u.x, u.y + (u.kind === 'heli' || u.kind === 'chinook' ? 3 : 2.4), u.z); if (p.x > -20 && p.x < W + 20 && p.y > -20 && p.y < H + 20) this.chevrons(p.x - (isInf(u.kind) ? 18 : 22), p.y + 2, u.rank); }
      if (isHero(u.kind)) { const base = this.P(u.x, cl.terrain.heightAt(u.x, u.z), u.z), top = this.P(u.x, u.y + 4.2, u.z); g.beginPath(); g.ellipse(base.x, base.y + 2, 24, 11, 0, 0, 6.283); g.strokeStyle = u.stealth ? 'rgba(255,211,77,.35)' : '#ffd34d'; g.lineWidth = 2; g.stroke(); this.text('♛', top.x, top.y, '#ffd34d', 14); }
      if (!selected && !hurt && !hov) continue;
      const p = this.P(u.x, u.y + (u.kind === 'heli' || u.kind === 'chinook' ? 3 : 2.4), u.z); if (p.x < -40 || p.x > W + 40 || p.y < -40 || p.y > H + 40) continue;
      const col = hex(cl.players[u.owner]?.color ?? 0xffffff);
      if (selected || hov) { const base = this.P(u.x, cl.terrain.heightAt(u.x, u.z), u.z), rx = isInf(u.kind) ? 13 : 20, ry = isInf(u.kind) ? 6 : 9; g.beginPath(); g.ellipse(base.x, base.y + 2, rx, ry, 0, 0, 6.283); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 3.5; g.stroke(); g.strokeStyle = selected ? '#9ff0b4' : col; g.lineWidth = selected ? 2 : 1.5; g.stroke(); }
      const bw = isInf(u.kind) ? 26 : 34, gn = groupOf.get(u.id);
      this.bar(p.x, p.y, bw, u.hp / u.maxHp, mine || hov ? hpCol(u.hp / u.maxHp) : '#ff6b5a');
      if (selected && gn !== undefined) this.pill(String(gn), p.x + bw / 2 + 9, p.y, '#9ff0b4', 9);
      if (selected && u.deploy) this.pill(u.deploy === 1 ? 'SETTING UP' : u.lock >= 0 ? 'LOCK-ON' : 'DEPLOYED', p.x, p.y - 6, '#ffd34d', 9, -1, true);
      if (selected && u.flags & UF.tandem) this.pill('TANDEM', p.x, p.y - 6, '#ff9a3c', 9, -1, true);
    }

    if (c.cursor) this.pill(c.cursor.text, c.cursor.x + 18 + this.textW(c.cursor.text) / 2, c.cursor.y + 28, c.cursor.col, 11);
    if (c.mode === 'build' && c.build.ghost && c.build.type) this.drawGhost(c.build.ghost, c.cfg.buildings[c.build.type]);
    if (c.mode === 'barrage' && c.hover.ok) this.ring(c.hover.x, cl.terrain.heightAt(c.hover.x, c.hover.z), c.hover.z, c.cfg.powers.barrage.radius, 'rgba(255,90,60,.08)', 'rgba(255,90,60,.9)', 2, 48);
    const pr = c.mode && c.mode !== 'barrage' && c.mode !== 'storm' && c.mode !== 'flare' ? (c.cfg.powers as Record<string, { radius?: number; splash?: number }>)[c.mode] : undefined, prR = pr?.radius || pr?.splash;
    if (prR && c.hover.ok) this.ring(c.hover.x, cl.terrain.heightAt(c.hover.x, c.hover.z), c.hover.z, prR, 'rgba(110,220,255,.08)', 'rgba(110,220,255,.9)', 2, 48);
    if ((c.mode === 'carpet' || c.mode === 'strafe') && c.hover.ok) {
      const s = c.carpet ?? { x: c.hover.x, z: c.hover.z };
      if (c.carpet) { const a = this.P(s.x, cl.terrain.heightAt(s.x, s.z) + 1, s.z), b = this.P(c.hover.x, cl.terrain.heightAt(c.hover.x, c.hover.z) + 1, c.hover.z); g.strokeStyle = '#ff5a3c'; g.lineWidth = 3; g.setLineDash([8, 6]); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.setLineDash([]); }
      else this.ring(c.hover.x, cl.terrain.heightAt(c.hover.x, c.hover.z), c.hover.z, 8, null, '#ff5a3c', 2);
    }
    if (c.box) { const { x0, y0, x1, y1 } = c.box; g.fillStyle = 'rgba(120,200,255,.12)'; g.strokeStyle = 'rgba(160,220,255,.9)'; g.lineWidth = 1; g.fillRect(x0, y0, x1 - x0, y1 - y0); g.strokeRect(x0, y0, x1 - x0, y1 - y0); }

    if (c.debug.showAI) for (const a of cl.ai) {
      const pl = cl.players[a.pid]; const hq = cl.buildings.find((b) => b.type === 'hq' && b.owner === a.pid); if (!hq) continue;
      const p = this.P(hq.cx, hq.baseY + 12, hq.cz); this.text(`${pl.name} [${a.diff}] ${a.phase} → ${a.target} · tasks ${a.tasks}`, p.x, p.y, hex(pl.color), 11);
    }
    if (c.debug.showHeight && c.hover.ok) { const p = this.P(c.hover.x, cl.terrain.heightAt(c.hover.x, c.hover.z), c.hover.z); this.text(`h=${cl.terrain.heightAt(c.hover.x, c.hover.z).toFixed(1)}  (${c.hover.x.toFixed(0)}, ${c.hover.z.toFixed(0)})`, p.x, p.y - 12, '#ffe08a', 11); }
  }

  private drawGhost(r: { ok: boolean; cx: number; cz: number; yaw: number; reason: string }, d: { w: number; d: number }) {
    const c = this.ctx, g = this.g, t = c.client.terrain, hw = d.w, hd = d.d, cs = Math.cos(r.yaw), sn = Math.sin(r.yaw);
    const toW = (lx: number, lz: number): [number, number] => [r.cx + lx * cs - lz * sn, r.cz + lx * sn + lz * cs];
    const q = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, lz]) => { const [x, z] = toW(lx, lz); return this.P(x, t.heightAt(x, z) + 0.4, z); });
    g.beginPath(); q.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath();
    g.fillStyle = r.ok ? 'rgba(90,230,130,.3)' : 'rgba(255,80,60,.34)'; g.fill(); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 4; g.stroke(); g.strokeStyle = r.ok ? '#7dffa6' : '#ff6b5a'; g.lineWidth = 2; g.setLineDash(r.ok ? [] : [6, 4]); g.stroke(); g.setLineDash([]);
    const cx = r.cx, cz = r.cz;
    if (r.ok) {
      const ang = c.build.dir ?? (r.yaw + Math.PI / 2);
      const dx = Math.cos(ang), dz = Math.sin(ang), len = Math.max(d.w, d.d) + 6;
      const [sx, sz] = toW(0, hd);
      const ex = cx + dx * len, ez = cz + dz * len;
      const p0 = this.P(sx, t.heightAt(sx, sz) + 0.6, sz), p1 = this.P(ex, t.heightAt(ex, ez) + 0.6, ez);
      const vx = p1.x - p0.x, vy = p1.y - p0.y, vl = Math.hypot(vx, vy) || 1, ux = vx / vl, uy = vy / vl;
      g.beginPath(); g.moveTo(p0.x, p0.y); g.lineTo(p1.x, p1.y);
      g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 5; g.stroke();
      g.strokeStyle = c.build.anchor ? '#ffd978' : '#7dffa6'; g.lineWidth = 2.5; g.stroke();
      g.beginPath(); g.moveTo(p1.x, p1.y);
      g.lineTo(p1.x - ux * 10 - uy * 6, p1.y - uy * 10 + ux * 6);
      g.lineTo(p1.x - ux * 10 + uy * 6, p1.y - uy * 10 - ux * 6);
      g.closePath(); g.fillStyle = c.build.anchor ? '#ffd978' : '#7dffa6'; g.fill();
      this.pill('EXIT', p1.x + ux * 22, p1.y + uy * 14, c.build.anchor ? '#ffd978' : '#7dffa6', 10);
      this.drawPlacementRings(cx, cz);
    } else { const p = this.P(cx, t.heightAt(cx, cz) + 4, cz); this.pill(r.reason, p.x, p.y, '#ff9a8a', 12); }
  }

  private drawRing(cx: number, cz: number, radius: number, stroke: string, dash: number[] = []) {
    if (radius <= 0) return;
    const g = this.g, t = this.ctx.client.terrain, steps = 48;
    g.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2, x = cx + Math.cos(a) * radius, z = cz + Math.sin(a) * radius;
      const p = this.P(x, t.heightAt(x, z) + 0.35, z);
      if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y);
    }
    g.closePath();
    g.save();
    g.setLineDash(dash);
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 3.5; g.stroke();
    g.strokeStyle = stroke; g.lineWidth = 1.6; g.stroke();
    g.restore();
  }

  private drawPlacementRings(cx: number, cz: number) {
    const c = this.ctx, bt = c.build.type; if (!bt) return;
    const bd = c.cfg.buildings[bt];
    if (bd.gun) {
      this.drawRing(cx, cz, bd.gun.range, 'rgba(255,112,86,.85)');
      if (bd.gun.minRange) this.drawRing(cx, cz, bd.gun.minRange, 'rgba(255,206,96,.7)', [6, 5]);
    }
    if (bt === 'radar' || bt === 'uplink') this.drawRing(cx, cz, bd.vision ?? 75, 'rgba(98,214,255,.72)', [8, 5]);
    else if (bt === 'recoverybay') this.drawRing(cx, cz, bd.vision ?? 35, 'rgba(110,235,160,.75)', [6, 4]);
    else if (bt === 'speaker') this.drawRing(cx, cz, c.cfg.fx.speaker.radius, 'rgba(255,205,86,.75)', [6, 4]);
    else if (bt === 'cache') this.drawRing(cx, cz, c.cfg.fx.cache.radius, 'rgba(240,175,90,.75)', [5, 5]);
    else if (bt === 'dropzone') this.drawRing(cx, cz, 14, 'rgba(110,235,160,.7)', [6, 4]);
  }

  private drawRange() {
    const c = this.ctx, cl = c.client, u = cl.units.find((v) => c.sel.has(v.id) && v.kind !== 'squad' || c.sel.has(v.id)); if (!u || u.garrison && false) return;
    const def = unitDef(c, u.kind, u.owner), key = `${u.id}|${(u.x / 1.5) | 0}|${(u.z / 1.5) | 0}|${cl.terrainVersion}`, now = performance.now();
    if (key !== this.rangeKey && now - this.rangeAt > 120) {
      this.rangeKey = key; this.rangeAt = now; this.rangePoly = [];
      const gar = u.garrison ? cl.bById.get(u.garrison) : null, ay = gar ? gar.baseY + gar.floors * floorH(gar.type) - 0.6 : u.y + def.eye, mult = gar ? c.cfg.garrison.rangeBonus : 1;
      const direct = def.weapon !== 'shell' && u.kind !== 'heli', hb = c.cfg.terrain.heightRangeBonus;
      for (let a = 0; a < 56; a++) {
        const ang = a / 56 * 6.2832, dx = Math.cos(ang), dz = Math.sin(ang); let best = def.minRange, horizon = -1e9;
        for (let r = 3; r < def.range * mult * (1 + hb) + 2; r += 2) {
          const x = u.x + dx * r, z = u.z + dz * r; if (x < 0 || z < 0 || x > cl.size || z > cl.size) break;
          const ty = cl.surface(x, z), eff = def.range * mult * (u.kind === 'heli' ? 1 : 1 + hb * Math.max(-1, Math.min(1, (ay - ty) / 8)));
          if (r > eff) break;
          const slope = (ty + 1 - ay) / r;
          if (direct) { if (slope < horizon) { horizon = Math.max(horizon, (ty - ay) / r); continue; } horizon = Math.max(horizon, (ty - ay) / r); }
          best = r;
        }
        this.rangePoly.push([u.x + dx * best, u.z + dz * best]);
      }
    }
    if (!this.rangePoly.length) return;
    const g = this.g; g.beginPath();
    this.rangePoly.forEach(([x, z], i) => { const p = this.P(x, cl.terrain.heightAt(x, z) + 0.4, z); i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); });
    g.closePath(); g.fillStyle = 'rgba(255,255,255,.07)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.5; g.stroke();
  }
}

export class Minimap {
  g: CanvasRenderingContext2D; base: HTMLCanvasElement; private baseVer = -1; private baseAt = 0; S = 236;
  constructor(private ctx: Ctx, public canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d')!; canvas.width = canvas.height = this.S; this.base = document.createElement('canvas');
    canvas.addEventListener('mousedown', (e) => { if (e.button === 0) this.jump(e); else if (e.button === 2) this.order(e); });
    canvas.addEventListener('mousemove', (e) => { if (e.buttons & 1) this.jump(e); }); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  private scale() { return this.S / (this.ctx.client.size * 1.25); }
  private toWorld(e: MouseEvent): [number, number] {
    const r = this.canvas.getBoundingClientRect(), s = this.scale(), yaw = this.ctx.stage.yaw, h = this.ctx.client.size / 2;
    const k = this.S / (r.width || this.S), cx = (e.clientX - r.left) * k - this.S / 2, cy = (e.clientY - r.top) * k - this.S / 2;
    return [h + (Math.cos(yaw) * cx + Math.sin(yaw) * cy) / s, h + (-Math.sin(yaw) * cx + Math.cos(yaw) * cy) / s];
  }
  private jump(e: MouseEvent) { const [x, z] = this.toWorld(e), S = this.ctx.client.size, t = this.ctx.stage.target; t.x = Math.max(0, Math.min(S, x)); t.z = Math.max(0, Math.min(S, z)); }
  private order(e: MouseEvent) { const [x, z] = this.toWorld(e), c = this.ctx; if (c.sel.size) c.client.send({ c: 'move', ids: [...c.sel], x, z, attack: e.shiftKey }); }

  private pings: { x: number; z: number; t: number; good: boolean }[] = []; private seen = new Map<number, number>();
  private ping(x: number, z: number, good: boolean, now: number) {
    if (!this.pings.some((p) => p.good === good && now - p.t < 3000 && Math.hypot(p.x - x, p.z - z) < 25)) this.pings.push({ x, z, t: now, good });
  }
  private collectPings(now: number) {
    const c = this.ctx, cl = c.client, myTeam = cl.players[c.me]?.team, foe = (o: number) => cl.players[o] !== undefined && cl.players[o].team !== myTeam;
    for (const e of cl.events) {
      if ((e.owner === c.me && (e.t === 'built' || e.t === 'upgrade' || e.t === 'heroReady' || e.t === 'recovered')) || (e.t === 'captured' && e.team === myTeam)) this.ping(e.x, e.z, true, now);
      else if ((e.t === 'death' && e.owner === c.me) || ((e.t === 'incoming' || e.t === 'ambush') && foe(e.owner))) this.ping(e.x, e.z, false, now);
    }
    if (this.seen.size > 3000) this.seen.clear();
    for (const u of cl.units) if (u.owner === c.me) { const p = this.seen.get(u.id); if (p !== undefined && u.hp < p) this.ping(u.x, u.z, false, now); this.seen.set(u.id, u.hp); }
    for (const b of cl.buildings) if (b.owner === c.me) { const k = -1 - b.id, p = this.seen.get(k); if (p !== undefined && b.lastHit > p) this.ping(b.cx, b.cz, false, now); this.seen.set(k, b.lastHit); }
    this.pings = this.pings.filter((p) => now - p.t < 4000);
  }

  private fogCv = document.createElement('canvas'); private fogVer = -1;
  private bakeFog() {
    const cl = this.ctx.client, n = cl.fogN, cv = this.fogCv; cv.width = cv.height = n; this.fogVer = cl.fogVersion;
    const g = cv.getContext('2d')!, img = g.createImageData(n, n);
    for (let i = 0; i < n * n; i++) { img.data[i * 4 + 3] = [236, 120, 0][cl.fog[i]]; img.data[i * 4] = 4; img.data[i * 4 + 1] = 7; img.data[i * 4 + 2] = 12; }
    g.putImageData(img, 0, 0);
  }

  private bake() {
    const cl = this.ctx.client, t = cl.terrain, S = cl.size, n = t.n, urban = cl.biome === 'urban', desert = cl.biome === 'desert';
    this.base.width = this.base.height = S;
    const g = this.base.getContext('2d')!, img = g.createImageData(S, S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const k = j * n + i, h = t.h[k], l = (t.h[k + 1] - t.h[k + n]) * 0.5 + 0.8, o = (j * S + i) * 4, pv = t.paved[k];
      let r, gg, b;
      if (h < t.waterLevel) { r = 20; gg = 60 + h * 6; b = 90; }
      else if (pv > 0.55) { r = 70; gg = 72; b = 78; }
      else if (pv > 0.3) { r = 110; gg = 108; b = 100; }
      else if (desert) { r = 150 + h * 2; gg = 120 + h * 1.5; b = 80; }
      else if (urban) { r = 70 + h; gg = 88 + h; b = 60; }
      else { r = 60 + h * 2; gg = 85 + h * 1.5; b = 45 + h; }
      const k2 = l * (1 - t.scorch[k] * 0.7);
      img.data[o] = r * k2; img.data[o + 1] = gg * k2; img.data[o + 2] = b * k2; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }

  draw(now: number) {
    const c = this.ctx, g = this.g, cl = c.client, S = this.S;
    if (cl.terrainVersion !== this.baseVer && now - this.baseAt > 2500) { this.baseVer = cl.terrainVersion; this.baseAt = now; this.bake(); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0a0f14'; g.fillRect(0, 0, S, S);
    const yaw = c.stage.yaw, s = this.scale(), cs = Math.cos(yaw), sn = Math.sin(yaw), h = cl.size / 2;
    g.setTransform(cs * s, sn * s, -sn * s, cs * s, S / 2 - (cs * h - sn * h) * s, S / 2 - (sn * h + cs * h) * s);
    g.imageSmoothingEnabled = true; if (this.base.width > 1) g.drawImage(this.base, 0, 0);
    if (cl.fogN) { if (this.fogVer !== cl.fogVersion) this.bakeFog(); g.drawImage(this.fogCv, 0, 0, cl.size, cl.size); }
    const u = 1 / s * 0.7;
    for (const p of cl.points) { if (!cl.explored(p.x, p.z)) continue; g.fillStyle = p.owner >= 0 ? hex(cl.players[p.ownerPlayer]?.color ?? 0x999999) : '#cfcfcf'; g.fillRect(p.x - 0.03 * u * 60, p.z - 0.03 * u * 60, 0.06 * u * 60, 0.06 * u * 60); }
    let lastFill = '';
    for (const b of cl.buildings) if (b.state < 2 && b.owner >= 0) { const f = hex(cl.players[b.owner]?.color ?? 0xffffff); if (f !== lastFill) g.fillStyle = lastFill = f; g.fillRect(b.cx - b.w, b.cz - b.d, b.w * 2, b.d * 2); }
    const ud = 4 / s;
    for (const un of cl.units) { if (un.garrison) continue; const f = hex(cl.players[un.owner]?.color ?? 0xffffff); if (f !== lastFill) g.fillStyle = lastFill = f; g.fillRect(un.x - ud / 2, un.z - ud / 2, ud, ud); }
    this.collectPings(now);
    for (const p of this.pings) {
      const k = (now - p.t) / 4000, col = p.good ? '79,180,255' : '255,74,61';
      g.fillStyle = `rgba(${col},${1 - k})`; g.beginPath(); g.arc(p.x, p.z, 3 / s, 0, 6.28); g.fill();
      if (k < 0.5) { g.strokeStyle = `rgba(${col},${1 - k * 2})`; g.lineWidth = 1.5 / s; g.beginPath(); g.arc(p.x, p.z, (3 + k * 24) / s, 0, 6.28); g.stroke(); }
    }
    for (const m of cl.markers) { g.strokeStyle = m.kind === 'attack' ? '#ff5a45' : '#4fb4ff'; g.lineWidth = 2; g.beginPath(); g.arc(m.x, m.z, 7, 0, 6.28); g.stroke(); }
    g.fillStyle = '#f2b33d'; for (const m of cl.mission?.marks ?? []) { g.beginPath(); g.arc(m.x, m.z, 5 / s, 0, 6.28); g.fill(); }
    const t = c.stage.target, vh = c.stage.zoom / 2, vw = vh * innerWidth / innerHeight;
    g.save(); g.translate(t.x, t.z); g.rotate(-yaw + Math.PI); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.strokeRect(-vw, -vh * 1.4, vw * 2, vh * 2.8); g.restore();
  }
}
