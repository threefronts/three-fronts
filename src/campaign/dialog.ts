import type { Ctx } from '../ui/ctx';
import { Cutscenes, csLineIds, type ShotEnv } from './cutscene';
import { getMission, type MissionInfo } from './mission';
import { unlockList } from './progress';
import { isSide } from './side';
import { CUTSCENES, LINES, SIDE_LINES, SIDE_MISSIONS, STORY, type Cond, type Cutscene, type Line, type MissionId, type Pt } from './story';
import { mountVoice, voice, LINE } from './voice';

// A condition is a carry-over flag, a run flag or pick:<faction>; '!' negates.
export const holds = (when: Cond[] | undefined, flags: Set<string>, run: Record<string, number> = {}, pick?: string) =>
  (when ?? []).every((c) => { const neg = c[0] === '!', k = neg ? c.slice(1) : c, v = k.startsWith('pick:') ? k.slice(5) === pick : flags.has(k) || !!run[k]; return neg ? !v : v; });
const STORY_LINES = [...LINES, ...SIDE_LINES];
export const linesFor = (mission: string, trigger: string, ok: (l: Line) => boolean = () => true) => STORY_LINES.filter((l) => l.mission === mission && l.trigger === trigger && ok(l));
export const cutscenesOf = (mission: string): Cutscene[] => CUTSCENES[mission as MissionId] ?? [];
export const timersOf = (mission: string) => [...new Set(STORY_LINES.filter((l) => l.mission === mission && l.trigger.startsWith('timer:')).map((l) => +l.trigger.slice(6)))];
export const placesOf = (mission: string) => STORY.missions.find((m) => m.id === mission)?.places ?? {};
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Side missions have no authored cutscenes: a short establishing shot on the first marked objective, then the team.
function sideIntro(id: string, env: ShotEnv, team: Pt): Cutscene {
  const sm = SIDE_MISSIONS.find((s) => s.id === id)!, at = sm.objectives.find((o) => o.at)?.at ?? team, f = (p: Pt) => ({ fx: p[0] / env.size, fz: p[1] / env.size });
  return { id: `cs.${id}.intro`, mission: id as MissionId, kind: 'intro', trigger: 'intro', letterbox: true, letterboxFade: 0.8, fadeFromBlack: 1.2, skippable: true, pauseSim: true, shots: [
    { at: f(at), zoom: 75, zoomTo: 60, yaw: 20, yawTo: 50, pitch: 46, dur: 5, ease: 'inOut', caption: `${sm.name} — ${sm.kind}`, lines: linesFor(id, 'intro').map((l) => l.id) },
    { at: f(team), zoom: 55, zoomTo: 70, yaw: 45, dur: 3.5, ease: 'out' },
  ] };
}

