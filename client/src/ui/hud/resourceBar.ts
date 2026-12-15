import { daylight } from '../../sim/daycycle';
import { classic, factionOf, type Ctx } from '../ctx';
import { hex, setHtmlIfChanged } from './dom';

export class ResourceBar {
  constructor(private ctx: Ctx, private el: HTMLElement) {}

  update() {
    const c = this.ctx, cl = c.client, me = cl.players[c.me]!, fac = factionOf(c), dl = daylight(c.cfg.cycle, cl.time), mm = Math.floor(cl.time / 60), ss = Math.floor(cl.time % 60).toString().padStart(2, '0');
    setHtmlIfChanged(this.el, `<div class="fac" style="--c:${hex(me.color)}">${fac?.short ?? ''}</div>${cl.mission ? '' : `<div class="cash"><span class="lbl">Funds</span><b>$${Math.floor(me.money).toLocaleString()}</b> <small>+${me.income.toFixed(1)}/s</small></div>`}<div><span class="lbl">Units</span><b>${me.pop}</b></div>
      ${cl.mission ? '' : this.meter()}<div><span class="lbl">${dl > 0.5 ? 'Day' : 'Night'}</span><b class="clk">${mm}:${ss}</b>${cl.speed !== 1 ? ` <small>×${cl.speed}</small>` : ''}${cl.paused ? ' <b class="pz">PAUSED</b>' : ''}</div>`);
  }

  private meter() {
    const c = this.ctx, me = c.client.players[c.me], fid = factionOf(c)?.id; if (!me || classic(c)) return '';
    if (fid === 'aegis') { const R = c.cfg.fx.requisition, v = Math.max(0, Math.round(R.base - R.penalty * me.reqLost)), t = Math.max(0, Math.ceil(me.reqT)); return `<div title="Requisition: paid every ${R.period}s, minus ${R.penalty * 100}% of the value of units lost since the last payout. Recovering a wreck refunds its penalty."><span class="lbl">Requisition</span><b>$${v}</b> <small>${t}s</small></div>`; }
    if (fid === 'dominion') { const M = c.cfg.fx.morale, m = Math.round(me.morale), perks = [m >= M.cheap ? 'cheap infantry' : '', m >= M.fervor ? '+fire rate' : ''].filter(Boolean).join(' · '); return `<div title="Morale: kills, crowds of infantry and Loudspeaker Towers raise it; losses lower it. ${M.cheap}: infantry ${Math.round((1 - M.cheapCost) * 100)}% cheaper · ${M.fervor}: +${M.rof * 100}% fire rate · 100: ${M.surge}s production surge"><span class="lbl">Morale</span><b>${me.surgeT > 0 ? `SURGE ${Math.ceil(me.surgeT)}s` : m}</b>${perks ? ` <small>${perks}</small>` : ''}</div>`; }
    if (fid === 'militia') return `<div title="Scrap: infantry scavenge it from wrecks and rubble. Spend it on vehicle bolt-ons."><span class="lbl">Scrap</span><b>${Math.floor(me.scrap)} ⚙</b></div>`;
    return '';
  }
}
