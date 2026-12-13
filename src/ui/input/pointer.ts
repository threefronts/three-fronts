export class Pointer {
  x = -1; y = -1; button = -1; middle = false; startX = 0; startY = 0;

  press(e: MouseEvent) { this.track(e); this.startX = e.clientX; this.startY = e.clientY; this.button = e.button; }
  track(e: MouseEvent) { this.x = e.clientX; this.y = e.clientY; }
  move(e: MouseEvent) { const dx = e.clientX - this.x, dy = e.clientY - this.y; this.track(e); return { dx, dy }; }
  release(button: number) { const fromMap = this.button === button; this.button = -1; return fromMap; }
  dragged(e: MouseEvent) { return Math.hypot(e.clientX - this.startX, e.clientY - this.startY) > 6; }
  leave() { this.x = this.y = -1; }
}
