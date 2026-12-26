import { UNIT_FACTION, type UnitKind } from '../sim/config';
import { FACTIONS } from '../sim/factions';
import { BUILD_NAMES, UNIT_NAMES } from '../sim/names';
import { BIND_GROUPS, actionLabel, allowed, bound, comboOf, customised, rebind, resetKeys, spelled, type BindId } from './bindings';

const fits = (id: BindId, fac?: string) => {
  const [g, k] = id.split(':'), f = FACTIONS.find((x) => x.id === fac); if (!f) return true;
  return g === 'train' ? (UNIT_FACTION[k as UnitKind] ?? f.id) === f.id && !(k in (f.swap ?? {})) : g === 'build' ? k === 'turret' || f.palette.includes(k as 'hq') : true;
};
const label = (id: BindId, fac?: string) => {
  const k = id.split(':')[1], names = FACTIONS.find((x) => x.id === fac)?.names as Record<string, string> | undefined;
  return actionLabel(id) ?? (id === 'build:turret' ? 'Base defense' : names?.[k] ?? (UNIT_NAMES as Record<string, string>)[k] ?? BUILD_NAMES[k] ?? k);
};

let stop: (() => void) | null = null;

export function bindPanel(fac?: string): HTMLElement {
  const d = document.createElement('details'); d.className = 'adv';
  d.innerHTML = '<summary>KEY BINDINGS</summary><p class="bindn" role="status"></p><div class="bindl"></div>';
  const list = d.querySelector<HTMLElement>('.bindl')!, say = (t: string) => (d.querySelector('.bindn')!.textContent = t);
  const intro = 'Click a key, then press the new one. Esc cancels.';
  const listen = (id: BindId, b: HTMLButtonElement) => {
    stop?.(); b.textContent = 'Press a key'; b.classList.add('on'); say(intro);
    const onKey = (e: KeyboardEvent) => {
      if (!b.isConnected) { stop?.(); return; }
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.key === 'Shift') return;
      if (e.key === 'Escape') { stop?.(); return; }
      const key = comboOf(e);
      if (!key || !allowed(id, key)) { say(key ? 'Shift combinations only work for orders.' : 'That key is reserved. Use a letter or punctuation key.'); return; }
      const moved = rebind(id, key); stop?.(); draw();
      say(moved.length ? `Also changed: ${moved.map((m) => `${label(m, fac)} is now ${bound(m) ? spelled(bound(m)) : 'unbound'}`).join(', ')}.` : intro);
      list.querySelector<HTMLElement>(`[data-id="${id}"]`)?.focus();
    };
    const away = (e: Event) => { if (e.target !== b) stop?.(); };
    stop = () => { stop = null; removeEventListener('keydown', onKey, true); removeEventListener('pointerdown', away, true); b.classList.remove('on'); b.textContent = spelled(bound(id)); };
    addEventListener('keydown', onKey, true); addEventListener('pointerdown', away, true);
  };
  const draw = () => {
    list.replaceChildren();
    for (const [title, ids] of BIND_GROUPS) {
      const h = document.createElement('h5'); h.textContent = title; list.append(h);
      for (const id of ids.filter((x) => fits(x, fac))) {
        const l = document.createElement('span'), b = document.createElement('button');
        l.textContent = label(id, fac); b.type = 'button'; b.className = 'ghost'; b.dataset.id = id; b.textContent = spelled(bound(id)); b.setAttribute('aria-label', `Change key for ${l.textContent}`);
        b.onclick = () => listen(id, b); list.append(l, b);
      }
    }
    const r = document.createElement('button'); r.type = 'button'; r.className = 'ghost bindr'; r.textContent = 'RESET TO DEFAULTS'; r.disabled = !customised();
    r.onclick = () => { resetKeys(); draw(); say(intro); }; list.append(r);
  };
  draw(); say(intro);
  return d;
}
