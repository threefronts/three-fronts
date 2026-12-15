import type { Stage } from '../../render/stage';
import type { Shot } from '../../campaign/run';
import type { Ctx } from '../ctx';

const D2R = Math.PI / 180, PLAY = { zoom: 70, yaw: Math.PI / 4, pitch: 0.66 }, DEFAULT_PITCH = 34, HOLD_SKIP_MS = 650, TYPE_MS = 34, CAPTION_HOLD_MS = 2600;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const frame = () => new Promise<number>((r) => requestAnimationFrame(r));

// Holds the camera while a cutscene runs: applied inside Stage.updateCamera so player panning cannot fight it.
const cam = { on: false, x: 0, z: 0, zoom: 70, yaw: 0, pitch: 0.66 };
const hooked = new WeakSet<Stage>();
function hook(st: Stage) {
  if (hooked.has(st)) return; hooked.add(st);
  const up = st.updateCamera.bind(st);
  st.updateCamera = (dt, gy) => { if (cam.on) { st.target.x = cam.x; st.target.z = cam.z; st.zoom = st.zoomGoal = cam.zoom; st.yaw = st.yawGoal = cam.yaw; st.pitch = cam.pitch; } up(dt, gy); };
}
const at = (s: Shot, e: number) => {
  const b = s.to ?? s.at, yaw = s.yaw ?? 45;
  return { x: s.at[0] + (b[0] - s.at[0]) * e, z: s.at[1] + (b[1] - s.at[1]) * e, zoom: s.zoom + ((s.zoomTo ?? s.zoom) - s.zoom) * e, yaw: (yaw + ((s.yawTo ?? yaw) - yaw) * e) * D2R, pitch: (s.pitch ?? DEFAULT_PITCH) * D2R };
};

export class Typewriter {
  private tick = 0; private hold = 0;
  type(el: HTMLElement, text: string, fade = true) {
    let i = 0; el.textContent = ''; el.classList.add('on'); clearInterval(this.tick); clearTimeout(this.hold);
    this.tick = window.setInterval(() => { el.textContent = text.slice(0, ++i); if (i >= text.length) { clearInterval(this.tick); if (fade) this.hold = window.setTimeout(() => el.classList.remove('on'), CAPTION_HOLD_MS); } }, TYPE_MS);
  }
}

export class Cine {
  active = false; private skipped = false; private tw = new Typewriter();
  constructor(private ctx: Ctx, private say: (who: string, text: string) => void) { hook(ctx.stage); }

  async play(shots: Shot[], intro: boolean): Promise<void> {
    if (this.active || !shots.length) return;
    const { stage: st, client: cl } = this.ctx, speed = cl.speed, saved = { x: st.target.x, z: st.target.z, zoom: st.zoomGoal, yaw: st.yawGoal, pitch: st.pitch };
    this.active = true; this.skipped = false;
    if (intro) cl.send({ c: 'pause', v: true }); else if (speed !== 1) cl.send({ c: 'speed', v: 1 });
    const el = document.createElement('div'); el.id = 'cs';
    el.innerHTML = '<div class="cs-bar t"></div><div class="cs-bar b"></div><div class="cs-cap"></div><div class="cs-skip">ESC / SPACE · HOLD CLICK TO SKIP<i></i></div><div class="cs-fade"></div>';
    const cap = el.querySelector('.cs-cap') as HTMLElement, fade = el.querySelector('.cs-fade') as HTMLElement;
    if (intro) { fade.style.transition = 'none'; fade.style.opacity = '1'; }
    document.body.append(el); document.body.classList.add('cutscene');
    let holdT = 0;
    const skip = () => { this.skipped = true; };
    const key = (e: KeyboardEvent) => { e.stopImmediatePropagation(); if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); skip(); } };
    el.onpointerdown = () => { el.classList.add('hold'); holdT = window.setTimeout(skip, HOLD_SKIP_MS); };
    el.onpointerup = el.onpointerleave = () => { el.classList.remove('hold'); clearTimeout(holdT); };
    addEventListener('keydown', key, true);
    Object.assign(cam, at(shots[0], 0)); cam.on = true;
    await frame(); el.classList.add('on'); if (intro) { await frame(); fade.style.transition = ''; fade.style.opacity = '0'; }
    for (const s of shots) { if (this.skipped) break; await this.shot(s, cap); }
    removeEventListener('keydown', key, true); clearTimeout(holdT);
    cam.on = false;
    if (intro) { const last = shots[shots.length - 1], end = last.to ?? last.at; st.target.x = end[0]; st.target.z = end[1]; st.zoomGoal = PLAY.zoom; st.yawGoal = PLAY.yaw; st.pitch = PLAY.pitch; cl.send({ c: 'pause', v: false }); }
    else { st.target.x = saved.x; st.target.z = saved.z; st.zoomGoal = saved.zoom; st.yawGoal = saved.yaw; st.pitch = saved.pitch; if (speed !== 1) cl.send({ c: 'speed', v: speed }); }
    el.classList.remove('on'); document.body.classList.remove('cutscene');
    setTimeout(() => el.remove(), 900);
    this.active = false;
  }

  private async shot(s: Shot, cap: HTMLElement) {
    const cl = this.ctx.client;
    for (const p of [s.at, s.to]) if (p) cl.send({ c: 'reveal', x: p[0], z: p[1], r: Math.min(110, Math.max(s.zoom, s.zoomTo ?? 0) * 0.8), secs: s.dur + 2 });
    if (s.caption) this.tw.type(cap, s.caption);
    if (s.line) this.say(s.who ?? '', s.line);
    if (s.shake) this.ctx.stage.shake = s.shake * 3;
    const t0 = performance.now(), dur = s.dur * 1000;
    for (let now = t0; now - t0 < dur && !this.skipped; now = await frame()) Object.assign(cam, at(s, ease(Math.min(1, (now - t0) / dur))));
    Object.assign(cam, at(s, 1));
  }
}
