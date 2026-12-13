import type { ViewUnit } from '../client/client';
import { factionOf, nameOf, unitDef, type Ctx } from './ctx';
import { backToMenu } from './session';
import { endStats } from './endstats';

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

// Spectator panel: per-player economy and army readout, time controls, camera director toggle, and the result screen.
export class Spectate {
  directed = false; private el = document.createElement('div'); private next = 0; private over = false;
  constructor(private ctx: Ctx) {
    this.el.id = 'spec'; this.el.className = 'panel';
    document.getElementById('hud')!.appendChild(this.el);
    this.el.addEventListener('click', (e) => this.onClick(e));
  }

  update(now: number) {
    const cl = this.ctx.client;
    if (!this.over && cl.winner !== -2) { this.over = true; this.endScreen(); }
    if (now < this.next) return;
    this.next = now + 250; this.draw();
  }

  private onClick(e: MouseEvent) {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-s]'); if (!b) return;
    const cl = this.ctx.client, a = b.dataset.s!;
    if (a === 'menu') backToMenu();
    else if (a === 'dir') this.directed = !this.directed;
    else if (a === 'pause') cl.send({ c: 'pause', v: !cl.paused });
    else { cl.send({ c: 'pause', v: false }); cl.send({ c: 'speed', v: +a }); }
    this.next = 0;
  }

  private draw() {
    const c = this.ctx, cl = c.client, t = cl.time, mm = Math.floor(t / 60), ss = Math.floor(t % 60).toString().padStart(2, '0');
    const army = new Map<number, { n: number; v: number }>();
    for (const u of cl.units) { const e = army.get(u.owner) ?? { n: 0, v: 0 }; e.n++; e.v += unitDef(c, u.kind, u.owner).cost; army.set(u.owner, e); }
    const blds = new Map<number, number>();
    for (const b of cl.buildings) if (b.owner >= 0 && b.state === 0 && b.construct >= 1) blds.set(b.owner, (blds.get(b.owner) ?? 0) + 1);
    const rows = cl.players.map((p) => {
      const a = army.get(p.id) ?? { n: 0, v: 0 };
      return `<div class="sr${p.defeated ? ' dead' : ''}" style="--c:${hex(p.color)}"><i></i><b>${p.name}</b><small>${factionOf(c, p.id)?.short ?? ''} · T${p.team + 1}</small><span>$${Math.floor(p.money)}<small> +${p.income.toFixed(1)}/s</small></span><span>${a.n} units<small> $${Math.round(a.v)}</small></span><span>${blds.get(p.id) ?? 0} bldg</span></div>`;
    }).join('');
    const speeds: [string, string, boolean][] = [['pause', '❚❚', cl.paused], ['1', '1×', !cl.paused && cl.speed === 1], ['2', '2×', !cl.paused && cl.speed === 2], ['4', '4×', !cl.paused && cl.speed === 4]];
    const u = [...c.sel].map((id) => cl.unitById.get(id)).filter((x): x is ViewUnit => !!x), b = c.selB !== null ? cl.bById.get(c.selB) : undefined;
    const info = b ? `${nameOf(c, b.type, b.owner)} · ${b.owner >= 0 ? cl.players[b.owner].name : 'Neutral'} · integrity ${Math.round(b.frac * 100)}%`
      : u.length ? `${u.length} selected · ${[...new Set(u.map((x) => nameOf(c, x.kind, x.owner)))].join(', ')}` : 'Click a unit or building to inspect';
    this.el.innerHTML = `<div class="sh"><h4>Spectating · ${cl.mapName}</h4><span>${mm}:${ss}</span></div>
      <div class="sc">${speeds.map(([s, l, on]) => `<button data-s="${s}" class="${on ? 'on' : ''}">${l}</button>`).join('')}<button data-s="dir" class="${this.directed ? 'on' : ''}">Director</button><button data-s="menu">Menu</button></div>
      ${rows}<div class="spi">${info}</div>`;
  }

  private endScreen() {
    const c = this.ctx, cl = c.client, el = document.getElementById('screen')!, w = cl.winner;
    const who = w < 0 ? 'No survivors' : cl.players.filter((p) => p.team === w).map((p) => factionOf(c, p.id)?.name ?? p.name).join(' & ');
    el.style.display = 'flex';
    el.innerHTML = `<div class="card end"><h1 style="color:#f2b33d">${w < 0 ? 'DRAW' : `TEAM ${w + 1} WINS`}</h1><p>${who} · ${Math.floor(cl.time / 60)}m ${Math.floor(cl.time % 60)}s</p>${endStats(c)}
      <button id="watch" class="ghost">KEEP WATCHING</button><button id="back" class="cta"><span>BACK TO MENU</span></button></div>`;
    (el.querySelector('#watch') as HTMLElement).onclick = () => (el.style.display = 'none');
    (el.querySelector('#back') as HTMLElement).onclick = () => backToMenu();
  }
}
