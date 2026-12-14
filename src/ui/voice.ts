import type { GameEvent } from '../sim/world';
import type { UnitKind } from '../sim/config';
import type { Ctx } from './ctx';
import { GAME_LINES, SPEAKERS, UNIT_CLASS, type FactionId, type GameEventKey, type Line, type SpeakerId, type VoiceClass } from '../audio/voiceLines';

export const LINE = new Map(GAME_LINES.map((l) => [l.id, l]));
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7) >>> 0;
const estimate = (l: Line) => 0.6 + l.text.split(/\s+/).length / (2.5 * (SPEAKERS[l.speaker]?.rate ?? 1));

const missingTakes = new Set<string>();
const FEMALE = /female|samantha|victoria|karen|moira|tessa|fiona|zira|susan|allison|ava|serena|kate|veena|jenny|aria|libby|sonia|natasha/i;
function voiceFor(id: SpeakerId) {
  const vs = typeof speechSynthesis === 'undefined' ? [] : speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en')); if (!vs.length) return undefined;
  const she = /\bwoman\b|female|gender-neutral/i.test(SPEAKERS[id].ttsPrompt), pool = vs.filter((v) => FEMALE.test(v.name) === she);
  const list = pool.length ? pool : vs; return list[hash(id) % list.length];
}

export class Voice {
  q: Line[] = []; cur: Line | null = null; duck: ((on: boolean) => void) | null = null;
  private stopCur: (() => void) | null = null; private ac: AudioContext | null = null;
  constructor() {
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.getVoices();
  }
  say(l: Line) {
    const busy = !!this.cur || this.q.length > 0;
    if (l.priority === 1 && busy) return;
    if (l.priority === 3) { const i = this.q.findIndex((x) => x.priority < 3); this.q.splice(i < 0 ? this.q.length : i, 0, l); }
    else { this.q.push(l); if (this.q.length > 6) this.q.splice(this.q.findIndex((x) => x.priority < 3), 1); }
    this.next();
  }
  stop() { this.stopCur?.(); }

  private async next() {
    if (this.cur || !this.q.length) return;
    const l = this.q.shift()!; this.cur = l;
    this.duck?.(true); this.radioSquelch();
    await this.speak(l);
    this.radioSquelch(0.6); this.cur = null; this.stopCur = null;
    if (!this.q.length) this.duck?.(false);
    await sleep(180); this.next();
  }
  private async speak(l: Line) {
    const est = estimate(l), vol = +(localStorage.getItem('bf.vol') ?? 0.7);
    if (vol <= 0) return;
    if (!missingTakes.has(l.id)) {
      const outcome = await this.playRecorded(l, vol);
      if (outcome !== 'missing') return;
      missingTakes.add(l.id);
    }
    if (typeof speechSynthesis !== 'undefined') {
      const u = new SpeechSynthesisUtterance(l.text), s = SPEAKERS[l.speaker], v = voiceFor(l.speaker);
      if (v) u.voice = v; u.pitch = s?.pitch ?? 1; u.rate = s?.rate ?? 1; u.volume = Math.min(1, vol * 1.3);
      const spoken = new Promise((r) => { u.onend = u.onerror = r; }); speechSynthesis.speak(u);
      const end = Promise.race([Promise.all([spoken, sleep(est * 500)]), sleep(est * 1400 + 1000)]);
      await Promise.race([end, new Promise<void>((r) => { this.stopCur = () => { speechSynthesis.cancel(); r(); }; })]);
    }
  }
  private playRecorded(l: Line, vol: number): Promise<'done' | 'stopped' | 'missing'> {
    return new Promise((resolve) => {
      const a = new Audio(`${import.meta.env.BASE_URL}voice/${l.id}.mp3`);
      a.volume = Math.min(1, vol * 1.3);
      let settled = false;
      const finish = (status: 'done' | 'stopped' | 'missing') => {
        if (settled) return;
        settled = true;
        a.onended = a.onerror = null;
        if (status === 'stopped') { a.pause(); a.removeAttribute('src'); a.load(); }
        resolve(status);
      };
      a.onended = () => finish('done');
      a.onerror = () => finish('missing');
      this.stopCur = () => finish('stopped');
      void a.play().catch((err: unknown) => {
        const name = err instanceof Error ? err.name : '';
        finish(name === 'NotAllowedError' ? 'done' : 'missing');
      });
    });
  }
  private radioSquelch(g = 1) {
    try {
      const vol = +(localStorage.getItem('bf.vol') ?? 0.7); if (vol <= 0) return;
      const ac = (this.ac ??= new AudioContext()); if (ac.state !== 'running') { void ac.resume(); return; }
      const n = Math.floor(ac.sampleRate * 0.08), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const src = ac.createBufferSource(), bp = ac.createBiquadFilter(), gn = ac.createGain();
      src.buffer = b; bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 1.6; gn.gain.value = 0.16 * vol * g;
      src.connect(bp).connect(gn).connect(ac.destination); src.start();
    } catch {}
  }
}

