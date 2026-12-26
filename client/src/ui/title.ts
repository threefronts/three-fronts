import type { Quality } from '../render/stage';
import { cselect, slider } from './select';
import { fullscreenButton, saveQuality, storedQuality, toggleFullscreen } from './settings';
import { openSlots } from './saves';
import { bindPanel } from './bindPanel';
import { gfxPanel } from './gfx';
import { manualHtml } from './keys';
import { careerHtml } from './career';
import { musicVolume, setMusicVolume } from '../render/music';
import { updatesPanel, VERSION } from './updates';

export function showTitle(): Promise<'play' | 'campaign'> {
  const el = document.getElementById('screen')!;
  el.style.display = 'flex';
  el.innerHTML = `<div class="title">
    <header class="tbar">
      <div class="tstat"><i class="tpulse"></i><span>LIVE FEED</span></div>
      <div class="tmeta"><button class="tfs" type="button"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 5V1h4M11 1h4v4M15 11v4h-4M5 15H1v-4"/></svg><span></span></button>${VERSION}</div>
    </header>
    <div class="tmain">
      <div class="trail">
        <h1>THREE FRONTS</h1>
        <p class="tag2">Build · Flank · Dominate</p>
        <div class="tcta">
          <button class="cta" data-a="campaign"><span><strong>Campaign</strong><small>Story operations</small></span><kbd>1</kbd></button>
          <button class="cta alt" data-a="play"><span><strong>Skirmish</strong><small>Custom battles vs AI</small></span><kbd>2</kbd></button>
        </div>
        <nav class="tsec">
          <button class="ghost" data-a="load"><span>Load game</span><small>Saved operations</small></button>
          <button class="ghost" data-a="career"><span>Career</span><small>Medals &amp; record</small></button>
          <button class="ghost" data-a="controls"><span>Field manual</span><small>Hotkeys &amp; orders</small></button>
          <button class="ghost" data-a="settings"><span>Settings</span><small>Audio, graphics &amp; updates</small></button>
          <button class="ghost" data-a="credits"><span>Credits</span><small>Music, sound &amp; art</small></button>
        </nav>
      </div>
      <aside class="tpanel" hidden></aside>
    </div>
    <footer class="tfoot">
      <span><kbd>1</kbd> Campaign &nbsp; <kbd>2</kbd> Skirmish &nbsp; <kbd>ESC</kbd> Close Panel</span>
    </footer>
  </div>`;
  const fs = el.querySelector<HTMLElement>('.tfs')!, drawFs = () => (fs.lastElementChild!.textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen');
  fs.onclick = toggleFullscreen; document.addEventListener('fullscreenchange', drawFs); drawFs();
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
      if (a === 'controls') { show(panel.dataset.v === 'controls' ? null : 'Field Manual', `<div class="keys">${manualHtml()}</div>`, 'controls'); return; }
      if (a === 'credits') {
        if (panel.dataset.v === 'credits') { show(null); return; }
        void fetch(import.meta.env.BASE_URL + 'CREDITS.md').then((r) => r.text()).then((md) => show('Credits', `<div class="credits">${creditsHtml(md)}</div>`, 'credits'));
        return;
      }
      if (panel.dataset.v === 'settings') { show(null); return; }
      show('Command Settings', '<div class="opts"><div><label>Sound volume</label><div id="tv"></div></div><div><label>Music</label><div id="tm"></div></div><div><label>Graphics</label><div id="tq"></div></div></div>', 'settings');
      const body = panel.querySelector('.tpb')!;
      body.querySelector('#tv')!.replaceChildren(slider(+(localStorage.getItem('bf.vol') ?? 0.7), (v) => localStorage.setItem('bf.vol', String(v))));
      body.querySelector('#tm')!.replaceChildren(slider(musicVolume(), setMusicVolume));
      const tq = body.querySelector('#tq')!, drawQ = () => tq.replaceChildren(cselect((['low', 'medium', 'high', 'ultra'] as Quality[]).map((v) => ({ v, l: v[0].toUpperCase() + v.slice(1) })), storedQuality() ?? 'high', (v) => { saveQuality(v as Quality); drawQ(); }));
      drawQ(); body.querySelector('.opts')!.append(fullscreenButton()); body.append(gfxPanel(() => {}), bindPanel(), updatesPanel());
    }));
  });
}

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const link = (t: string) => esc(t).replace(/https?:\/\/[^\s)|]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
function creditsHtml(md: string) {
  return md.split(/\n\s*\n/).map((b) => {
    const h = b.match(/^(#+)\s+(.*)/); if (h) return h[1].length > 1 ? `<h5>${esc(h[2])}</h5>` : '';
    if (!b.startsWith('|')) return `<p>${link(b)}</p>`;
    const rows = b.split('\n').filter((l) => !/^\|[-| ]+\|$/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => link(c.trim())));
    return `<table>${rows.map((r, i) => `<tr>${r.map((c) => (i ? `<td>${c}</td>` : `<th>${c}</th>`)).join('')}</tr>`).join('')}</table>`;
  }).join('');
}
