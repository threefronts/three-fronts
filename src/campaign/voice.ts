import type { GameEvent } from '../sim/world';
import type { UnitKind } from '../sim/config';
import type { Ctx } from '../ui/ctx';
import { ALL_LINES, GAME_LINES, SPEAKERS, UNIT_CLASS, type FactionId, type GameEventKey, type Line, type SpeakerId, type VoiceClass } from './story';
import './voice.css';

export const LINE = new Map(ALL_LINES.map((l) => [l.id, l]));
const FC: Record<string, string> = { aegis: '#5aa2ff', dominion: '#ff5a4a', militia: '#e8b545', neutral: '#b9c2cc' };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7) >>> 0;
const estimate = (l: Line) => 0.6 + l.text.split(/\s+/).length / (2.5 * (SPEAKERS[l.speaker]?.rate ?? 1));

// Pre-generated takes in public/voice win over speech synthesis; a missing file is checked once per line and remembered.
const files = new Map<string, Promise<boolean>>();
const hasFile = (id: string) => {
  let p = files.get(id);
  if (!p) files.set(id, (p = fetch(`${import.meta.env.BASE_URL}voice/${id}.mp3`, { method: 'HEAD' }).then((r) => r.ok && (r.headers.get('content-type') ?? '').startsWith('audio'), () => false)));
  return p;
};
const FEMALE = /female|samantha|victoria|karen|moira|tessa|fiona|zira|susan|allison|ava|serena|kate|veena|jenny|aria|libby|sonia|natasha/i;
function voiceFor(id: SpeakerId) {
  const vs = typeof speechSynthesis === 'undefined' ? [] : speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en')); if (!vs.length) return undefined;
  const she = /\bwoman\b|female|gender-neutral/i.test(SPEAKERS[id].ttsPrompt), pool = vs.filter((v) => FEMALE.test(v.name) === she);
  const list = pool.length ? pool : vs; return list[hash(id) % list.length];
}

// One radio channel: priority 3 jumps the queue, interrupt cuts the current line, priority 1 chatter is dropped when busy.
export class Voice {
  q: { l: Line; sub: boolean }[] = []; cur: Line | null = null; played = new Set<string>(); duck: ((on: boolean) => void) | null = null;
  private stopCur: (() => void) | null = null; private el: HTMLDivElement; private ac: AudioContext | null = null; private hideT = 0;
  constructor() {
    this.el = document.createElement('div'); this.el.id = 'vsub'; document.body.append(this.el);
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.getVoices();
  }
  say(l: Line, sub = true, force = false) {
    if (!force && !l.repeat && l.mission !== 'game' && this.played.has(l.id)) return;
    if (l.mission !== 'game') this.played.add(l.id);
    const busy = !!this.cur || this.q.length > 0, it = { l, sub };
    if (l.interrupt) { this.q = this.q.filter((x) => x.l.priority === 3); this.q.unshift(it); this.stop(); }
    else if (l.priority === 1 && busy) return;
    else if (l.priority === 3) { const i = this.q.findIndex((x) => x.l.priority < 3); this.q.splice(i < 0 ? this.q.length : i, 0, it); }
    else { this.q.push(it); if (this.q.length > 6) this.q.splice(this.q.findIndex((x) => x.l.priority < 3), 1); }
    this.next();
  }
  has(ids: string[]) { return (!!this.cur && ids.includes(this.cur.id)) || this.q.some((x) => ids.includes(x.l.id)); }
  drop(ids: string[]) { this.q = this.q.filter((x) => !ids.includes(x.l.id)); }
  get idle() { return !this.cur && !this.q.length; }
  stop() { this.stopCur?.(); }

