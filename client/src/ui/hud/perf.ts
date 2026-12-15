import type { Ctx } from '../ctx';

export class Perf {
  private hist: number[] = [];
  private graph: HTMLCanvasElement;

  constructor(private ctx: Ctx, private el: HTMLElement) {
    this.graph = el.querySelector('canvas')!;
  }

  sample(frameMs: number) {
    this.hist.push(frameMs); if (this.hist.length > 194) this.hist.shift();
  }

  update(extra: string) {
    const c = this.ctx;
    this.el.style.display = c.debug.showPerf ? 'block' : 'none';
    if (c.debug.showPerf) {
      (this.el.firstElementChild as HTMLElement).innerHTML = extra;
      const g = this.graph.getContext('2d')!, w = 388, h = 76; g.clearRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.moveTo(0, h - 16.6 * 2); g.lineTo(w, h - 16.6 * 2); g.stroke();
      g.fillStyle = '#6cf29a'; this.hist.forEach((v, i) => { const bh = Math.min(h, v * 2); g.fillStyle = v > 22 ? '#ff6b5a' : v > 17 ? '#f0c040' : '#6cf29a'; g.fillRect(i * 2, h - bh, 1.6, bh); });
    }
  }
}
