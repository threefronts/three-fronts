import * as THREE from 'three';
import type { SimClient } from '../client/client';
import type { Stage } from '../render/stage';

const HOT_TTL = 12;

export class Director {
  private goal = new THREE.Vector3(); private hot: { x: number; z: number; t: number }[] = []; private left = 0; private awaitingFirstAction = true;
  constructor(private stage: Stage) {}

  update(dt: number, cl: SimClient) {
    for (const e of cl.events) if ((e.t === 'expl' || e.t === 'death') && e.x !== undefined) this.hot.push({ x: e.x, z: e.z, t: cl.time });
    this.hot = this.hot.filter((h) => cl.time - h.t < HOT_TTL).slice(-40);
    if (this.awaitingFirstAction && this.hot.length) { this.awaitingFirstAction = false; this.left = 0; }
    if ((this.left -= dt) <= 0) { this.left = 8 + Math.random() * 6; this.retarget(cl); }
    this.stage.target.lerp(this.goal, 1 - Math.exp(-dt * 0.35));
    this.stage.yawGoal += dt * 0.015;
  }

  private retarget(cl: SimClient) {
    const s = this.stage;
    const army = cl.units.filter((u) => u.kind !== 'builder' && u.kind !== 'truck' && u.kind !== 'worker');
    if (this.hot.length && Math.random() < 0.75) { const h = this.hot[(Math.random() * this.hot.length) | 0]; this.goal.set(h.x, 0, h.z); s.zoomGoal = 48 + Math.random() * 16; }
    else if (army.length && Math.random() < 0.6) { const u = army[(Math.random() * army.length) | 0]; this.goal.set(u.x, 0, u.z); s.zoomGoal = 55 + Math.random() * 15; }
    else { const bs = cl.buildings.filter((b) => b.owner >= 0 && b.state === 0), b = bs[(Math.random() * bs.length) | 0]; if (b) this.goal.set(b.cx, 0, b.cz); s.zoomGoal = 70 + Math.random() * 25; }
    s.yawGoal += (Math.random() - 0.5) * 0.9;
  }
}
