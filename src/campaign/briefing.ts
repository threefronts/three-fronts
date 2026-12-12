import { DEFAULT_BALANCE } from '../sim/config';
import { getFaction } from '../sim/factions';
import { getMap } from '../sim/maps';
import { Rng } from '../sim/rng';
import { ICONS } from '../ui/icons';
import type { MissionDef } from './mission';
import { MISSIONS } from './missions';
import { status, unlockList } from './progress';
import { STORY } from './story';
import { labelLeft, labelW } from './side';
import { continueButton } from '../ui/saves';
import { renderPreview } from '../ui/preview';
import { diffHtml, mapList, sideMarks, sideStatus, wireDiff } from './mapextra';
import './briefing.css';

const W = 1000, H = 500, FC: Record<string, string> = { aegis: '#3b82f6', dominion: '#d6372a', militia: '#c99a2e' };
const TIER = { primary: 'Primary', secondary: 'Secondary', bonus: 'Bonus' } as const;
const STAR = '<svg viewBox="0 0 512 512" width="30" height="30" fill="currentColor"><path d="M256 38l64 150 162 14-123 106 37 158-140-84-140 84 37-158L30 202l162-14z"/></svg>';
type VB = [number, number, number, number];

// Landmasses are anchored on the mission clusters so every marker sits on land; the rest is seeded filler.
const LANDS: [number, number, number, number][] = [[250, 190, 150, 105], [330, 262, 60, 46], [150, 318, 48, 40], [592, 244, 92, 82], [520, 132, 84, 38], [776, 176, 128, 96], [848, 300, 58, 44], [690, 378, 46, 26], [388, 420, 62, 24], [86, 108, 34, 26], [946, 84, 26, 32], [460, 330, 20, 14], [905, 420, 34, 20]];
const REGIONS: [number, number, string][] = [[178, 132, 'WESTERN MARCH'], [610, 312, 'DUNE PROVINCES'], [830, 86, 'IRON HIGHLANDS'], [452, 292, 'GREY SEA'], [700, 455, 'SOUTHERN DEEP']];
function blob(rng: Rng, [cx, cy, rx, ry]: number[]) {
  const ph = Array.from({ length: 5 }, () => rng.range(0, 6.3)), n = 140;
  return (s = 1) => `M${Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, k = 1 + 0.15 * Math.sin(a * 3 + ph[0]) + 0.09 * Math.sin(a * 5 + ph[1]) + 0.05 * Math.sin(a * 9 + ph[2]) + 0.035 * Math.sin(a * 17 + ph[3]) + 0.02 * Math.sin(a * 31 + ph[4]);
    return `${(cx + Math.cos(a) * rx * k * s).toFixed(1)},${(cy + Math.sin(a) * ry * k * s).toFixed(1)}`;
  }).join('L')}Z`;
}

