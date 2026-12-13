import { getFaction } from '../../sim/factions';
import { pickOf } from '../../campaign/fromDesign';
import { campCtx, setPick } from '../../campaign/progress';

const FACTIONS = ['aegis', 'dominion', 'militia'];
export function pickFaction(id: string): Promise<string | null> {
  const cur = pickOf(campCtx(id)), el = document.createElement('div');
  el.id = 'mend';
  el.innerHTML = `<div class="card end"><small class="lk">Choose your flag</small><h1>WHO LANDS FIRST?</h1><p>The other two armies fight beside you as allies.</p>
    ${FACTIONS.map((f) => `<button class="${f === cur ? 'cta' : 'ghost'}" data-f="${f}">${getFaction(f).name.toUpperCase()}</button>`).join('')}<button class="ghost" data-f="">BACK</button></div>`;
  document.body.append(el);
  return new Promise((res) => {
    const done = (f: string | null) => { removeEventListener('keydown', key, true); el.remove(); res(f); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } };
    addEventListener('keydown', key, true);
    el.querySelectorAll<HTMLElement>('[data-f]').forEach((b) => (b.onclick = () => { const f = b.dataset.f || null; if (f) setPick(f); done(f); }));
  });
}
