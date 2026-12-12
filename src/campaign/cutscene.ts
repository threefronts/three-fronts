import type { Stage } from '../render/stage';
import type { Ctx } from '../ui/ctx';
import type { Cutscene, Ease, Line, Pt, Shot, Where } from './story';
import { LINE, type Voice } from './voice';
import './cutscene.css';

const D2R = Math.PI / 180, PLAY = { zoom: 70, yaw: Math.PI / 4, pitch: 0.66 };
const EASE: Record<Ease, (t: number) => number> = { linear: (t) => t, in: (t) => t * t * t, out: (t) => 1 - (1 - t) ** 3, inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2) };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const frame = () => new Promise<number>((r) => requestAnimationFrame(r));

export interface ShotEnv { places: Record<string, Pt>; size: number; hq?: Pt }
// A place name of the mission (the live HQ wins for 'hq'), or a 0..1 map fraction; unknown names fall back to the map centre.
export function resolveWhere(w: Where, env: ShotEnv): Pt {
  if (typeof w !== 'string') return [w.fx * env.size, w.fz * env.size];
  if (w === 'hq' && env.hq) return env.hq;
  return env.places[w] ?? [env.size / 2, env.size / 2];
}
export const shotCam = (s: Shot, env: ShotEnv, e: number) => {
  const a = resolveWhere(s.at, env), b = s.pan ? resolveWhere(s.pan, env) : a;
  return { x: a[0] + (b[0] - a[0]) * e, z: a[1] + (b[1] - a[1]) * e, zoom: s.zoom + ((s.zoomTo ?? s.zoom) - s.zoom) * e, yaw: (s.yaw + ((s.yawTo ?? s.yaw) - s.yaw) * e) * D2R, pitch: (s.pitch ?? 38) * D2R };
};
export const csLineIds = (cs: Cutscene) => cs.shots.flatMap((s) => s.lines ?? []);

// Holds the camera while a cutscene runs: applied inside Stage.updateCamera so player panning and the director cannot fight it.
const cam = { on: false, x: 0, z: 0, zoom: 70, yaw: 0, pitch: 0.66 };
const hooked = new WeakSet<Stage>();
function hook(st: Stage) {
  if (hooked.has(st)) return; hooked.add(st);
  const up = st.updateCamera.bind(st);
  st.updateCamera = (dt, gy) => { if (cam.on) { st.target.x = cam.x; st.target.z = cam.z; st.zoom = st.zoomGoal = cam.zoom; st.yaw = st.yawGoal = cam.yaw; st.pitch = cam.pitch; } up(dt, gy); };
}

export class Cutscenes {
  active: Cutscene | null = null; private skipped = false;
  constructor(private ctx: Ctx, private voice: Voice) { hook(ctx.stage); }

