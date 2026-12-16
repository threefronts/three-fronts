import { getFaction } from '../../sim/factions';
import { getMap } from '../../sim/maps';
import { Rng } from '../../sim/rng';
import { MISSIONS } from '../../campaign/missions';
import { loadProgress, unlocked } from '../../campaign/progress';
import type { MissionDef } from '../../campaign/run';
import type { LobbyResult } from '../lobby';
import { gameSettings, storedQuality } from '../settings';
import { portrait } from './portrait';
import './campaign.css';

const W = 1000, H = 500, OPS = 5;
export const FC: Record<string, string> = { aegis: '#3b82f6', dominion: '#d6372a', militia: '#c99a2e' };
const CAMPAIGNS = ['aegis', 'dominion', 'militia'] as const;
// Map pins per campaign, in operation order. Slots beyond the built missions show as "in planning".
const PINS: Record<string, [number, number][]> = { aegis: [[268, 214], [300, 250], [214, 300], [356, 170], [420, 232]], dominion: [[760, 160], [820, 214], [700, 236], [866, 120], [790, 300]], militia: [[560, 330], [612, 372], [520, 404], [664, 304], [600, 440]] };
const LANDS: number[][] = [[250, 230, 190, 120], [600, 380, 120, 80], [790, 200, 150, 110], [470, 150, 70, 40], [120, 110, 40, 30], [930, 400, 40, 30]];
const REGIONS: [number, number, string][] = [[240, 140, 'Western march'], [600, 470, 'Dune provinces'], [800, 70, 'Iron highlands'], [470, 290, 'Grey sea']];
type Pin = { m?: MissionDef; i: number; c: string; at: [number, number] };

function blob(rng: Rng, [cx, cy, rx, ry]: number[]) {
  const ph = Array.from({ length: 5 }, () => rng.range(0, 6.3)), n = 140;
  return (s = 1) => `M${Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, k = 1 + 0.15 * Math.sin(a * 3 + ph[0]) + 0.09 * Math.sin(a * 5 + ph[1]) + 0.05 * Math.sin(a * 9 + ph[2]) + 0.035 * Math.sin(a * 17 + ph[3]) + 0.02 * Math.sin(a * 31 + ph[4]);
    return `${(cx + Math.cos(a) * rx * k * s).toFixed(1)},${(cy + Math.sin(a) * ry * k * s).toFixed(1)}`;
  }).join('L')}Z`;
}

const pinsOf = (c: string): Pin[] => PINS[c].slice(0, OPS).map((at, i) => ({ m: MISSIONS.filter((m) => m.campaign === c)[i], i, c, at }));
const statusOf = (p: Pin, done: string[]) => (!p.m ? 'plan' : done.includes(p.m.id) ? 'done' : unlocked(p.m) ? 'open' : 'locked');

function svg(done: string[]) {
  const rng = new Rng(4242), shapes = LANDS.map((l) => blob(rng, l)), lands = shapes.map((f) => f());
  const grid = [...Array.from({ length: 19 }, (_, i) => `<line x1="${i * 55 + 5}" y1="0" x2="${i * 55 + 5}" y2="${H}"/>`), ...Array.from({ length: 9 }, (_, i) => `<line x1="0" y1="${i * 55 + 30}" x2="${W}" y2="${i * 55 + 30}"/>`)].join('');
  const pins = CAMPAIGNS.flatMap(pinsOf);
  const marks = pins.map((p) => {
    const st = statusOf(p, done), [x, y] = p.at, name = p.m ? p.m.name.toUpperCase() : 'IN PLANNING', lw = 46 + name.length * 7.2;
    return `<g class="wm-mk ${st}" data-c="${p.c}" data-i="${p.i}" transform="translate(${x},${y})" style="--c:${FC[p.c]}">
      <circle class="wm-pulse" r="13"/><circle class="wm-ring" r="9"/><rect class="wm-core" x="-4.5" y="-4.5" width="9" height="9" transform="rotate(45)"/>
      ${st === 'done' ? '<path class="wm-chk" d="M-4 0l3 3 5-6"/>' : st !== 'open' ? '<path class="wm-lock" d="M-3-1v-2a3 3 0 0 1 6 0v2M-4-1h8v6h-8z"/>' : ''}
      <g class="wm-lbl"><rect x="${x + lw > W - 20 ? -13 - lw : 13}" y="-9" width="${lw}" height="18" rx="1"/><text x="${x + lw > W - 20 ? -19 : 19}" y="4"${x + lw > W - 20 ? ' text-anchor="end"' : ''}><tspan class="n">${p.i + 1}</tspan> ${name}</text></g></g>`;
  }).join('');
  const route = CAMPAIGNS.flatMap((c) => pinsOf(c).slice(1).map((p, k) => { const a = PINS[c][k], b = p.at, mx = (a[0] + b[0]) / 2 - (b[1] - a[1]) * 0.18, my = (a[1] + b[1]) / 2 + (b[0] - a[0]) * 0.18, prev = pinsOf(c)[k]; return `<path data-c="${c}" class="${prev.m && done.includes(prev.m.id) ? 'on' : ''}" style="--c:${FC[c]}" d="M${a[0]},${a[1]}Q${mx.toFixed(1)},${my.toFixed(1)} ${b[0]},${b[1]}"/>`; })).join('');
  return `<svg class="wm-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">
    <defs><radialGradient id="wm-sea" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#14303d"/><stop offset="0.6" stop-color="#0a1820"/><stop offset="1" stop-color="#04090d"/></radialGradient>
      <pattern id="wm-hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="4" height="4" fill="#3a3a2a"/><line x1="0" y1="0" x2="0" y2="4" stroke="#2c2c20" stroke-width="1.4"/></pattern>
      <filter id="wm-blur"><feGaussianBlur stdDeviation="26"/></filter></defs>
    <rect width="${W}" height="${H}" fill="url(#wm-sea)"/><g class="wm-grid">${grid}</g>
    <g class="wm-shadow">${lands.map((d) => `<path d="${d}" transform="translate(5,7)"/>`).join('')}</g>
    <g class="wm-ink">${lands.map((d) => `<path d="${d}"/>`).join('')}</g><g class="wm-land">${lands.map((d) => `<path d="${d}"/>`).join('')}</g>
    <g class="wm-contour">${shapes.flatMap((f) => [0.82, 0.62, 0.4].map((k) => `<path d="${f(k)}"/>`)).join('')}</g>
    <path class="wm-river" d="M150,250 Q230,220 290,232 T400,190"/>
    <g class="wm-glow" filter="url(#wm-blur)">${CAMPAIGNS.map((c) => `<circle data-c="${c}" cx="${PINS[c][0][0]}" cy="${PINS[c][0][1]}" r="90" fill="${FC[c]}"/>`).join('')}</g>
    <g class="wm-region">${REGIONS.map(([x, y, t]) => `<text x="${x}" y="${y}">${t}</text>`).join('')}</g>
    <g class="wm-route">${route}</g><g class="wm-marks">${marks}</g></svg>`;
}

