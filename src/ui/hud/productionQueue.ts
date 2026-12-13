import { unitDef, nameOf, type Ctx } from '../ctx';
import { ICONS } from '../icons';
import { setHtmlIfChanged } from './dom';
import { trainBuilding } from './rules';

export class ProductionQueue {
  constructor(private ctx: Ctx, private el: HTMLElement) {
    el.onclick = (e) => {
      const s = (e.target as HTMLElement).closest('[data-bid]') as HTMLElement | null; if (s) ctx.client.send({ c: 'dequeue', pid: ctx.me, bid: +s.dataset.bid!, index: +s.dataset.i! });
      const r = (e.target as HTMLElement).closest('[data-rb]') as HTMLElement | null; if (r) ctx.client.send({ c: 'cancelResearch', pid: ctx.me, bid: +r.dataset.rb! });
    };
  }

  update() {
    const c = this.ctx, cl = c.client, tb = trainBuilding(c);
    const mine = cl.buildings.filter((b) => b.owner === c.me && b.queue.length && (!tb || b.id === tb.id)), res = cl.buildings.filter((b) => b.owner === c.me && b.research && (!tb || b.id === tb.id));
    this.el.style.display = mine.length || res.length ? 'block' : 'none';
    setHtmlIfChanged(this.el, '<h4>Production</h4>' + mine.map((b) => { const q = b.queue[0]; const f = 1 - q.t / unitDef(c, q.kind).buildTime; return `<div class="r"><span>${nameOf(c, q.kind)}</span><span>${Math.max(0, q.t).toFixed(0)}s</span></div><div class="bar"><i style="width:${Math.max(0, f) * 100}%"></i></div><div class="qi">${b.queue.map((x, i) => `<span data-bid="${b.id}" data-i="${i}" title="Click to cancel (${i ? 'full' : 'half'} refund)">${ICONS[x.kind] ?? ''}</span>`).join('')}</div>`; }).join('') +
      res.map((b) => { const r = b.research!, u = c.cfg.upgrades[r.r]; return `<div class="r" data-rb="${b.id}" title="Click to cancel (full refund)"><span>▲ ${u.name}</span><span>${Math.max(0, r.t).toFixed(0)}s</span></div><div class="bar"><i style="width:${Math.max(0, 1 - r.t / u.time) * 100}%"></i></div>`; }).join(''));
  }
}
