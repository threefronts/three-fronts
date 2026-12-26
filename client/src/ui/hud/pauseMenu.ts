import type { Quality } from '../../render/stage';
import { factionOf, type Ctx } from '../ctx';
import { bindPanel } from '../bindPanel';
import { onKeys } from '../bindings';
import { manualHtml } from '../keys';
import { cselect, slider } from '../select';
import { fullscreenButton, objectivesOn, saveObjectives, saveQuality } from '../settings';
import { openSlots } from '../saves';
import { gfxPanel } from '../gfx';
import { musicVolume, setMusicVolume } from '../../render/music';

export class PauseMenu {
  private wasPaused = false; private offKeys?: () => void;

  constructor(private ctx: Ctx) {}

  setOpen(open: boolean) {
    const c = this.ctx, cl = c.client, el = document.getElementById('menu')!; if (c.menuOpen === open) return; c.menuOpen = open;
    if (!open) { this.offKeys?.(); el.classList.remove('on'); if (!this.wasPaused) cl.send({ c: 'pause', v: false }); return; }
    this.wasPaused = cl.paused; cl.send({ c: 'pause', v: true }); c.mode = null; c.build.ghost = null; c.carpet = null;
    const fac = factionOf(c), t = `${Math.floor(cl.time / 60)}:${Math.floor(cl.time % 60).toString().padStart(2, '0')}`;
    el.innerHTML = `<div class="pmenu"><div class="pcol"><div class="ph"><span class="tag">${fac?.short ?? ''}</span><div><h2>Operations Paused</h2><small>${cl.mapName} · ${fac?.name ?? ''} · ${t}</small></div></div>
      <button class="cta" data-a="resume"><span>RESUME</span></button>
      <div class="opts"><button class="ghost" data-a="save">SAVE GAME</button><button class="ghost" data-a="load">LOAD GAME</button></div>
      <div class="opts"><div><label>Graphics</label><div id="mq"></div></div><div><label>Sound</label><div id="mv"></div></div><div><label>Music</label><div id="mm"></div></div></div>
      <div class="opts"><button class="ghost" data-o="obj"></button></div>
      <button class="ghost danger" data-a="quit">ABANDON MISSION</button></div><div class="keys">${manualHtml(fac?.id ?? '-')}</div></div>`;
    const mq = el.querySelector('#mq')!;
    const dq = () => mq.replaceChildren(cselect((['low', 'medium', 'high', 'ultra'] as Quality[]).map((v) => ({ v, l: v[0].toUpperCase() + v.slice(1) })), c.stage.quality, (v) => { c.stage.setQuality(v as Quality); saveQuality(v as Quality); dq(); }));
    el.querySelector('#mv')!.replaceChildren(slider(c.sfx.volume, (v) => c.sfx.setVolume(v)));
    el.querySelector('#mm')!.replaceChildren(slider(musicVolume(), setMusicVolume));
    dq();
    const ob = el.querySelector<HTMLElement>('[data-o="obj"]')!, drawOb = () => (ob.textContent = `TUTORIAL OBJECTIVES: ${objectivesOn() ? 'ON' : 'OFF'}`);
    ob.onclick = () => { saveObjectives(!objectivesOn()); drawOb(); }; drawOb(); ob.after(fullscreenButton());
    el.querySelector('.pcol .opts:last-of-type')?.after(gfxPanel(() => c.stage.setQuality(c.stage.quality)), bindPanel(fac?.id));
    el.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => (b.onclick = () => (b.dataset.a === 'save' || b.dataset.a === 'load' ? openSlots(b.dataset.a) : b.dataset.a === 'quit' ? (b.classList.contains('arm') ? c.quit() : (b.classList.add('arm'), (b.textContent = 'CLICK AGAIN TO CONFIRM'))) : this.setOpen(false))));
    this.offKeys?.(); this.offKeys = onKeys(() => (el.querySelector('.keys')!.innerHTML = manualHtml(fac?.id ?? '-')));
    el.classList.add('on');
  }
}
