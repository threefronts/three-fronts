import { getFaction } from '../../sim/factions';
import { getMap } from '../../sim/maps';
import { Rng } from '../../sim/rng';
import { MISSIONS } from '../../campaign/missions';
import { loadProgress, unlocked } from '../../campaign/progress';
import type { MissionDef } from '../../campaign/run';
import type { LobbyResult } from '../lobby';
import { renderPreview } from '../preview';
import { gameSettings, storedQuality } from '../settings';
import { portrait } from './portrait';
import './campaign.css';

const OPS = 5, THUMB = 76, RECON = 200, NARROW = '(max-width: 900px)', ZOOM_MIN = 0.45, ZOOM_MAX = 2.6, FRAME_PAD = 90;
export const FC: Record<string, string> = { aegis: '#3b82f6', dominion: '#d6372a', militia: '#c99a2e' };
const CAMPAIGNS = ['aegis', 'dominion', 'militia'] as const;
type Faction = (typeof CAMPAIGNS)[number];
const HOME: Record<Faction, [number, number]> = { aegis: [176, 262], dominion: [842, 168], militia: [610, 392] };
const LANDS: { owner?: Faction; shape: number[] }[] = [{ owner: 'aegis', shape: [250, 230, 190, 120] }, { owner: 'militia', shape: [600, 380, 120, 80] }, { owner: 'dominion', shape: [790, 200, 150, 110] }, { shape: [470, 150, 70, 40] }, { shape: [120, 110, 40, 30] }, { shape: [930, 400, 40, 30] }];
const LABELS: [number, number, string][] = [[250, 150, 'United States'], [600, 440, 'Middle East'], [790, 118, 'China'], [470, 290, 'Grey sea']];

function blob(rng: Rng, [cx, cy, rx, ry]: number[]) {
  const ph = Array.from({ length: 5 }, () => rng.range(0, 6.3)), n = 140;
  return (s = 1) => `M${Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, k = 1 + 0.15 * Math.sin(a * 3 + ph[0]) + 0.09 * Math.sin(a * 5 + ph[1]) + 0.05 * Math.sin(a * 9 + ph[2]) + 0.035 * Math.sin(a * 17 + ph[3]) + 0.02 * Math.sin(a * 31 + ph[4]);
    return `${(cx + Math.cos(a) * rx * k * s).toFixed(1)},${(cy + Math.sin(a) * ry * k * s).toFixed(1)}`;
  }).join('L')}Z`;
}

const opsOf = (c: Faction) => MISSIONS.filter((m) => m.campaign === c);
const statusOf = (m: MissionDef, done: string[]) => (done.includes(m.id) ? 'done' : unlocked(m) ? 'open' : 'locked');
const STATUS = { done: 'Completed', open: 'Available', locked: 'Locked' };

function svg() {
  const rng = new Rng(4242), lands = LANDS.map((l) => ({ ...l, f: blob(rng, l.shape) }));
  const grid = [...Array.from({ length: 37 }, (_, i) => `<line x1="${i * 55 - 500}" y1="-400" x2="${i * 55 - 500}" y2="900"/>`), ...Array.from({ length: 25 }, (_, i) => `<line x1="-500" y1="${i * 55 - 410}" x2="1500" y2="${i * 55 - 410}"/>`)].join('');
  return `<svg class="wm-svg"><g class="wm-world">
    <g class="wm-grid">${grid}</g>
    <g class="wm-shadow">${lands.map((l) => `<path d="${l.f()}" transform="translate(5,7)"/>`).join('')}</g>
    <g class="wm-land">${lands.map((l) => `<path d="${l.f()}" style="--c:${l.owner ? FC[l.owner] : '#8a8a6a'}"/>`).join('')}</g>
    <g class="wm-contour">${lands.flatMap((l) => [0.82, 0.62, 0.4].map((k) => `<path d="${l.f(k)}"/>`)).join('')}</g>
    <path class="wm-river" d="M150,250 Q230,220 290,232 T400,190"/>
    <g class="wm-region">${LABELS.map(([x, y, t]) => `<text x="${x}" y="${y}">${t}</text>`).join('')}</g>
    <path class="wm-route"/><g class="wm-marks"></g></g></svg>`;
}

const marker = (m: MissionDef, i: number, st: string) => `<g transform="translate(${m.pin[0]},${m.pin[1]})"><g class="wm-mk ${st}" data-id="${m.id}" style="--c:${FC[m.campaign]}">
  <circle class="wm-pulse" r="13"/><circle class="wm-ring" r="11"/><text y="4">${i + 1}</text></g></g>`;
const homeMark = (c: Faction) => `<g transform="translate(${HOME[c][0]},${HOME[c][1]})"><g class="wm-mk home" style="--c:${FC[c]}"><rect x="-7" y="-7" width="14" height="14" transform="rotate(45)"/><text y="24">Home base</text></g></g>`;

function card(m: MissionDef, i: number, done: string[]) {
  const st = statusOf(m, done);
  return `<button class="wm-op ${st}" data-id="${m.id}"><span class="wm-thumb" data-map="${m.map}"></span><span class="wm-opt"><small>Op ${i + 1} · ${STATUS[st]}</small><b>${m.name}</b><em>${m.place}</em></span></button>`;
}
const planned = (i: number) => `<div class="wm-op plan"><span class="wm-thumb"></span><span class="wm-opt"><small>Op ${i + 1}</small><b>In planning</b></span></div>`;

