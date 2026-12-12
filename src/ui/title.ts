import { FACTIONS } from '../sim/factions';
import type { Quality } from '../render/stage';
import { cselect } from './select';
import { saveQuality, storedQuality } from './settings';

const KEYS = [
  ['LMB', 'select · drag to box-select'], ['RMB', 'move · attack · garrison · capture'], ['A', 'attack-move'], ['S', 'stop'], ['H / Space', 'jump to HQ'],
  ['I', 'next idle builder'], ['Q / E', 'rotate camera'], ['1-4 · G', 'train units'], ['5-0 · N', 'construct'], ['RMB on map', 'rally point (building selected)'],
  ['R · T', 'barrage · carpet bomb'], ['Z / X', 'ping allies'], ['U', 'unload tunnels'], ['Esc', 'pause menu'],
];

export function showTitle(): Promise<void> {
  const el = document.getElementById('screen')!;
  el.style.display = 'flex';
  el.innerHTML = `<div class="title">
    <div class="tmain"><h1>BATTLEFIELD</h1><p class="tag2">Slow-burn tactical warfare · three nations · one resource</p>
      <div class="tfac">${FACTIONS.map((f) => `<span class="fc fc-${f.id}"><b>${f.short}</b>${f.name}</span>`).join('')}</div>
      <nav><button class="cta" data-a="play"><span>SKIRMISH</span></button><button class="ghost" data-a="controls">FIELD MANUAL</button><button class="ghost" data-a="settings">SETTINGS</button></nav>
      <div class="tpanel" hidden></div></div>
    <div class="tver">v0.4 · procedural graphic-novel warfare</div></div>`;
  const panel = el.querySelector('.tpanel') as HTMLElement;
  const show = (html: string | null) => { panel.hidden = !html; if (html) panel.innerHTML = html; };
  return new Promise((res) => {
    el.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => (b.onclick = () => {
      const a = b.dataset.a;
      if (a === 'play') { res(); return; }
      if (a === 'controls') { show(panel.dataset.v === 'c' ? null : `<div class="keys">${KEYS.map(([k, t]) => `<div><kbd>${k}</kbd> ${t}</div>`).join('')}</div>`); panel.dataset.v = panel.hidden ? '' : 'c'; return; }
      if (panel.dataset.v === 's') { show(null); panel.dataset.v = ''; return; }
      show('<div class="opts"><div><label>Sound volume</label><div id="tv"></div></div><div><label>Graphics</label><div id="tq"></div></div></div>'); panel.dataset.v = 's';
      const tv = panel.querySelector('#tv')!, draw = () => tv.replaceChildren(cselect([['0', 'Off'], ['0.35', 'Low'], ['0.7', 'Medium'], ['1', 'High']].map(([v, l]) => ({ v, l })), localStorage.getItem('bf.vol') ?? '0.7', (v) => { localStorage.setItem('bf.vol', v); draw(); }));
      draw();
      const tq = panel.querySelector('#tq')!, drawQ = () => tq.replaceChildren(cselect((['low', 'medium', 'high', 'ultra'] as Quality[]).map((v) => ({ v, l: v[0].toUpperCase() + v.slice(1) })), storedQuality() ?? 'high', (v) => { saveQuality(v as Quality); drawQ(); }));
      drawQ();
    }));
  });
}
