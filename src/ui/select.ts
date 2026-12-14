export interface Opt { v: string; l: string; hint?: string }

let openList: HTMLElement | null = null;
const close = () => { openList?.remove(); openList = null; document.querySelectorAll('.csel.open').forEach((e) => e.classList.remove('open')); };
addEventListener('mousedown', (e) => { const t = e.target as Element; if (openList && !openList.contains(t) && !t.closest?.('.csel.open')) close(); }, true);
addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Escape' && openList) { e.stopPropagation(); close(); } }, true);
addEventListener('resize', close);

export function cselect(opts: Opt[], cur: string, onChange: (v: string) => void, disabled = false): HTMLElement {
  const btn = document.createElement('button'), sel = opts.find((o) => o.v === cur) ?? opts[0];
  btn.type = 'button'; btn.className = 'csel'; btn.disabled = disabled;
  btn.setAttribute('aria-haspopup', 'listbox'); btn.innerHTML = `<span>${sel?.l ?? ''}</span><i></i>`;
  btn.onmousedown = (e) => e.stopPropagation();
  btn.onclick = (e) => {
    e.stopPropagation(); const was = btn.classList.contains('open'); close(); if (was) return;
    const r = btn.getBoundingClientRect(), list = document.createElement('div');
    list.className = 'csel-list'; list.setAttribute('role', 'listbox');
    list.style.left = `${r.left}px`; list.style.minWidth = `${r.width}px`;
    for (const o of opts) {
      const it = document.createElement('div'); it.className = 'csel-it' + (o.v === cur ? ' on' : ''); it.setAttribute('role', 'option');
      it.innerHTML = `<b>${o.l}</b>${o.hint ? `<small>${o.hint}</small>` : ''}`;
      it.onmousedown = (ev) => { ev.preventDefault(); ev.stopPropagation(); close(); if (o.v !== cur) onChange(o.v); };
      list.appendChild(it);
    }
    document.body.appendChild(list); openList = list; btn.classList.add('open');
    const h = list.offsetHeight, below = innerHeight - r.bottom - 8;
    list.style.top = `${below >= h || below > r.top ? r.bottom + 4 : r.top - h - 4}px`;
  };
  return btn;
}

export function slider(cur: number, onInput: (v: number) => void): HTMLInputElement {
  const s = document.createElement('input');
  Object.assign(s, { type: 'range', min: '0', max: '1', step: '0.05', className: 'vslider' }); s.value = String(cur);
  s.oninput = () => onInput(+s.value);
  return s;
}
