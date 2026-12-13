import type { Quality } from '../render/stage';
import { cselect } from './select';
import { saveQuality, storedQuality } from './settings';
import { openSlots } from './saves';
import { gfxPanel } from './gfx';
import { keysHtml } from './keys';
import { careerHtml } from './career';

export function showTitle(): Promise<'play' | 'campaign'> {
  const el = document.getElementById('screen')!;
  el.style.display = 'flex';
  el.innerHTML = `<div class="title">
    <header class="tbar">
      <div class="tstat"><i class="tpulse"></i><span>THEATER COMMAND // LIVE SATELLITE FEED</span></div>
      <div class="tmeta">RED CELL · TACTICAL COMMAND SUITE · v0.4</div>
    </header>
    <div class="tmain">
      <div class="trail">
        <div class="tkick">GLOBAL COMMAND INTERFACE</div>
        <h1>RED CELL</h1>
        <p class="tag2">Combined-arms tactical warfare · build · flank · dominate</p>
        <div class="tcta">
          <button class="cta" data-a="campaign"><span><strong>CAMPAIGN</strong><small>Story operations &amp; theater briefings</small></span><kbd>1</kbd></button>
          <button class="cta alt" data-a="play"><span><strong>SKIRMISH</strong><small>Custom battlefield &amp; AI commanders</small></span><kbd>2</kbd></button>
        </div>
        <nav class="tsec">
          <button class="ghost" data-a="load"><span>LOAD GAME</span><small>Saved operations</small></button>
          <button class="ghost" data-a="career"><span>CAREER</span><small>Medals &amp; record</small></button>
          <button class="ghost" data-a="controls"><span>FIELD MANUAL</span><small>Hotkeys &amp; orders</small></button>
          <button class="ghost" data-a="settings"><span>SETTINGS</span><small>Audio &amp; graphics</small></button>
        </nav>
      </div>
      <aside class="tpanel" hidden></aside>
    </div>
    <footer class="tfoot">
      <span>LIVE THEATER SIMULATION · SELECT CAMPAIGN OR SKIRMISH TO DEPLOY</span>
      <span><kbd>1</kbd> Campaign &nbsp; <kbd>2</kbd> Skirmish &nbsp; <kbd>ESC</kbd> Close Panel</span>
    </footer>
  </div>`;
  const panel = el.querySelector('.tpanel') as HTMLElement;
  const setActive = (key: string) => el.querySelectorAll<HTMLElement>('.tsec [data-a]').forEach((b) => b.classList.toggle('on', b.dataset.a === key));
  const show = (title: string | null, html?: string, key = '') => {
    panel.hidden = !title;
    panel.dataset.v = title ? key : '';
    setActive(panel.dataset.v);
    if (!title) return;
    panel.innerHTML = `<div class="tph"><h4>${title}</h4><button class="tx" title="Close (Esc)">✕</button></div><div class="tpb">${html ?? ''}</div>`;
    panel.querySelector<HTMLElement>('.tx')!.onclick = () => show(null);
  };
  return new Promise((res) => {
    const finish = (choice: 'play' | 'campaign') => { removeEventListener('keydown', onKey); res(choice); };
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || document.getElementById('slots')) return;
      if (e.key === 'Escape' && !panel.hidden) { show(null); return; }
      if (e.key === '1') { finish('campaign'); return; }
      if (e.key === '2') { finish('play'); return; }
    };
    addEventListener('keydown', onKey);
    el.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => (b.onclick = () => {
      const a = b.dataset.a;
      if (a === 'play' || a === 'campaign') { finish(a); return; }
      if (a === 'load') { openSlots('load'); return; }
      if (a === 'career') { show(panel.dataset.v === 'career' ? null : 'Service Record', careerHtml(), 'career'); return; }
      if (a === 'controls') { show(panel.dataset.v === 'controls' ? null : 'Field Manual', `<div class="keys">${keysHtml()}</div>`, 'controls'); return; }
      if (panel.dataset.v === 'settings') { show(null); return; }
      show('Command Settings', '<div class="opts"><div><label>Sound volume</label><div id="tv"></div></div><div><label>Graphics</label><div id="tq"></div></div></div>', 'settings');
      const body = panel.querySelector('.tpb')!;
      const tv = body.querySelector('#tv')!, draw = () => tv.replaceChildren(cselect([['0', 'Off'], ['0.35', 'Low'], ['0.7', 'Medium'], ['1', 'High']].map(([v, l]) => ({ v, l })), localStorage.getItem('bf.vol') ?? '0.7', (v) => { localStorage.setItem('bf.vol', v); draw(); }));
      draw();
      const tq = body.querySelector('#tq')!, drawQ = () => tq.replaceChildren(cselect((['low', 'medium', 'high', 'ultra'] as Quality[]).map((v) => ({ v, l: v[0].toUpperCase() + v.slice(1) })), storedQuality() ?? 'high', (v) => { saveQuality(v as Quality); drawQ(); }));
      drawQ(); body.append(gfxPanel(() => {}));
    }));
  });
}
