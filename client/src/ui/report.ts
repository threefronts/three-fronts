import type { Moment, Report, Sample } from '../host/report';
import { getMap } from '../sim/maps';
import { esc, nameOf, type Ctx } from './ctx';
import { endStats } from './endstats';
import { renderPreview } from './preview';

export interface ReportButton { id: string; label: string; cta?: boolean; run: () => void }
type Metric = 'army' | 'earned' | 'kills';
const METRICS: [Metric, string][] = [['army', 'Army value'], ['earned', 'Cash earned'], ['kills', 'Kills']];

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const clock = (t: number) => `${Math.floor(t / 60)}:${Math.floor(t % 60).toString().padStart(2, '0')}`;
const num = (m: Metric, v: number) => (m === 'kills' ? String(v) : '$' + Math.round(v).toLocaleString('en-US'));
const short = (m: Metric, v: number) => (m === 'kills' ? String(v) : v >= 1000 ? `$${+(v / 1000).toFixed(1)}k` : `$${v}`);

const W = 600, H = 220, L = 52, R = 12, T = 10, B = 24;

function chart(c: Ctx, s: Sample[], m: Metric) {
  const ps = c.client.players, end = s[s.length - 1]?.t || 1, max = Math.max(1, ...s.flatMap((x) => x[m]));
  const raw = max / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = Math.max(m === 'kills' ? 1 : 0, (m === 'kills' ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10]).find((f) => f * mag >= raw)! * mag), yt = [0, 1, 2, 3, 4].map((i) => i * step), top = yt[4];
  const mins = Math.max(1, Math.ceil(end / 60 / 6)), xt = Array.from({ length: Math.floor(end / 60 / mins) + 1 }, (_, i) => i * mins * 60);
  const x = (t: number) => L + (t / end) * (W - L - R), y = (v: number) => H - B - (v / top) * (H - T - B);
  const lines = ps.map((p) => `<polyline fill="none" stroke="${hex(p.color)}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${s.map((q) => `${x(q.t).toFixed(1)},${y(q[m][p.id]).toFixed(1)}`).join(' ')}"/>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="achart">
    ${yt.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${short(m, v)}</text>`).join('')}
    ${xt.map((t) => `<text x="${x(t)}" y="${H - 6}" text-anchor="middle">${t / 60}m</text>`).join('')}
    ${lines}<line class="cross" y1="${T}" y2="${H - B}" style="display:none"/><rect class="hit" x="${L}" y="0" width="${W - L - R}" height="${H}" fill="transparent"/></svg>`;
}

function hover(c: Ctx, box: HTMLElement, s: Sample[], m: Metric) {
  const svg = box.querySelector('svg')!, cross = svg.querySelector('.cross') as SVGLineElement, tip = box.querySelector('.atip') as HTMLElement, end = s[s.length - 1]?.t || 1;
  svg.querySelector('.hit')!.addEventListener('mousemove', (e) => {
    const r = svg.getBoundingClientRect(), vx = ((e as MouseEvent).clientX - r.left) * (W / r.width), t = ((vx - L) / (W - L - R)) * end;
    const q = s.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a)), px = L + (q.t / end) * (W - L - R);
    cross.setAttribute('x1', String(px)); cross.setAttribute('x2', String(px)); cross.style.display = '';
    tip.innerHTML = `<b>${clock(q.t)}</b>${[...c.client.players].sort((a, b) => q[m][b.id] - q[m][a.id]).map((p) => `<div><i style="--c:${hex(p.color)}"></i>${esc(p.name)}<span>${num(m, q[m][p.id])}</span></div>`).join('')}`;
    tip.style.display = 'block'; tip.style.left = `${(px / W) * 100}%`; tip.classList.toggle('flip', px > W * 0.6);
  });
  svg.querySelector('.hit')!.addEventListener('mouseleave', () => { cross.style.display = 'none'; tip.style.display = 'none'; });
}

function heatmap(c: Ctx, r: Report) {
  const def = getMap(r.map), px = 300, box = document.createElement('div'), dots = document.createElement('canvas'), g = dots.getContext('2d')!;
  box.className = 'aheat'; dots.width = dots.height = px;
  for (let i = 0; i < r.deaths.length; i += 3) {
    g.fillStyle = hex(c.client.players[r.deaths[i + 2]]?.color ?? 0xffffff); g.globalAlpha = 0.55;
    g.beginPath(); g.arc((r.deaths[i] / def.size) * px, (r.deaths[i + 1] / def.size) * px, 3.5, 0, Math.PI * 2); g.fill();
  }
  box.append(renderPreview(def, px), dots);
  return box;
}

function moment(c: Ctx, m: Moment) {
  const p = c.client.players[m.owner], who = p ? esc(p.name) : 'Neutral';
  const text = m.k === 'defeat' ? `${who} was defeated` : m.k === 'captured' ? `${who} captured an objective` : m.k === 'heroLost' ? `${who} lost ${esc(nameOf(c, String(m.v), m.owner))}`
    : m.k === 'rankUp' ? `${who} reached General rank ${m.v}` : 'A bridge was destroyed';
  return `<li class="${m.k}"><time>${clock(m.t)}</time><i style="--c:${p ? hex(p.color) : 'var(--mute)'}"></i>${text}</li>`;
}

export async function showReport(c: Ctx, head: { title: string; color: string; sub: string }, buttons: ReportButton[], extra = '') {
  const el = document.getElementById('screen')!, r = await c.client.report();
  let metric: Metric = 'army';
  el.style.display = 'flex';
  el.innerHTML = `<div class="menu aar end"><div class="brand"><h1 style="color:${head.color}">${head.title}</h1><p>${head.sub}</p></div>
    <div class="acols"><section><h3>Battle record</h3>${endStats(c)}${extra}
      <h3>Over time</h3><div class="presets" id="metric">${METRICS.map(([k, l]) => `<button data-m="${k}">${l}</button>`).join('')}</div>
      <div class="alegend">${c.client.players.map((p) => `<span><i style="--c:${hex(p.color)}"></i>${esc(p.name)}</span>`).join('')}</div><div class="abox"></div></section>
      <section><h3>Casualties</h3><div id="heat"></div><small class="anote">Each dot is a lost unit, in its owner's colour.</small>
      <h3>Key moments</h3><ol class="amoments">${r.moments.map((m) => moment(c, m)).join('') || '<li>No key moments recorded.</li>'}</ol></section></div>
    <div class="lfoot"><div class="lbtns">${buttons.map((b) => `<button id="${b.id}" class="${b.cta ? 'cta' : 'ghost'}">${b.cta ? `<span>${b.label}</span>` : b.label}</button>`).join('')}</div></div></div>`;
  el.querySelector('#heat')!.append(heatmap(c, r));
  const draw = () => {
    const box = el.querySelector('.abox') as HTMLElement;
    box.innerHTML = chart(c, r.samples, metric) + '<div class="atip"></div>'; hover(c, box, r.samples, metric);
    el.querySelectorAll<HTMLElement>('#metric button').forEach((b) => b.classList.toggle('on', b.dataset.m === metric));
  };
  el.querySelectorAll<HTMLElement>('#metric button').forEach((b) => (b.onclick = () => { metric = b.dataset.m as Metric; draw(); }));
  draw();
  buttons.forEach((b) => ((el.querySelector('#' + b.id) as HTMLElement).onclick = b.run));
}
