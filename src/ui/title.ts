import { FACTIONS } from '../sim/factions';
import type { Quality } from '../render/stage';
import { cselect } from './select';
import { saveQuality, storedQuality } from './settings';
import { openSlots } from './saves';
import { gfxPanel } from './gfx';
import { keysHtml } from './ctx';
import { careerHtml } from './career';


export function showTitle(): Promise<'play' | 'campaign'> {
  const el = document.getElementById('screen')!;
  el.style.display = 'flex';
  el.innerHTML = `<div class="title">
    <div class="tmain"><h1>RED CELL</h1><p class="tag2">Slow-burn tactical warfare · three nations · one resource</p>
      <div class="tfac">${FACTIONS.map((f) => `<span class="fc fc-${f.id}"><b>${f.short}</b>${f.name}</span>`).join('')}</div>
      <nav><button class="cta" data-a="campaign"><span>CAMPAIGN</span></button><button class="cta" data-a="play"><span>SKIRMISH</span></button><button class="ghost" data-a="load">LOAD GAME</button><button class="ghost" data-a="career">CAREER</button><button class="ghost" data-a="controls">FIELD MANUAL</button><button class="ghost" data-a="settings">SETTINGS</button></nav>
      <div class="tpanel" hidden></div></div>
    <div class="tver">v0.4 · procedural graphic-novel warfare</div></div>`;
  const panel = el.querySelector('.tpanel') as HTMLElement;
  const show = (html: string | null) => { panel.hidden = !html; if (html) panel.innerHTML = html; };
  const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !panel.hidden && !document.getElementById('slots')) { show(null); panel.dataset.v = ''; } };
  addEventListener('keydown', esc);
  return new Promise((res) => {
    el.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => (b.onclick = () => {
      const a = b.dataset.a;
      if (a === 'play' || a === 'campaign') { removeEventListener('keydown', esc); res(a); return; }
      if (a === 'load') { openSlots('load'); return; }
      if (a === 'career') { show(panel.dataset.v === 'k' ? null : careerHtml()); panel.dataset.v = panel.hidden ? '' : 'k'; return; }
      if (a === 'controls') { show(panel.dataset.v === 'c' ? null : `<div class="keys">${keysHtml()}</div>`); panel.dataset.v = panel.hidden ? '' : 'c'; return; }
      if (panel.dataset.v === 's') { show(null); panel.dataset.v = ''; return; }
      show('<div class="opts"><div><label>Sound volume</label><div id="tv"></div></div><div><label>Graphics</label><div id="tq"></div></div></div>'); panel.dataset.v = 's';
      const tv = panel.querySelector('#tv')!, draw = () => tv.replaceChildren(cselect([['0', 'Off'], ['0.35', 'Low'], ['0.7', 'Medium'], ['1', 'High']].map(([v, l]) => ({ v, l })), localStorage.getItem('bf.vol') ?? '0.7', (v) => { localStorage.setItem('bf.vol', v); draw(); }));
      draw();
      const tq = panel.querySelector('#tq')!, drawQ = () => tq.replaceChildren(cselect((['low', 'medium', 'high', 'ultra'] as Quality[]).map((v) => ({ v, l: v[0].toUpperCase() + v.slice(1) })), storedQuality() ?? 'high', (v) => { saveQuality(v as Quality); drawQ(); }));
      drawQ(); panel.append(gfxPanel(() => {}));
    }));
  });
}