// Client half of the mission script: turns the worker's trigger stream into dialog, beats, intro and outro.
export class StoryRunner {
  voice = voice(); cs: Cutscenes; private seq = 0; private live = false; private buf: string[] = []; private timers = new Set<number>(); private idleAt = performance.now(); private hinted = false;
  private say: ReturnType<typeof mountVoice>;
  constructor(private ctx: Ctx) {
    this.cs = new Cutscenes(ctx, this.voice); this.say = mountVoice(ctx, true);
    this.voice.duck = (on) => ctx.sfx.duck?.(on ? 0.45 : 1);
    for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => (this.idleAt = performance.now()), true);
  }
  get id() { return this.ctx.client.mission?.id ?? ''; }
  private info() { return this.ctx.client.mission; }
  private ok = (l: Line) => { const i = this.info(); return holds(l.when, new Set([...(i?.camp?.flags ?? []), ...(i?.earned ?? [])]), i?.flags ?? {}); };
  private env(): ShotEnv {
    const cl = this.ctx.client, hq = cl.buildings.find((b) => b.type === 'hq' && b.owner === this.ctx.me);
    return { places: { ...placesOf(this.id), ...this.info()?.places }, size: cl.size, hq: hq ? [hq.cx, hq.cz] : undefined };
  }
  private team(): Pt { const us = this.ctx.client.units.filter((u) => u.owner === this.ctx.me); return us.length ? [us.reduce((s, u) => s + u.x, 0) / us.length, us.reduce((s, u) => s + u.z, 0) / us.length] : [this.ctx.stage.target.x, this.ctx.stage.target.z]; }

  async start() {
    const i = this.info(); if (!i) return;
    const fresh = i.t < 8; this.seq = fresh ? 0 : (i.trig?.at(-1)?.[0] ?? 0);
    setInterval(() => this.poll(), 150);
    if (!fresh) { this.live = true; return; }
    this.ctx.client.send({ c: 'pause', v: true });
    while (document.querySelector('#screen .loading')) await sleep(100);
    const env = this.env(), intro = isSide(i.id) ? sideIntro(i.id, env, this.team()) : cutscenesOf(i.id).find((c) => c.kind === 'intro');
    if (intro) await this.cs.play(intro, env, this.ok); else this.ctx.client.send({ c: 'pause', v: false });
    if (this.ctx.client.paused) this.ctx.client.send({ c: 'pause', v: false });
    this.live = true; for (const k of this.buf.splice(0)) this.dispatch(k);
    await sleep(2000);
    this.dispatch('start');
    for (const id of i.camp?.lines ?? []) { const l = LINE.get(id); if (l && this.ok(l)) this.voice.say(l); }
    const m = getMission(i.id); if (m && unlockList(m).length && !isSide(i.id)) this.say('announcer', 'newTech');
  }

  private poll() {
    const i = this.info(); if (!i) return;
    for (const [n, k] of i.trig ?? []) if (n > this.seq) { this.seq = n; if (this.live) this.dispatch(k); else this.buf.push(k); }
    if (!this.live || i.result) return;
    for (const s of timersOf(i.id)) if (i.t >= s && !this.timers.has(s)) { this.timers.add(s); this.dispatch(`timer:${s}`); }
    if (!this.hinted && !this.cs.active && performance.now() - this.idleAt > 90000) { this.hinted = true; this.dispatch('idle-hint'); }
  }

  dispatch(k: string) {
    if (k === 'win' || k === 'lose') return;
    const beat = cutscenesOf(this.id).find((c) => c.kind === 'beat' && c.trigger === k), play = !!beat && !this.cs.active;
    if (play) void this.cs.play(beat!, this.env(), this.ok);
    const skip = play ? csLineIds(beat!) : [];
    for (const l of linesFor(this.id, k, this.ok)) if (!skip.includes(l.id)) { if (l.delay) setTimeout(() => this.voice.say(l), l.delay * 1000); else this.voice.say(l); }
  }

  // Resolves once the outro has played, so the end card follows it.
  async outro(i: MissionInfo) {
    for (let k = 0; k < 100 && this.cs.active; k++) await sleep(100);
    const kind = i.result === 'won' ? 'outro-win' : 'outro-lose', trig = i.result === 'won' ? 'win' : 'lose', cs = cutscenesOf(i.id).find((c) => c.kind === kind);
    const ending = cs?.shots.some((s) => s.ending) ? STORY.endings.find((e) => holds(e.when, new Set([...(i.camp?.flags ?? []), ...(i.earned ?? [])])))?.id : undefined;
    const extra = ending ? linesFor('end', `ending:${ending}`).map((l) => l.id) : [];
    if (cs) await this.cs.play(cs, this.env(), this.ok, extra);
    const rest = linesFor(i.id, trig, this.ok).filter((l) => !cs || !csLineIds(cs).includes(l.id));
    for (const l of rest) this.voice.say(l);
    if (!cs) for (let k = 0; k < 120 && !this.voice.idle; k++) await sleep(100);
  }
}