let shared: Voice | null = null;
export const voice = () => (shared ??= new Voice());

const POOL = new Map<string, Line[]>();
for (const l of GAME_LINES) { const k = l.id.split('.').slice(2, 5).join('.'); POOL.set(k, [...(POOL.get(k) ?? []), l]); }
const GAP: Partial<Record<GameEventKey, number>> = { select: 1.2, move: 1.2, attack: 1.2, build: 1.2, repair: 1.2, underFire: 8, baseUnderAttack: 25, unitLost: 10, powerIncoming: 8, promoted: 10, lowFunds: 60, unitReady: 4, constructionComplete: 3, pointCaptured: 6, pointLost: 6 };
const TECH = new Set(['techlab', 'radar']);

export interface VoiceSettings { game: boolean }
export const voiceSettings = (): VoiceSettings => ({ game: localStorage.getItem('bf.voice') !== 'off' });

export function mountVoice(ctx: Ctx) {
  const v = voice(), cl = ctx.client, set = voiceSettings(), last = new Map<string, number>(), lastLine = new Map<string, number>(), prevId = new Map<string, string>();
  v.duck = (on) => ctx.sfx.duck?.(on ? 0.55 : 1);
  const fac = () => cl.setup[ctx.me]?.faction as FactionId;
  const say = (cls: VoiceClass, ev: GameEventKey) => {
    if (!set.game || ctx.spectate) return;
    const k = `${cls}.${ev}`, now = performance.now() / 1000; if (now - (last.get(k) ?? -1e9) < (GAP[ev] ?? 2)) return; last.set(k, now);
    const all = POOL.get(`${fac()}.${k}`) ?? []; if (!all.length) return;
    const fresh = all.filter((l) => l.id !== prevId.get(k) && now - (lastLine.get(l.id) ?? -1e9) > 25), notLast = all.filter((l) => l.id !== prevId.get(k));
    const pool = fresh.length ? fresh : notLast.length ? notLast : all, l = pool[(Math.random() * pool.length) | 0];
    prevId.set(k, l.id); lastLine.set(l.id, now); v.say(l);
  };
  const classOf = (ids: Iterable<number>) => {
    const n = new Map<VoiceClass, number>();
    for (const id of ids) { const u = cl.unitById.get(id); if (u?.owner === ctx.me) n.set(UNIT_CLASS[u.kind as UnitKind], (n.get(UNIT_CLASS[u.kind as UnitKind]) ?? 0) + 1); }
    return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
  };
  const mine = (o: number) => o === ctx.me, hostile = (o: number) => o >= 0 && cl.players[o]?.team !== cl.players[ctx.me]?.team;
  ctx.sfx.voice = (k: string, e?: GameEvent) => {
    if (k !== 'event' || !e) {
      if (k === 'build' || k === 'repair') { say('builder', k); return; }
      const c = classOf(ctx.sel); if (c) say(c, k as GameEventKey); return;
    }
    switch (e.t) {
      case 'spawn': if (mine(e.owner) && UNIT_CLASS[e.k as UnitKind] !== 'hero') say('announcer', 'unitReady'); break;
      case 'heroReady': if (mine(e.owner)) say('announcer', 'heroReady'); else if (hostile(e.owner)) say('announcer', 'enemyHeroReady'); break;
      case 'built': if (mine(e.owner)) say('announcer', e.k === 'market' ? 'marketBuilt' : TECH.has(e.k) ? 'newTech' : 'constructionComplete'); break;
      case 'repair': if (mine(e.owner)) say('builder', 'repair'); break;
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