function worldSvg() {
  const rng = new Rng(4242), shapes = LANDS.map((l) => blob(rng, l)), lands = shapes.map((f) => f());
  const glow = MISSIONS.map((m) => `<circle cx="${m.location.x}" cy="${m.location.y}" r="70" fill="${FC[m.faction]}"/>`).join('');
  const grid = [...Array.from({ length: 19 }, (_, i) => `<line x1="${i * 55 + 5}" y1="0" x2="${i * 55 + 5}" y2="${H}"/>`), ...Array.from({ length: 9 }, (_, i) => `<line x1="0" y1="${i * 55 + 30}" x2="${W}" y2="${i * 55 + 30}"/>`)].join('');
  const marks = MISSIONS.map((m, i) => {
    const st = status(i), c = FC[m.faction] ?? '#ccc', { x, y } = m.location, lw = labelW(m), left = labelLeft(m);
    return `<g class="wm-mk ${st}" data-i="${i}" transform="translate(${x},${y})" style="--c:${c}">
      <circle class="wm-pulse" r="13"/><circle class="wm-ring" r="9"/><rect class="wm-core" x="-4.5" y="-4.5" width="9" height="9" transform="rotate(45)"/>
      ${st === 'done' ? '<path class="wm-chk" d="M-4 0l3 3 5-6"/>' : st === 'locked' ? '<path class="wm-lock" d="M-3-1v-2a3 3 0 0 1 6 0v2M-4-1h8v6h-8z"/>' : ''}
      <g class="wm-lbl"><rect x="${left ? -13 - lw : 13}" y="-9" width="${lw}" height="18" rx="1"/><text x="${left ? -19 : 19}" y="4"${left ? ' text-anchor="end"' : ''}><tspan class="n">${i + 1}</tspan> ${m.name.toUpperCase()}</text></g></g>`;
  }).join('');
  // One route per faction thread, plus the three finales converging on the joint finale.
  const at = (id: string) => MISSIONS.findIndex((m) => m.id === id);
  const route = STORY.campaigns.flatMap((c) => (c.requires ? c.requires.map((r) => [r, c.missions[0]]) : c.missions.slice(1).map((id, k) => [c.missions[k], id]))).filter(([from, to]) => at(from) >= 0 && at(to) >= 0).map(([from, to]) => {
    const i = at(from), a = MISSIONS[i].location, b = MISSIONS[at(to)].location, mx = (a.x + b.x) / 2 - (b.y - a.y) * 0.18, my = (a.y + b.y) / 2 + (b.x - a.x) * 0.18;
    return `<path class="${status(i) === 'done' ? 'on' : ''}" style="--c:${FC[MISSIONS[i].faction]}" d="M${a.x},${a.y}Q${mx.toFixed(1)},${my.toFixed(1)} ${b.x},${b.y}"/>`;
  }).join('');
  return `<svg class="wm-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">
    <defs>
      <radialGradient id="wm-sea" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#14303d"/><stop offset="0.6" stop-color="#0a1820"/><stop offset="1" stop-color="#04090d"/></radialGradient>
      <pattern id="wm-hatch" class="wm-pat" width="4" height="4" patternUnits="userSpaceOnUse" data-r="35" patternTransform="rotate(35)"><rect width="4" height="4" fill="#3a3a2a"/><line x1="0" y1="0" x2="0" y2="4" stroke="#2c2c20" stroke-width="1.4"/></pattern>
      <pattern id="wm-dots" class="wm-pat" width="6" height="6" patternUnits="userSpaceOnUse" data-r="0"><circle cx="3" cy="3" r="0.9" fill="#1c5468" opacity=".55"/></pattern>
      <filter id="wm-blur"><feGaussianBlur stdDeviation="26"/></filter>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#wm-sea)"/><rect width="${W}" height="${H}" fill="url(#wm-dots)"/>
    <g class="wm-grid">${grid}</g>
    <g class="wm-shadow">${lands.map((d) => `<path d="${d}" transform="translate(5,7)"/>`).join('')}</g>
    <g class="wm-ink">${lands.map((d) => `<path d="${d}"/>`).join('')}</g>
    <g class="wm-land">${lands.map((d) => `<path d="${d}"/>`).join('')}</g>
    <g class="wm-glow" filter="url(#wm-blur)">${glow}</g>
    <g class="wm-contour">${shapes.flatMap((f) => [0.82, 0.62, 0.4].map((k) => `<path d="${f(k)}"/>`)).join('')}</g>
    <g class="wm-region">${REGIONS.map(([x, y, t]) => `<text x="${x}" y="${y}">${t}</text>`).join('')}</g>
    <g class="wm-route">${route}</g>
    <g class="wm-reticle" opacity="0"><line x1="-2000" y1="0" x2="2000" y2="0"/><line x1="0" y1="-2000" x2="0" y2="2000"/><circle r="26"/><circle r="40" class="d"/><text class="wm-rt" x="34" y="-34"></text><text class="wm-rc" x="34" y="-21"></text></g>
    <g class="wm-marks">${marks}${sideMarks()}</g></svg>`;
}

const portrait = (c: string) => `<svg viewBox="0 0 120 120" class="wm-face" style="--c:${c}">
  <rect width="120" height="120" fill="#0b1015"/><g fill="#020304" stroke="var(--c)" stroke-width="2.5">
  <path d="M14 120c2-26 18-36 46-40c28 4 44 14 46 40z"/><path d="M42 74c0 10 8 14 18 14s18-4 18-14v-8H42z"/>
  <ellipse cx="60" cy="52" rx="20" ry="24"/><path d="M34 42c2-16 14-24 26-24s24 8 26 24c-8-3-18-5-26-5s-18 2-26 5z"/><path d="M30 44h60l-8 5H38z"/></g>
  <g class="wm-wave">${Array.from({ length: 9 }, (_, i) => `<rect x="${24 + i * 8}" y="100" width="4" height="12" style="animation-delay:${(i * 0.11).toFixed(2)}s"/>`).join('')}</g></svg>`;

function iconOf(u: { kind: string; id: string }) {
  if (u.kind === 'upgrade') return ICONS[DEFAULT_BALANCE.upgrades[u.id]?.icon] ?? STAR;
  return ICONS[u.id] ?? STAR;
}

