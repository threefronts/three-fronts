import type { Ctx } from '../ctx';
import { setStyleIfChanged, setTextIfChanged } from './dom';

export class Alerts {
  private stampTimer = 0;

  constructor(private ctx: Ctx, private hint: HTMLElement, private stamp: HTMLElement) {}

  updateHint() {
    setStyleIfChanged(this.hint, 'display', this.ctx.hint ? 'block' : 'none'); setTextIfChanged(this.hint, this.ctx.hint);
  }

  handleEvents(events: { t: string; owner?: number; v?: number; x?: number; z?: number; title?: string; sub?: string; tone?: string }[]) {
    const me = this.ctx.me;
    for (const e of events) {
      if (e.t === 'surge' && e.owner === me) this.showStamp('Morale surge', 'Production speed boosted', 'dominion');
      else if (e.t === 'recovered' && e.owner === me) this.showStamp('Wreck recovered', 'Vehicle returned to service', 'aegis');
      else if (e.t === 'ambush' && e.owner === me) this.showStamp('Ambush sprung', 'Hidden cell emerged', 'militia');
      else if (e.t === 'heroReady' && e.owner === me) this.showStamp('Hero deployed', 'Field commander on station', 'acc');
      else if (e.t === 'requisition' && e.owner === me && (e.v ?? 0) > 0) this.showStamp('REQUISITION APPROVED', `+$${e.v} combat funding`, 'aegis');
      else if (e.t === 'stamp') this.showStamp(e.title ?? '', e.sub ?? '', e.tone);
      else if (e.t === 'collapse') this.showStamp('Structure collapsed', 'Rubble blocks the avenue', 'warn');
    }
  }

  private showStamp(title: string, sub: string, tone = 'acc') {
    const el = this.stamp;
    el.dataset.tone = tone;
    (el.children[0] as HTMLElement).textContent = title;
    (el.children[1] as HTMLElement).textContent = sub;
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
    clearTimeout(this.stampTimer);
    this.stampTimer = window.setTimeout(() => el.classList.remove('on'), 2800);
  }
}
