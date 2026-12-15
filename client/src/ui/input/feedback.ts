import type { Ctx } from '../ctx';

export class Feedback {
  private note = ''; private noteUntil = 0;

  constructor(private ctx: Ctx) {}

  flash(text: string) { this.note = text; this.noteUntil = performance.now() + 1800; }
  currentNote() { return performance.now() < this.noteUntil ? this.note : ''; }
  ping(x: number, z: number, col: string) { this.ctx.pings.push({ x, z, t: performance.now(), c: col }); }
  ack(what: 'select' | 'move' | 'attack' | 'build' | 'repair') {
    const c = this.ctx;
    if (what === 'build' || what === 'repair' || [...c.sel].some((id) => c.client.unitById.get(id)?.owner === c.me)) c.sfx.ack(what);
  }
}