  private async next() {
    if (this.cur || !this.q.length) return;
    const { l, sub } = this.q.shift()!; this.cur = l;
    if (sub) this.show(l);
    this.duck?.(true); this.squelch();
    await this.speak(l);
    this.squelch(0.6); this.cur = null; this.stopCur = null;
    clearTimeout(this.hideT); this.hideT = window.setTimeout(() => this.el.classList.remove('on'), 600);
    if (!this.q.length) this.duck?.(false);
    await sleep(220); this.next();
  }
  private show(l: Line) {
    const s = SPEAKERS[l.speaker]; clearTimeout(this.hideT);
    this.el.className = `on ${l.mood}`; this.el.style.setProperty('--c', FC[s?.faction ?? 'neutral'] ?? FC.neutral);
    this.el.innerHTML = `<b>${s?.name ?? l.speaker}</b><span></span>`; (this.el.querySelector('span') as HTMLElement).textContent = l.text;
  }
  private async speak(l: Line) {
    const est = estimate(l), vol = +(localStorage.getItem('bf.vol') ?? 0.7);
    let end: Promise<unknown> = sleep(est * 1000);
    if (await hasFile(l.id)) {
      const a = new Audio(`${import.meta.env.BASE_URL}voice/${l.id}.mp3`); a.volume = Math.min(1, vol * 1.3);
      end = new Promise((r) => { a.onended = a.onerror = r; void a.play().catch(r); }); this.stopCur = () => { a.pause(); a.dispatchEvent(new Event('ended')); };
    } else if (typeof speechSynthesis !== 'undefined' && vol > 0) {
      const u = new SpeechSynthesisUtterance(l.text), s = SPEAKERS[l.speaker], v = voiceFor(l.speaker);
      if (v) u.voice = v; u.pitch = s?.pitch ?? 1; u.rate = s?.rate ?? 1; u.volume = Math.min(1, vol * 1.3);
      const spoken = new Promise((r) => { u.onend = u.onerror = r; }); speechSynthesis.speak(u);
      // Some engines never fire onend (no voices, muted tab): the word-count estimate bounds the wait.
      end = Promise.race([Promise.all([spoken, sleep(est * 500)]), sleep(est * 1400 + 1000)]);
      this.stopCur = () => speechSynthesis.cancel();
    }
    await Promise.race([end, new Promise<void>((r) => { const s = this.stopCur; this.stopCur = () => { s?.(); r(); }; })]);
  }
  // Radio squelch: a short band-passed noise burst at the start and end of each transmission.
  private squelch(g = 1) {
    try {
      const vol = +(localStorage.getItem('bf.vol') ?? 0.7); if (vol <= 0) return;
      const ac = (this.ac ??= new AudioContext()); if (ac.state !== 'running') { void ac.resume(); return; }
      const n = Math.floor(ac.sampleRate * 0.09), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const src = ac.createBufferSource(), bp = ac.createBiquadFilter(), gn = ac.createGain();
      src.buffer = b; bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 1.4; gn.gain.value = 0.18 * vol * g;
      src.connect(bp).connect(gn).connect(ac.destination); src.start();
    } catch { /* audio unavailable */ }
  }
}

let shared: Voice | null = null;
export const voice = () => (shared ??= new Voice());

// ---------- regular game voice ----------
const POOL = new Map<string, Line[]>();
for (const l of GAME_LINES) { const k = l.id.split('.').slice(2, 5).join('.'); POOL.set(k, [...(POOL.get(k) ?? []), l]); }
const GAP: Partial<Record<GameEventKey, number>> = { select: 1.2, move: 1.2, attack: 1.2, underFire: 8, baseUnderAttack: 25, unitLost: 10, powerIncoming: 8, promoted: 10, lowFunds: 60, unitReady: 4, constructionComplete: 3, pointCaptured: 6, pointLost: 6 };
const TECH = new Set(['techlab', 'radar']);

export interface VoiceSettings { game: boolean; subs: boolean }
export const voiceSettings = (campaign: boolean): VoiceSettings => ({ game: localStorage.getItem('bf.voice') !== 'off', subs: localStorage.getItem('bf.subs') ? localStorage.getItem('bf.subs') === '1' : campaign });

