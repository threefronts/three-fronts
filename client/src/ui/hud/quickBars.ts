import type { BuildingType } from '../../sim/config';
import { nameOf, type Ctx } from '../ctx';
import { keyLabel, keyOf, onKeys, spelled } from '../bindings';
import { ICONS } from '../icons';
import { setHtmlIfChanged, setTextIfChanged } from './dom';
import { trainBuilding } from './rules';

export class QuickBars {
  constructor(private ctx: Ctx, private qbar: HTMLElement, private gbar: HTMLElement, private ovw: HTMLElement) {
    ovw.onclick = (e) => { const o = (e.target as HTMLElement).closest('button')?.dataset.o; if (o === 'hq') ctx.controls?.centerBase(); else if (o === 'idle') ctx.controls?.nextIdle(); else if (o === 'army') ctx.controls?.selectArmy(); else if (o === 'wounded') ctx.controls?.selectWounded(); };
    onKeys(() => this.relabel()); this.relabel();
    qbar.onclick = (e) => { const b = (e.target as HTMLElement).closest('button') as HTMLElement | null; if (b?.dataset.qb) ctx.controls?.cycleBuilding(b.dataset.qb as BuildingType, false); };
    qbar.ondblclick = (e) => { const b = (e.target as HTMLElement).closest('button') as HTMLElement | null; if (b?.dataset.qb) ctx.controls?.cycleBuilding(b.dataset.qb as BuildingType, true); };
    gbar.onclick = (e) => { const b = (e.target as HTMLElement).closest('button') as HTMLElement | null; if (b?.dataset.gn) ctx.controls?.recallGroup(+b.dataset.gn, false); };
    gbar.ondblclick = (e) => { const b = (e.target as HTMLElement).closest('button') as HTMLElement | null; if (b?.dataset.gn) ctx.controls?.recallGroup(+b.dataset.gn, true); };
  }

  private relabel() {
    for (const [o, title] of [['hq', 'Jump to HQ'], ['idle', 'Next idle builder'], ['army', 'Select all combat units']] as const) {
      const b = this.ovw.querySelector<HTMLElement>(`[data-o="${o}"]`)!, k = keyOf(o); b.title = `${title} (${spelled(k)})`; b.querySelector('kbd')!.textContent = keyLabel(k);
    }
  }

  update() {
    const c = this.ctx, cl = c.client, tb = trainBuilding(c), me = c.me;
    const idle = cl.units.filter((u) => u.owner === me && (u.kind === 'builder' || u.kind === 'worker') && u.idle && !u.garrison).length, army = cl.units.filter((u) => u.owner === me && !u.garrison && u.kind !== 'builder' && u.kind !== 'truck' && u.kind !== 'worker').length;
    const wounded = cl.units.filter((u) => u.owner === me && !u.garrison && u.hp < u.maxHp * 0.85).length;
    setTextIfChanged(this.ovw.children[1].querySelector('b') as HTMLElement, String(idle)); this.ovw.children[1].classList.toggle('hot', idle > 0);
    setTextIfChanged(this.ovw.children[2].querySelector('b') as HTMLElement, String(army));
    setTextIfChanged(this.ovw.children[3].querySelector('b') as HTMLElement, String(wounded)); this.ovw.children[3].classList.toggle('hot', wounded > 0);

    const qbTypes: BuildingType[] = ['hq', 'barracks', 'factory', 'helipad', 'techlab'];
    const qbHtml = qbTypes.map((t) => {
      const own = cl.buildings.filter((b) => b.owner === me && b.type === t && b.construct >= 1 && b.state === 0);
      if (!own.length) return '';
      const busy = own.some((b) => b.queue.length > 0 || b.research);
      const act = !!tb && tb.type === t;
      return `<button data-qb="${t}" class="${act ? 'on' : ''}${busy ? ' busy' : ''}" title="${nameOf(c, t)} (${own.length}) · Click to cycle, double-click to center">${ICONS[t] ?? ''}<b>${own.length}</b></button>`;
    }).join('');
    this.qbar.style.display = qbHtml ? 'flex' : 'none';
    setHtmlIfChanged(this.qbar, qbHtml);

    const grps = c.controls?.getGroups() ?? [];
    this.gbar.style.display = grps.length ? 'flex' : 'none';
    setHtmlIfChanged(this.gbar, grps.map((g) => `<button data-gn="${g.n}" title="Group ${g.n} (${g.count} units) · Click to select, double-click to center"><kbd>${g.n}</kbd>${ICONS[g.kind] ?? ''}<b>${g.count}</b></button>`).join(''));
  }
}