function briefHtml(m: MissionDef, i: number) {
  const f = getFaction(m.faction), c = FC[m.faction] ?? '#ccc', goals = m.goals(), news = unlockList(m);
  const stage = (g: { after?: number }) => { let n = 1, k = g.after; while (k !== undefined) { n++; k = goals[k].after; } return n; };
  return `<div class="wm-cap" data-type="${m.next ? 'SIDE OP' : `OPERATION ${i + 1}`} · ${m.date} · ${m.location.label.toUpperCase()}"></div>
    <div class="wm-head"><h2>${m.name}</h2><span class="wm-kind" style="--c:${c}">${m.kind}</span></div>
    <div class="wm-sub">${f.name} · ${getMap(m.map).name} · ${m.daynight === 'cycle' ? 'day/night cycle' : m.daynight === 'night' ? 'night operation' : 'daylight'}</div>
    <div class="wm-radio">${portrait(c)}<div class="wm-txt">${m.brief.map((l) => `<p data-type="${l.replace(/"/g, '&quot;')}"></p>`).join('')}</div></div>
    <h3>Objectives</h3><ul class="wm-goals">${goals.map((g) => `<li class="${g.tier}${g.after !== undefined ? ' later' : ''}"><em>${TIER[g.tier]}</em><span>${g.hidden ? '<i>Classified</i>' : g.text}</span>${g.after !== undefined ? `<small>stage ${stage(g)}</small>` : ''}</li>`).join('')}</ul>
    ${news.length ? `<h3>New for this operation</h3><div class="wm-new">${news.map((u) => `<span title="${u.kind}">${iconOf(u)}<b>${u.name}</b></span>`).join('')}</div>` : ''}
    <h3>Forces</h3><div class="wm-forces"><span class="me" style="--c:${c}"><b>${f.short}</b>You</span>${m.others.map((o) => `<span class="${(o.team ?? 1) === 0 ? 'ally' : 'foe'}" style="--c:${FC[o.faction] ?? '#ccc'}"><b>${getFaction(o.faction).short}</b>${o.name}<small>${(o.team ?? 1) === 0 ? 'ally' : 'enemy'} · ${o.ai ? `AI ${o.ai}` : 'scripted'}</small></span>`).join('')}</div>
    ${diffHtml()}<div class="wm-btns"><button class="ghost" data-a="map">BACK TO MAP</button><button class="cta" data-a="go"><span>START MISSION</span></button></div>`;
}

export function pickMission(): Promise<string | null> {
  const el = document.getElementById('screen')!, timers: number[] = [], LIST = mapList();
  el.style.display = 'flex';
  el.innerHTML = `<div class="wmap"><div class="wm-scan"></div>${worldSvg()}
    <header class="wm-top"><h1>RED CELL <i>·</i> CAMPAIGN</h1><div class="wm-legend">${['aegis', 'dominion', 'militia'].map((id) => `<span style="--c:${FC[id]}"><i></i>${getFaction(id).name}</span>`).join('')}<span class="p">${MISSIONS.filter((_, i) => status(i) === 'done').length}/${MISSIONS.length} complete</span></div></header>
    <div class="wm-hint">Select an operation on the map</div><button class="ghost wm-back" data-a="back">BACK</button>
    <aside class="wm-panel"></aside><div class="wm-intel"></div><div class="wm-tip"></div></div>`;
  const root = el.querySelector('.wmap') as HTMLElement, svg = root.querySelector('svg')!, panel = root.querySelector('.wm-panel') as HTMLElement, tip = root.querySelector('.wm-tip') as HTMLElement, intel = root.querySelector('.wm-intel') as HTMLElement;
  const reticle = svg.querySelector('.wm-reticle') as SVGGElement, pats = [...svg.querySelectorAll<SVGPatternElement>('.wm-pat')], marks = [...svg.querySelectorAll<SVGGElement>('.wm-mk')];
  let vb: VB = [0, 0, W, H], anim = 0, sel = -1;
  const setVB = (v: VB) => {
    vb = v; svg.setAttribute('viewBox', v.map((n) => n.toFixed(2)).join(' '));
    const k = v[2] / W; pats.forEach((p) => p.setAttribute('patternTransform', `rotate(${p.dataset.r}) scale(${k})`)); marks.forEach((g, i) => g.setAttribute('transform', `translate(${LIST[i].location.x},${LIST[i].location.y}) scale(${k})`));
    if (sel >= 0) reticle.setAttribute('transform', `translate(${LIST[sel].location.x},${LIST[sel].location.y}) scale(${k})`);
  };
  const zoomTo = (to: VB, ms = 1200) => new Promise<void>((res) => {
    cancelAnimationFrame(anim); const from = vb, t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / ms), e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      setVB(from.map((a, j) => a + (to[j] - a) * e) as VB); if (p < 1) anim = requestAnimationFrame(step); else res();
    };
    anim = requestAnimationFrame(step);
  });
  // The untyped rest stays in the layout (hidden) so the panel never reflows while typing.
  const put = (n: HTMLElement, c: number) => {
    const s = n.dataset.type!; n.textContent = s.slice(0, c);
    if (c < s.length) { const g = document.createElement('span'); g.className = 'gh'; g.textContent = s.slice(c); n.append(g); }
  };
  const type = (nodes: HTMLElement[]) => {
    let i = 0, c = 0; nodes.forEach((n) => put(n, 0));
    const tick = () => {
      while (i < nodes.length && c >= nodes[i].dataset.type!.length) { i++; c = 0; }
      if (i >= nodes.length) return;
      c += 2; put(nodes[i], c); nodes[i].classList.add('on');
      timers.push(window.setTimeout(tick, 14));
    };
    tick();
    return () => { timers.forEach(clearTimeout); nodes.forEach((n) => { put(n, n.dataset.type!.length); n.classList.add('on'); }); };
  };

  return new Promise((res) => {
    const done = (v: string | null) => { cancelAnimationFrame(anim); timers.forEach(clearTimeout); removeEventListener('keydown', key, true); if (v) el.style.display = 'none'; res(v); };
    const back = async () => {
      timers.forEach(clearTimeout); root.classList.remove('focus'); panel.classList.remove('on'); reticle.setAttribute('opacity', '0');
      marks.forEach((g) => g.classList.remove('sel')); sel = -1; await zoomTo([0, 0, W, H], 900);
    };
    const open = async (i: number) => {
      sel = i; const { x, y } = LIST[i].location, w = 230, h = w / 2;
      marks.forEach((g, j) => g.classList.toggle('sel', j === i)); root.classList.add('focus'); tip.style.display = 'none';
      panel.classList.remove('on'); intel.innerHTML = ''; panel.innerHTML = briefHtml(LIST[i], i); wireDiff(panel); continueButton(panel.querySelector('.wm-btns')!, LIST[i].id);
      await zoomTo([x - w * 0.27, y - h * 0.5, w, h]);
      if (sel !== i) return;
      (reticle.querySelector('.wm-rt') as SVGTextElement).textContent = LIST[i].location.label.toUpperCase();
      (reticle.querySelector('.wm-rc') as SVGTextElement).textContent = `GRID ${String(Math.round(x)).padStart(4, '0')}-${String(Math.round(y)).padStart(4, '0')} · ${LIST[i].date}`;
      reticle.setAttribute('opacity', '1'); panel.classList.add('on');
      const md = getMap(LIST[i].map); intel.innerHTML = `<small>RECON · ${md.name} · ${md.biome}</small>`; intel.prepend(renderPreview(md, LIST[i].seed, 300));
      const skip = type([panel.querySelector('.wm-cap') as HTMLElement, ...panel.querySelectorAll<HTMLElement>('.wm-txt p')]);
      (panel.querySelector('.wm-radio') as HTMLElement).onclick = skip;
      panel.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => (b.onclick = () => (b.dataset.a === 'go' ? done(LIST[i].id) : back())));
    };
    const key = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; e.stopPropagation(); if (sel >= 0) back(); else done(null); };
    addEventListener('keydown', key, true);
    (root.querySelector('.wm-back') as HTMLElement).onclick = () => done(null);
    marks.forEach((g, i) => {
      const st = i < MISSIONS.length ? status(i) : sideStatus(LIST[i]);
      g.onclick = () => { if (st !== 'locked' && sel !== i) open(i); };
      g.onmouseenter = (e) => { if (sel >= 0) return; const m = LIST[i]; tip.innerHTML = st === 'locked' ? `<b>Locked</b>${m.id === 'red1' ? 'Complete all three faction finales' : 'Complete the previous operation'}` : `<b>${m.name}</b>${m.location.label} · ${m.kind}${st === 'done' ? ' · completed' : ''}`; tip.style.display = 'block'; tip.style.left = `${Math.min(e.clientX + 16, innerWidth - tip.offsetWidth - 8)}px`; tip.style.top = `${Math.min(e.clientY + 12, innerHeight - tip.offsetHeight - 8)}px`; };
      g.onmouseleave = () => (tip.style.display = 'none');
    });
    setVB([0, 0, W, H]);
  });
}
