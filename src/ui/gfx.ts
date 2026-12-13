import { cselect } from './select';
import type { Gfx } from '../render/stage';
import { GFX_OPTS, gfx, saveGfx } from './settings';

const ROWS: [Exclude<keyof Gfx, 'adaptive'>, string][] = [['aa', 'Antialiasing'], ['shadow', 'Shadows'], ['bloom', 'Bloom'], ['scale', 'Max render scale'], ['tilt', 'Tilt-shift blur']];

export function gfxPanel(onChange: () => void): HTMLElement {
  const d = document.createElement('details'); d.className = 'adv';
  d.innerHTML = '<summary>ADVANCED GRAPHICS</summary><div class="advg"></div>';
  const g = d.querySelector('.advg')!;
  const draw = () => {
    const cur = gfx(); g.replaceChildren();
    for (const [k, label] of ROWS) {
      const l = document.createElement('label'); l.textContent = label;
      g.append(l, cselect(GFX_OPTS[k].map(([v, n]) => ({ v, l: n })), cur[k], (v) => { saveGfx({ [k]: v }); onChange(); draw(); }));
    }
    const l = document.createElement('label'); l.textContent = 'Adaptive resolution';
    g.append(l, cselect([{ v: '1', l: 'On (keeps frame rate)' }, { v: '0', l: 'Off (fixed scale)' }], cur.adaptive ? '1' : '0', (v) => { saveGfx({ adaptive: v === '1' }); onChange(); draw(); }));
  };
  draw();
  return d;
}
