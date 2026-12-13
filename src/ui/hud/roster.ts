import { esc, factionOf, type Ctx } from '../ctx';
import { hex, setHtmlIfChanged } from './dom';

export class Roster {
  constructor(private ctx: Ctx, private el: HTMLElement) {}

  update() {
    const c = this.ctx, cl = c.client, me = cl.players[c.me]!;
    const alive = cl.players.filter((p) => !p.defeated).length;
    const sorted = cl.players.slice().sort((a, b) => (a.id === c.me ? -1 : b.id === c.me ? 1 : (a.team === me.team ? 0 : 1) - (b.team === me.team ? 0 : 1) || a.team - b.team || a.id - b.id));
    setHtmlIfChanged(this.el, `<div class="rh"><span>THEATER ROSTER</span><small>${alive}/${cl.players.length} ACTIVE · HOLD TAB</small></div>` +
      sorted.map((p) => {
        const pf = factionOf(c, p.id), role = p.id === c.me ? 'YOU' : p.team === me.team ? 'ALLY' : 'ENEMY';
        return `<div class="rr${p.defeated ? ' dead' : ''}${p.id === c.me ? ' me' : ''}" style="--c:${hex(p.color)}"><i></i><b>${esc(p.name)}</b><span class="rf">${pf?.name ?? ''}</span><span class="rt ${role.toLowerCase()}">${role} · T${p.team + 1}</span><span class="rs">${p.defeated ? 'DEFEATED' : 'ACTIVE'}</span></div>`;
      }).join(''));
  }
}
