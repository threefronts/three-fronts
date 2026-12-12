import type { MissionDef } from './mission';
import { MISSIONS } from './missions';
import { setDifficulty, store } from './progress';
import { offeredSides, sideLabelW } from './side';
import { DIFFICULTY } from './story';
import './mapextra.css';

// World-map additions: side-op markers after the main list, and the campaign difficulty picker in the briefing.
export const mapList = (): MissionDef[] => [...MISSIONS, ...offeredSides(store().done)];
export const sideStatus = (m: MissionDef) => (store().sides[m.id] === 'won' ? 'done' : 'open');
export const sideMarks = () => mapList().slice(MISSIONS.length).map((m, k) => {
  const i = MISSIONS.length + k, lw = sideLabelW(m.name), { x, y } = m.location;
  return `<g class="wm-mk side ${sideStatus(m)}" data-i="${i}" transform="translate(${x},${y})" style="--c:#cfd6dc">
    <circle class="wm-pulse" r="10"/><circle class="wm-ring" r="6.5"/><path class="wm-core" d="M0-3.2L3.2 0 0 3.2-3.2 0z"/>
    <g class="wm-lbl"><rect x="11" y="-8" width="${lw}" height="16" rx="1"/><text x="17" y="3.5"><tspan class="n">SIDE</tspan> ${m.name.toUpperCase()}</text></g></g>`;
}).join('');
export const diffHtml = () => `<h3>Difficulty</h3><div class="wm-diff">${DIFFICULTY.map((d) => `<button class="ghost${store().difficulty === d.id ? ' on' : ''}" data-d="${d.id}" title="${d.desc}">${d.name}</button>`).join('')}</div>`;
export const wireDiff = (panel: HTMLElement) => panel.querySelectorAll<HTMLElement>('[data-d]').forEach((b) => (b.onclick = () => {
  setDifficulty(b.dataset.d as 'easy'); panel.querySelectorAll('[data-d]').forEach((x) => x.classList.toggle('on', x === b));
}));
