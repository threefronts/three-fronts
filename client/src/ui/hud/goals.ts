import { isInf, type BuildingType } from '../../sim/config';
import { buildKey, spelled, trainKey } from '../bindings';
import { nameOf, type Ctx } from '../ctx';
import { objectivesOn } from '../settings';
import { setHtmlIfChanged } from './dom';

const B = (t: BuildingType) => spelled(buildKey(t));

export class Goals {
  private open = true;
  private auto = true;

  constructor(private ctx: Ctx, private el: HTMLElement) {}

  update() {
    const c = this.ctx, cl = c.client, mine = cl.buildings.filter((b) => b.owner === c.me && b.construct >= 1);
    if (!objectivesOn()) { this.el.style.display = 'none'; return; }
    const squads = cl.units.filter((u) => u.owner === c.me && isInf(u.kind)).length;
    const g: [string, boolean][] = [
      [`Select your Builder, build a Supply Center near a depot (${B('supplycenter')})`, mine.some((b) => b.type === 'supplycenter')],
      [`Select the Supply Center and train a Truck (${spelled(trainKey('truck'))}) to haul money`, cl.units.some((u) => u.owner === c.me && u.kind === 'truck')],
      [`Build a ${nameOf(c, 'barracks')} (${B('barracks')}), select it and train infantry (${spelled(trainKey('squad'))})`, squads >= 4],
      ['Right-click an oil rig with squads to capture it', cl.points.some((p) => p.kind !== 'supply' && p.owner >= 0 && cl.players[p.ownerPlayer]?.id === c.me)],
      ['Garrison a building with squads for cover and range', cl.units.some((u) => u.owner === c.me && u.garrison)],
      [`Build a ${nameOf(c, 'factory')} (${B('factory')}), then a ${nameOf(c, 'techlab')} (${B('techlab')}) for artillery`, mine.some((b) => b.type === 'techlab')],
    ];

    const done = g.filter((x) => x[1]).length, next = g.findIndex((x) => !x[1]);
    if (done === g.length) { this.el.style.display = 'none'; return; }
    if (this.auto && done >= 1) { this.auto = false; this.open = false; }
    this.el.style.display = 'block'; this.el.classList.toggle('min', !this.open);
    setHtmlIfChanged(this.el, `<h4>Objectives ${done}/${g.length} <button class="x" title="${this.open ? 'Collapse' : 'Expand'}">${this.open ? '−' : '+'}</button></h4>` + (this.open ? g.map(([t, d], i) => `<div class="${d ? 'ok' : i === next ? 'now' : ''}">${d ? '✔' : i === next ? '▶' : '○'} ${t}</div>`).join('') : ''));
    (this.el.querySelector('.x') as HTMLElement).onclick = () => { this.open = !this.open; this.auto = false; };
  }
}