function briefHtml(m: MissionDef, i: number) {
  const f = getFaction(m.me.faction), camp = loadProgress().flags, notes = m.notes?.(camp) ?? [];
  return `<div class="wm-cap">Operation ${i + 1} · ${m.date} · ${m.place}</div>
    <div class="wm-head"><h2>${m.name}</h2></div>
    <div class="wm-sub">${f.name} · ${getMap(m.map).name} · ${m.daynight === 'night' ? 'night operation' : 'daylight'}</div>
    <div class="wm-radio">${portrait(FC[m.campaign])}<div class="wm-txt">${m.brief.map((l) => `<p>${l}</p>`).join('')}</div></div>
    ${notes.length ? `<h3>Carried over</h3><ul class="wm-notes">${notes.map((n) => `<li>${n}</li>`).join('')}</ul>` : ''}
    <h3>Objectives</h3><ul class="wm-goals">${m.goals.map((g) => `<li class="${g.bonus ? 'bonus' : ''}"><em>${g.bonus ? 'Bonus' : 'Primary'}</em><span>${g.hidden ? '<i>Classified</i>' : g.text}</span></li>`).join('')}</ul>
    <div class="wm-go"><button class="cta" data-a="go"><span>START OPERATION</span></button><button class="ghost" data-a="close">BACK</button></div>`;
}

export function missionLobby(id: string): LobbyResult {
  const m = MISSIONS.find((x) => x.id === id)!;
  return { map: m.map, seats: [{ slot: 0, kind: 'human', team: 0, faction: m.me.faction, sub: m.me.sub }], quality: storedQuality() ?? 'high', speed: gameSettings().speed, daynight: m.daynight, money: m.money, mission: id };
}

export function showCampaign(): Promise<LobbyResult | null> {
  const el = document.getElementById('screen')!, done = loadProgress().done;
  let tab: string = MISSIONS.find((m) => !done.includes(m.id) && unlocked(m))?.campaign ?? 'aegis';
  el.style.display = 'flex';
  el.innerHTML = `<div class="wmap">${svg(done)}<div class="wm-scan"></div>
    <div class="wm-top"><h1>CAMPAIGN</h1><div class="wm-tabs">${CAMPAIGNS.map((c) => `<button data-tab="${c}" style="--c:${FC[c]}"><i></i>${getFaction(c).name}<small>${MISSIONS.filter((m) => m.campaign === c && done.includes(m.id)).length}/${OPS}</small></button>`).join('')}</div></div>
    <div class="wm-hint">Select an operation</div><button class="ghost wm-back" data-a="back">Back</button><aside class="wm-panel"></aside></div>`;
  const root = el.querySelector('.wmap') as HTMLElement, panel = el.querySelector('.wm-panel') as HTMLElement, hint = el.querySelector('.wm-hint') as HTMLElement;
  const show = () => {
    root.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    root.querySelectorAll<SVGElement>('[data-c]').forEach((g) => g.classList.toggle('other', g.dataset.c !== tab));
    hint.textContent = MISSIONS.some((m) => m.campaign === tab) ? 'Select an operation' : `${getFaction(tab).name} operations are in planning`;
  };
  show();
  return new Promise((res) => {
    const finish = (r: LobbyResult | null) => { removeEventListener('keydown', key, true); res(r); };
    const close = () => { root.classList.remove('focus'); panel.classList.remove('on'); root.querySelectorAll('.wm-mk.sel').forEach((g) => g.classList.remove('sel')); };
    const key = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; e.stopPropagation(); if (panel.classList.contains('on')) close(); else finish(null); };
    addEventListener('keydown', key, true);
    root.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab!; close(); show(); }));
    (root.querySelector('[data-a="back"]') as HTMLElement).onclick = () => finish(null);
    root.querySelectorAll<SVGGElement>('.wm-mk').forEach((g) => (g.onclick = () => {
      if (!g.classList.contains('open') && !g.classList.contains('done')) return;
      const p = pinsOf(g.dataset.c!)[+g.dataset.i!]; if (!p.m) return;
      root.querySelectorAll('.wm-mk.sel').forEach((x) => x.classList.remove('sel')); g.classList.add('sel'); root.classList.add('focus');
      panel.innerHTML = briefHtml(p.m, p.i); panel.classList.add('on');
      (panel.querySelector('[data-a="go"]') as HTMLElement).onclick = () => finish(missionLobby(p.m!.id));
      (panel.querySelector('[data-a="close"]') as HTMLElement).onclick = close;
    }));
  });
}
