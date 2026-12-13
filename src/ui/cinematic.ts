import type { Stage } from '../render/stage';
import type { SimClient } from '../client/client';
import type { TimedShot } from '../campaign/showcase';
import { EASE, Typewriter, shotCam, type ShotEnv } from './campaign/cutscene';

const CLOCK_RESYNC = 0.05, LETTERBOX_S = 0.9, FOLLOW_RATE = 2;

export class Cinematic {
  private clock = 0; private current: TimedShot | null = null; private tracked: { x: number; z: number } | null = null;
  onCut: (s: TimedShot) => void = () => {};
  constructor(private stage: Stage, private shots: TimedShot[], private env: ShotEnv) {}

  get time() { return this.clock; }
  get shot() { return this.current; }

  update(dt: number, cl: SimClient) {
    this.clock += cl.paused ? 0 : dt * cl.speed;
    this.clock += (cl.time - this.clock) * CLOCK_RESYNC;
    const s = this.shotAt(this.clock);
    const cut = s !== this.current;
    if (cut) { this.current = s; if (s.shake) this.stage.shake = s.shake * 3; this.onCut(s); }
    const c = shotCam(s, this.env, EASE[s.ease](Math.min(1, Math.max(0, (this.clock - s.t) / s.dur)))), st = this.stage;
    const subject = this.follow(s, cl, cut, dt) ?? c;
    st.target.x = subject.x; st.target.z = subject.z; st.zoom = st.zoomGoal = c.zoom; st.yaw = st.yawGoal = c.yaw; st.pitch = c.pitch;
  }

  private follow(s: TimedShot, cl: SimClient, cut: boolean, dt: number) {
    const f = s.follow; if (cut) this.tracked = null; if (!f) return null;
    const group = cl.units.filter((u) => u.owner === f.owner && f.kinds.includes(u.kind)); if (!group.length) return this.tracked;
    const x = group.reduce((a, u) => a + u.x, 0) / group.length, z = group.reduce((a, u) => a + u.z, 0) / group.length;
    if (!this.tracked) return (this.tracked = { x, z });
    const k = 1 - Math.exp(-dt * FOLLOW_RATE); this.tracked.x += (x - this.tracked.x) * k; this.tracked.z += (z - this.tracked.z) * k;
    return this.tracked;
  }

  private shotAt(t: number) {
    let s = this.shots[0];
    for (const x of this.shots) if (x.t <= t) s = x;
    return s;
  }
}

export function playIntro(cinematic: () => Cinematic, endS: number): Promise<void> {
  const el = document.createElement('div'), typewriter = new Typewriter();
  el.id = 'cs'; el.style.setProperty('--lb', `${LETTERBOX_S}s`);
  el.innerHTML = '<div class="cs-bar t"></div><div class="cs-bar b"></div><div class="cs-cap"></div><div class="cs-skip">ESC · CLICK TO SKIP</div>';
  document.body.append(el); requestAnimationFrame(() => el.classList.add('on'));
  const cap = el.querySelector('.cs-cap') as HTMLElement;
  const caption = (s: TimedShot | null) => { if (s?.caption) typewriter.type(cap, s.caption); };
  cinematic().onCut = caption; caption(cinematic().shot);
  return new Promise((done) => {
    const finish = () => {
      clearInterval(watch); removeEventListener('keydown', finish, true); removeEventListener('pointerdown', finish, true);
      cinematic().onCut = () => {}; el.classList.remove('on'); setTimeout(() => el.remove(), LETTERBOX_S * 1000); done();
    };
    const watch = window.setInterval(() => { if (cinematic().time >= endS) finish(); }, 200);
    addEventListener('keydown', finish, true); addEventListener('pointerdown', finish, true);
  });
}