export function mountVoice(ctx: Ctx, campaign = !!ctx.client.mission) {
  const v = voice(), cl = ctx.client, set = voiceSettings(campaign), last = new Map<string, number>(), lastLine = new Map<string, number>(), prevId = new Map<string, string>();
  const fac = () => cl.setup[ctx.me]?.faction as FactionId;
  const say = (cls: VoiceClass, ev: GameEventKey) => {
    if (!set.game || ctx.spectate) return;
    const k = `${cls}.${ev}`, now = performance.now() / 1000; if (now - (last.get(k) ?? -1e9) < (GAP[ev] ?? 2)) return; last.set(k, now);
    const all = POOL.get(`${fac()}.${k}`) ?? []; if (!all.length) return;
    const fresh = all.filter((l) => l.id !== prevId.get(k) && now - (lastLine.get(l.id) ?? -1e9) > 25), notLast = all.filter((l) => l.id !== prevId.get(k));
    const pool = fresh.length ? fresh : notLast.length ? notLast : all, l = pool[(Math.random() * pool.length) | 0];
    prevId.set(k, l.id); lastLine.set(l.id, now); v.say(l, set.subs);
  };
  const classOf = (ids: Iterable<number>) => {
    const n = new Map<VoiceClass, number>();
    for (const id of ids) { const u = cl.unitById.get(id); if (u?.owner === ctx.me) n.set(UNIT_CLASS[u.kind as UnitKind], (n.get(UNIT_CLASS[u.kind as UnitKind]) ?? 0) + 1); }
    return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
  };
  const mine = (o: number) => o === ctx.me, hostile = (o: number) => o >= 0 && cl.players[o]?.team !== cl.players[ctx.me]?.team;
  ctx.sfx.voice = (k: string, e?: GameEvent) => {
    if (k !== 'event' || !e) { const c = classOf(ctx.sel); if (c) say(c, k as GameEventKey); return; }
    switch (e.t) {
      case 'spawn': if (mine(e.owner) && UNIT_CLASS[e.k as UnitKind] !== 'hero') say('announcer', 'unitReady'); break;
      case 'heroReady': if (mine(e.owner)) say('announcer', 'heroReady'); else if (hostile(e.owner)) say('announcer', 'enemyHeroReady'); break;
      case 'built': if (mine(e.owner)) say('announcer', e.k === 'market' ? 'marketBuilt' : TECH.has(e.k) ? 'newTech' : 'constructionComplete'); break;
      case 'upgrade': if (mine(e.owner)) say('announcer', 'upgradeComplete'); break;
      case 'heroLost': if (mine(e.owner)) say('announcer', 'heroLost'); break;
      case 'death': if (mine(e.owner) && UNIT_CLASS[e.k as UnitKind] !== 'infantry') say('announcer', 'unitLost'); break;
      case 'incoming': if (hostile(e.owner)) say('announcer', 'powerIncoming'); break;
      case 'promote': if (mine(e.owner)) say('announcer', 'promoted'); break;
    }
  };
  const hp = new Map<number, number>(), cds: Record<string, number> = {}, pts = new Map<number, boolean>(); let money = 0, baseHit = -99, t = 0;
  setInterval(() => {
    const me = cl.players[ctx.me]; if (!me || cl.paused) return; t++;
    for (const u of cl.units) if (u.owner === ctx.me) { const h = hp.get(u.id); if (h !== undefined && u.hp < h - 0.5) say(UNIT_CLASS[u.kind], 'underFire'); hp.set(u.id, u.hp); }
    if (hp.size > 800) hp.clear();
    let hit = -99; for (const b of cl.buildings) if (b.owner === ctx.me && b.lastHit > hit) hit = b.lastHit;
    if (hit > baseHit + 0.01 && cl.time - hit < 2 && t > 4) say('announcer', 'baseUnderAttack'); baseHit = hit;
    for (const [k, cd] of Object.entries(me.cd)) { if ((cds[k] ?? 0) > 0 && cd <= 0) say('announcer', 'powerReady'); cds[k] = cd; }
    if (money >= 300 && me.money < 100) say('announcer', 'lowFunds'); money = me.money;
    for (const p of cl.points) { if (p.kind === 'supply') continue; const ours = p.owner === me.team, was = pts.get(p.id); if (was !== undefined && was !== ours) say('announcer', ours ? 'pointCaptured' : 'pointLost'); pts.set(p.id, ours); }
  }, 500);
  (window as unknown as { __voice: unknown }).__voice = { v, set, say, LINE };
  return say;
}
