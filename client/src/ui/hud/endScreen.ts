import { endMatch, newMedalsHtml } from '../career';
import { endStats } from '../endstats';
import type { Ctx } from '../ctx';
import { backToMenu } from '../session';

export class EndScreen {
  constructor(private ctx: Ctx) {}

  show(win: boolean) {
    const el = document.getElementById('screen')!, c = this.ctx, medals = c.spectate ? [] : endMatch(c.client, c.me, win);
    el.style.display = 'flex';
    el.innerHTML = `<div class="card end"><small class="lk">${c.client.mapName} · ${Math.floor(c.client.time / 60)}m ${Math.floor(c.client.time % 60)}s</small><h1 style="color:${win ? '#6cf29a' : '#ff6b5a'}">${win ? 'VICTORY' : 'DEFEAT'}</h1>
      ${endStats(c)}
      ${newMedalsHtml(medals)}
      <button id="again" class="cta"><span>PLAY AGAIN</span></button><button id="mmenu" class="ghost">MAIN MENU</button><button id="watch" class="ghost">KEEP WATCHING</button></div>`;
    (el.querySelector('#again') as HTMLElement).onclick = () => location.reload();
    (el.querySelector('#mmenu') as HTMLElement).onclick = () => backToMenu();
    (el.querySelector('#watch') as HTMLElement).onclick = () => (el.style.display = 'none');
  }
}