  async play(cs: Cutscene, env: ShotEnv, ok: (l: Line) => boolean, extra: string[] = []): Promise<boolean> {
    const { stage: st, client: cl } = this.ctx, all = [...csLineIds(cs), ...extra];
    this.active = cs; this.skipped = false;
    const paused = cs.pauseSim && !cl.paused; if (paused) cl.send({ c: 'pause', v: true });
    const saved = { x: st.target.x, z: st.target.z, zoom: st.zoomGoal, yaw: st.yawGoal, pitch: st.pitch };
    const el = document.createElement('div'); el.id = 'cs'; el.style.setProperty('--lb', `${cs.letterboxFade}s`);
    el.innerHTML = `<div class="cs-bar t"></div><div class="cs-bar b"></div><div class="cs-cap"></div><div class="cs-skip">ESC · HOLD CLICK TO SKIP<i></i></div><div class="cs-fade"></div>`;
    const fade = el.querySelector('.cs-fade') as HTMLElement, cap = el.querySelector('.cs-cap') as HTMLElement;
    if (cs.fadeFromBlack) { fade.style.transition = 'none'; fade.style.opacity = '1'; }
    document.body.append(el); document.body.classList.add('cutscene');
    const skip = () => { if (this.skipped) return; this.skipped = true; this.voice.drop(all); el.classList.add('skip'); };
    let holdT = 0;
    const key = (e: KeyboardEvent) => { e.stopImmediatePropagation(); if (e.key === 'Escape') { e.preventDefault(); skip(); } };
    el.onpointerdown = () => { el.classList.add('hold'); holdT = window.setTimeout(skip, 650); };
    el.onpointerup = el.onpointerleave = () => { el.classList.remove('hold'); clearTimeout(holdT); };
    addEventListener('keydown', key, true);
    await frame(); el.classList.add('on');
    if (cs.fadeFromBlack) { await frame(); fade.style.transition = `opacity ${cs.fadeFromBlack}s`; fade.style.opacity = '0'; }
    Object.assign(cam, shotCam(cs.shots[0], env, 0)); cam.on = true;
    for (const s of cs.shots) { if (this.skipped) break; await this.shot(s, env, ok, cap, s.ending ? extra : []); }
    if (cs.fadeToBlack && !this.skipped) { fade.style.transition = `opacity ${cs.fadeToBlack}s`; fade.style.opacity = '1'; await sleep(cs.fadeToBlack * 1000); }
    removeEventListener('keydown', key, true); clearTimeout(holdT);
    cam.on = false; st.pitch = saved.pitch;
    if (cs.kind === 'beat') { st.target.x = saved.x; st.target.z = saved.z; st.zoomGoal = saved.zoom; st.yawGoal = saved.yaw; }
    else if (cs.kind === 'intro') { st.zoomGoal = PLAY.zoom; st.yawGoal = PLAY.yaw; st.pitch = PLAY.pitch; }
    el.classList.remove('on'); document.body.classList.remove('cutscene');
    if (paused) cl.send({ c: 'pause', v: false });
    setTimeout(() => { fade.style.transition = 'opacity .8s'; fade.style.opacity = '0'; setTimeout(() => el.remove(), 900); }, cs.fadeToBlack ? 400 : 0);
    this.active = null; return !this.skipped;
  }

  private async shot(s: Shot, env: ShotEnv, ok: (l: Line) => boolean, cap: HTMLElement, extra: string[]) {
    const ids = [...(s.lines ?? []), ...extra].filter((id) => { const l = LINE.get(id); return l && ok(l); });
    for (const id of ids) this.voice.say(LINE.get(id)!, true, true);
    if (s.shake) this.ctx.stage.shake = s.shake * 3;
    // Shots look at places the player has not scouted yet: a brief reveal lights the terrain and shows who is there.
    for (const w of [s.at, s.pan]) if (w) { const [x, z] = resolveWhere(w, env); this.ctx.client.send({ c: 'reveal', x, z, r: Math.min(110, Math.max(s.zoom, s.zoomTo ?? 0) * 0.7), secs: this.active?.pauseSim ? 1.5 : s.dur + 1 }); }
    if (s.caption) this.type(cap, s.caption);
    const t0 = performance.now(), dur = s.dur * 1000, ease = EASE[s.ease] ?? EASE.inOut;
    for (let now = t0; now - t0 < dur && !this.skipped; now = await frame()) Object.assign(cam, shotCam(s, env, ease(Math.min(1, (now - t0) / dur))));
    Object.assign(cam, shotCam(s, env, 1));
    // Lines longer than the shot hold its last frame instead of being cut.
    for (let k = 0; k < 120 && !this.skipped && this.voice.has(ids); k++) await sleep(100);
  }
  private capT = 0; private capH = 0;
  private type(el: HTMLElement, text: string) {
    let i = 0; el.textContent = ''; el.classList.add('on'); clearInterval(this.capT); clearTimeout(this.capH);
    this.capT = window.setInterval(() => { el.textContent = text.slice(0, ++i); if (i >= text.length) { clearInterval(this.capT); this.capH = window.setTimeout(() => el.classList.remove('on'), 2600); } }, 34);
  }
}
