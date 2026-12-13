import { esc, type Ctx } from '../ctx';
import { hex, setHtmlIfChanged } from './dom';

export class Chat {
  constructor(private ctx: Ctx, private el: HTMLElement) {}

  update() {
    const cl = this.ctx.client, lines: { owner: number; text: string; n: number }[] = [];
    for (const l of cl.chat.slice(-20)) { const p = lines[lines.length - 1]; if (p && p.owner === l.owner && p.text === l.text) p.n++; else lines.push({ owner: l.owner, text: l.text, n: 1 }); }
    lines.splice(0, lines.length - 5);
    this.el.style.display = lines.length ? 'block' : 'none';
    setHtmlIfChanged(this.el, lines.map((l) => `<div><b style="color:${hex(cl.players[l.owner]?.color ?? 0xffffff)}">${esc(cl.players[l.owner]?.name)}:</b> ${esc(l.text)}${l.n > 1 ? ` <small>×${l.n}</small>` : ''}</div>`).join(''));
  }
}