function briefHtml(m: MissionDef, i: number) {
  const camp = loadProgress().flags, notes = m.notes?.(camp) ?? [], abroad = m.theatre !== m.campaign;
  return `<div class="wm-recon"><span>Sat recon · ${getMap(m.map).name}</span></div>
    <div class="wm-cap">Operation ${i + 1} · ${m.date} · ${m.place}</div>
    <div class="wm-head"><h2>${m.name}</h2></div>
    <div class="wm-sub"><span class="wm-theatre" style="--c:${FC[m.theatre]}">${abroad ? `Deployed · ${getFaction(m.theatre).name} territory` : 'Home soil'}</span>${m.daynight === 'night' ? 'Night operation' : 'Daylight'}</div>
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
  const el = document.getElementById('screen')!, done = loadProgress().done, narrow = matchMedia(NARROW);
  let tab: Faction = MISSIONS.find((m) => !done.includes(m.id) && unlocked(m))?.campaign ?? 'aegis';
  let sel: MissionDef | undefined;
  el.style.display = 'flex';
  el.innerHTML = `<div class="wmap">${svg()}<div class="wm-scan"></div>
    <nav class="wm-ops"><h1>CAMPAIGN</h1><div class="wm-tabs">${CAMPAIGNS.map((c) => `<button data-tab="${c}" style="--c:${FC[c]}">${getFaction(c).short}<small>${opsOf(c).filter((m) => done.includes(m.id)).length}/${OPS}</small></button>`).join('')}</div>
    <div class="wm-list"></div><button class="ghost wm-back" data-a="back">Back</button></nav><aside class="wm-panel"></aside></div>`;
  const $ = <T extends Element = HTMLElement>(q: string) => el.querySelector(q) as T;
  const list = $('.wm-list'), panel = $('.wm-panel'), view = $<SVGSVGElement>('.wm-svg'), world = $<SVGGElement>('.wm-world'), route = $<SVGPathElement>('.wm-route'), marks = $<SVGGElement>('.wm-marks');

  const frame = () => {
    const W = view.clientWidth, H = view.clientHeight - (narrow.matches ? $('.wm-ops').clientHeight : 0), a = HOME[tab], b = sel?.pin ?? a;
    const side = narrow.matches ? [0, 0] : [$('.wm-ops').clientWidth, panel.classList.contains('on') ? panel.offsetWidth : 0], free = W - side[0] - side[1];
    const k = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.min(free / (Math.abs(a[0] - b[0]) + FRAME_PAD * 2), H / (Math.abs(a[1] - b[1]) + FRAME_PAD * 2))));
    world.style.transform = `translate(${side[0] + free / 2 - ((a[0] + b[0]) / 2) * k}px, ${H / 2 - ((a[1] + b[1]) / 2) * k}px) scale(${k})`;
    view.style.setProperty('--k', String(k));
  };
  const select = (m: MissionDef | undefined, explicit = false) => {
    sel = m;
    const i = m ? opsOf(tab).indexOf(m) : -1;
    panel.classList.toggle('on', !!m && (explicit || !narrow.matches));
    if (m) {
      panel.innerHTML = briefHtml(m, i); panel.scrollTop = 0;
      panel.querySelector('.wm-recon')!.prepend(renderPreview(getMap(m.map), RECON));
    }
    el.querySelectorAll('[data-id]').forEach((x) => x.classList.toggle('sel', (x as HTMLElement).dataset.id === m?.id));
    const a = HOME[tab], b = m?.pin;
    route.setAttribute('d', b ? `M${a}Q${(a[0] + b[0]) / 2},${Math.min(a[1], b[1]) - Math.abs(b[0] - a[0]) * 0.25 - 20} ${b}` : '');
    route.style.setProperty('--c', FC[tab]);
    frame();
  };
  const show = () => {
    const ops = opsOf(tab);
    el.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    list.innerHTML = Array.from({ length: OPS }, (_, i) => (ops[i] ? card(ops[i], i, done) : planned(i))).join('');
    list.querySelectorAll<HTMLElement>('[data-map]').forEach((t) => t.append(renderPreview(getMap(t.dataset.map!), THUMB)));
    marks.innerHTML = homeMark(tab) + ops.map((m, i) => marker(m, i, statusOf(m, done))).join('');
    select(ops.find((m) => statusOf(m, done) === 'open') ?? ops.filter((m) => done.includes(m.id)).at(-1));
  };
  show();
  return new Promise((res) => {
    const finish = (r: LobbyResult | null) => { removeEventListener('keydown', key, true); removeEventListener('resize', frame); res(r); };
    const close = () => { panel.classList.remove('on'); frame(); };
    const key = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; e.stopPropagation(); if (narrow.matches && panel.classList.contains('on')) close(); else finish(null); };
    addEventListener('keydown', key, true); addEventListener('resize', frame);
    ($('.wmap') as HTMLElement).onclick = (e) => {
      const t = (e.target as Element).closest<HTMLElement>('[data-tab], [data-id], [data-a]'); if (!t) return;
      const { tab: next, id, a } = t.dataset;
      if (next) { tab = next as Faction; show(); }
      else if (id) { const m = MISSIONS.find((x) => x.id === id)!; if (statusOf(m, done) !== 'locked') select(m, true); }
      else if (a === 'go') finish(missionLobby(sel!.id));
      else if (a === 'close') close();
      else if (a === 'back') finish(null);
    };
  });
}
