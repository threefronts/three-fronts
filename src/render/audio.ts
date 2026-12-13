import type { GameEvent } from '../sim/world';
import type { SimClient } from '../client/client';

const SND = {
  rifle: { files: ['rifle_1', 'rifle_2'], gain: 0.38, voices: 12, retriggerMs: 35 },
  sniper: { files: ['sniper'], gain: 0.7, voices: 4, retriggerMs: 350 },
  cannon: { files: ['cannon'], gain: 0.8, voices: 8, retriggerMs: 60 },
  rocket: { files: ['rocket'], gain: 0.55, voices: 6, retriggerMs: 70 },
  shell: { files: ['shell'], gain: 0.8, voices: 6, retriggerMs: 80 },
  bomb: { files: ['bomb'], gain: 0.9, voices: 2, retriggerMs: 200 },
  flak: { files: ['flak_1', 'flak_2'], gain: 0.35, voices: 6, retriggerMs: 60 },
  whistle: { files: ['whistle'], gain: 0.8, voices: 2, retriggerMs: 600 },
  expl_small: { files: ['expl_small_1', 'expl_small_2', 'expl_small_3'], gain: 0.6, voices: 6, retriggerMs: 40 },
  expl_large: { files: ['expl_large', 'expl_large_2', 'expl_large_3'], gain: 0.9, voices: 4, retriggerMs: 120 },
  collapse: { files: ['collapse'], gain: 0.9, voices: 2, retriggerMs: 800 },
  debris: { files: ['debris_1', 'debris_2'], gain: 0.5, voices: 3, retriggerMs: 300 },
  impact: { files: ['impact_1', 'impact_2', 'impact_3', 'impact_4'], gain: 0.25, voices: 8, retriggerMs: 60 },
  ricochet: { files: ['ricochet'], gain: 0.3, voices: 4, retriggerMs: 120 },
  hammer: { files: ['hammer_1', 'hammer_2'], gain: 0.4, voices: 3, retriggerMs: 150 },
  ratchet: { files: ['ratchet'], gain: 0.3, voices: 2, retriggerMs: 400 },
  complete: { files: ['complete'], gain: 0.5, voices: 2, retriggerMs: 800 },
  ui_click: { files: ['ui_click'], gain: 0.5, voices: 2, retriggerMs: 60 },
  ui_confirm: { files: ['ui_confirm'], gain: 0.5, voices: 2, retriggerMs: 60 },
  ui_error: { files: ['ui_error'], gain: 0.5, voices: 1, retriggerMs: 300 },
  alert: { files: ['alert'], gain: 0.7, voices: 1, retriggerMs: 1000 },
  cash: { files: ['cash'], gain: 0.4, voices: 3, retriggerMs: 250 },
  rumble: { files: ['rumble'], gain: 0.6, voices: 1, retriggerMs: 400 },
  gust: { files: ['wind'], gain: 0.9, voices: 1, retriggerMs: 3000 },
} satisfies Record<string, { files: string[]; gain: number; voices: number; retriggerMs: number }>;
type Snd = keyof typeof SND;
const LOOPS = { engine: 'engine', rotor: 'rotor', wind: 'wind' };
const FILES = [...new Set([...Object.values(SND).flatMap((s) => s.files), ...Object.values(LOOPS)])];
const MUZZLE: Partial<Record<string, Snd>> = { cannon: 'cannon', rocket: 'rocket', shell: 'shell', bomb: 'bomb', flak: 'flak' };
const R = <T,>(a: T[]) => a[(Math.random() * a.length) | 0];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export class Sfx {
  private ac: AudioContext | null = null; private bus!: GainNode; private out!: GainNode; private buf = new Map<string, AudioBuffer>();
  private live: Partial<Record<Snd, number>> = {}; private last: Record<string, number> = {};
  private cam = { x: 0, z: 0, zoom: 70, yaw: Math.PI / 4 };
  private loaded: Promise<void> = Promise.resolve();
  get ready() { return this.loaded; }
  volume = +(localStorage.getItem('bf.vol') ?? 0.7);
  voice: ((k: string, e?: GameEvent) => void) | null = null;

  constructor() {
    this.init();
    const start = () => { if (this.ac) { void this.ac.resume(); return; } this.init(); };
    addEventListener('pointerdown', start); addEventListener('keydown', start);
  }

  private init() {
    const ac = this.ac = new AudioContext(), comp = ac.createDynamicsCompressor();
    comp.threshold.value = -12; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.25;
    this.out = ac.createGain(); this.out.gain.value = this.volume; this.bus = ac.createGain();
    this.bus.connect(comp).connect(this.out).connect(ac.destination);
    this.loaded = this.load();
  }

  private async load() {
    const ac = this.ac!, base = import.meta.env.BASE_URL + 'sfx/';
    await Promise.all(FILES.map(async (n) => {
      try { const r = await fetch(`${base}${n}.mp3`); if (r.ok) this.buf.set(n, await ac.decodeAudioData(await r.arrayBuffer())); } catch {}
    }));
    this.loop(LOOPS.wind, 0.15);
    this.eng = this.loop(LOOPS.engine, 0); this.rot = this.loop(LOOPS.rotor, 0);
  }

  private loop(name: string, g: number) {
    const b = this.buf.get(name); if (!b) return undefined;
    const src = this.ac!.createBufferSource(), gn = this.ac!.createGain();
    src.buffer = b; src.loop = true; gn.gain.value = g; src.connect(gn).connect(this.bus); src.start();
    return { src, gn };
  }

  ack(what: 'select' | 'move' | 'attack') {
    this.voice?.(what);
    if (what === 'select') this.cue('ui_click', 1, 1, 'ack:select', 700);
    else this.cue('ui_confirm', 1, what === 'attack' ? 0.92 : 1, 'ack:' + what, 450);
  }

  private cue(k: Snd, g = 1, rate = 1, key: string = k, gap = SND[k].retriggerMs) { this.play(k, g, rate, 0, key, gap); }

  private at(k: Snd, x: number, z: number, g = 1, rate = 1, key: string = k, gap = SND[k].retriggerMs) {
    const dx = x - this.cam.x, dz = z - this.cam.z, reach = 85 + this.cam.zoom * 1.8, v = Math.max(0, 1 - Math.hypot(dx, dz) / reach) ** 1.4;
    if (v < 0.03) return;
    const pan = clamp((dx * Math.cos(this.cam.yaw) - dz * Math.sin(this.cam.yaw)) / reach, -0.9, 0.9);
    this.play(k, g * v, rate, pan, key, gap);
  }

  private play(k: Snd, g: number, rate: number, pan: number, key: string, gap: number) {
    const t = performance.now(), b = this.pick(k);
    if (!b || t - (this.last[key] ?? -1e9) < gap || (this.live[k] ?? 0) >= SND[k].voices) return;
    const ac = this.ac!, src = ac.createBufferSource(), vg = ac.createGain(), p = ac.createStereoPanner();
    src.buffer = b; src.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
    vg.gain.value = g * SND[k].gain * (0.85 + Math.random() * 0.3); p.pan.value = pan;
    this.last[key] = t; this.live[k] = (this.live[k] ?? 0) + 1;
    src.onended = () => { this.live[k] = (this.live[k] ?? 1) - 1; };
    src.connect(vg).connect(p).connect(this.bus); src.start();
  }

  private pick(k: Snd) { const f = SND[k].files.filter((n) => this.buf.has(n)); return f.length ? this.buf.get(R(f)) : undefined; }

  private eng?: { src: AudioBufferSourceNode; gn: GainNode }; private rot?: { src: AudioBufferSourceNode; gn: GainNode };
  private seen = new Map<number, [number, number]>(); private ambT = 0; private baseHit = -99;
  ambient(cl: SimClient, me: number, cx: number, cz: number, zoom: number) {
    if (!this.ac || this.ac.state !== 'running') return;
    const now = performance.now(); if (now - this.ambT < 200) return; this.ambT = now;
    const reach = 50 + zoom * 1.2; let moving = 0, helis = 0;
    for (const u of cl.units) {
      if (u.garrison || Math.hypot(u.x - cx, u.z - cz) > reach) continue;
      if (u.kind === 'heli') { helis++; continue; }
      if (u.kind === 'squad' || u.kind === 'rpg' || u.kind === 'medic') continue;
      const p = this.seen.get(u.id); if (p && Math.hypot(u.x - p[0], u.z - p[1]) > 0.15) moving++;
      this.seen.set(u.id, [u.x, u.z]);
    }
    if (this.seen.size > 600) this.seen.clear();
    const t = this.ac.currentTime;
    if (this.eng) { this.eng.gn.gain.setTargetAtTime(Math.min(0.35, moving * 0.04), t, 0.4); this.eng.src.playbackRate.setTargetAtTime(0.8 + Math.min(moving, 8) * 0.05, t, 0.5); }
    if (this.rot) this.rot.gn.gain.setTargetAtTime(Math.min(0.25, helis * 0.08), t, 0.3);
    let hit = -99; for (const b of cl.buildings) if (b.owner === me && b.lastHit > hit) hit = b.lastHit;
    if (hit > this.baseHit + 0.01 && cl.time - hit < 2) this.cue('alert', 1, 1, 'base', 25000);
    this.baseHit = hit;
  }

  duck(k: number) { if (this.ac) this.bus.gain.setTargetAtTime(k, this.ac.currentTime, 0.12); }
  setVolume(v: number) { this.volume = v; localStorage.setItem('bf.vol', String(v)); if (this.ac) this.out.gain.value = v; }

  handle(events: GameEvent[], cx: number, cz: number, zoom: number, myTeam: (owner: number) => boolean, me = 0, team = -1, yaw = Math.PI / 4) {
    if (this.voice) for (const e of events) this.voice('event', e);
    if (!this.ac || this.ac.state !== 'running' || this.volume <= 0) return;
    this.cam = { x: cx, z: cz, zoom, yaw };
    for (const e of events) {
      switch (e.t) {
        case 'tracer': {
          this.at(e.k === 'sniper' ? 'sniper' : 'rifle', e.x0, e.z0, 0.85);
          const r = Math.random(); if (r < 0.2) this.at('impact', e.x1, e.z1, 0.7); else if (r < 0.23) this.at('ricochet', e.x1, e.z1, 0.8);
          break;
        }
        case 'muzzle': {
          const k = e.w === 'rifle' ? (e.k === 'sniper' ? 'sniper' : 'rifle') : MUZZLE[e.w];
          if (k) this.at(k, e.x, e.z);
          break;
        }
        case 'expl': this.at(e.r >= 5 ? 'expl_large' : 'expl_small', e.x, e.z, 1, e.r >= 5 ? 0.9 : 1.1); break;
        case 'collapse': this.at('collapse', e.x, e.z); this.at('debris', e.x, e.z, 0.8, 0.9); break;
        case 'built': if (myTeam(e.owner)) this.cue('complete', 1, 1, 'built', 600); break;
        case 'construct': if (myTeam(e.owner)) this.at('hammer', e.x, e.z); break;
        case 'spawn': this.at('ratchet', e.x, e.z, 0.8); if (e.owner === me) this.cue('ui_confirm', 1, 1, 'ready', 4000); break;
        case 'death': if (e.owner === me && e.k !== 'squad' && e.k !== 'rpg') this.cue('ui_error', 1, 1, 'lost', 8000); break;
        case 'captured':
          if (e.team === team) this.cue('complete', 1, 0.9, 'captured', 6000);
          else this.cue('alert', 1, 1.2, 'captured', 6000);
          break;
        case 'incoming': if (!myTeam(e.owner)) { this.at('whistle', e.x, e.z); this.cue('alert', 1, 1, 'incoming', 8000); } break;
        case 'cash': if (myTeam(e.owner)) this.at('cash', e.x, e.z); break;
        case 'tunnel': this.at('rumble', e.x, e.z, 0.6, 1, 'tunnel', 250); break;
        case 'board': case 'unload': this.at('ratchet', e.x, e.z, 0.5, 0.8, 'board', 400); break;
        case 'heal': if (myTeam(e.owner)) this.at('complete', e.x, e.z, 0.2, 1.7, 'heal', 2500); break;
        case 'promote': if (e.owner === me) this.cue('complete', 1, 1.25, 'promote', 5000); break;
        case 'defeat': this.cue('alert', 1, 0.6, 'defeat', 0); break;
        case 'upgrade': if (e.owner === me) this.cue('complete', 1, 1.15, 'upgrade', 2000); break;
        case 'heroReady': if (e.owner === me) this.cue('complete', 1, 0.8, 'hero', 3000); else this.cue('alert', 0.8, 0.9, 'hero', 3000); break;
        case 'heroLost': this.at('expl_large', e.x, e.z); if (e.owner === me) this.cue('alert', 1, 0.7, 'heroLost', 3000); break;
        case 'repair': this.at('ratchet', e.x, e.z, 1, 1.3); this.at('complete', e.x, e.z, 0.6, 1.4); break;
        case 'frenzy': this.at('rumble', e.x, e.z, 0.8, 1.3); break;
        case 'reveal': if (myTeam(e.owner)) this.cue('ui_confirm', 1, 0.8, 'reveal', 1000); break;
        case 'bomber': this.at('rumble', (e.x0 + e.x1) / 2, (e.z0 + e.z1) / 2, 1, 0.7, 'bomber', 1500); break;
        case 'storm': this.at('gust', e.x, e.z, 1.2, 1.15); break;
        case 'flare': this.at('rocket', e.x, e.z, 0.6, 1.5, 'flare', 500); break;
        case 'ambush': this.at('rifle', e.x, e.z, 1.2, 0.9, 'ambush', 200); this.at('expl_small', e.x, e.z, 0.7); if (!myTeam(e.owner)) this.cue('alert', 1, 1.1, 'ambush', 6000); break;
        case 'pack': case 'unpack': case 'salvaged': case 'recovered': this.at('ratchet', e.x, e.z, 0.8, 0.9, e.t, 400); break;
        case 'unpackFail': if (e.owner === me) this.cue('ui_error', 0.6, 1.2, 'unpackFail', 1000); break;
        case 'bolt': this.at('hammer', e.x, e.z, 0.9, 1.1); break;
        case 'requisition': if (e.owner === me) this.cue('cash', 1, 0.9, 'requisition', 5000); break;
        case 'surge': if (e.owner === me) this.cue('rumble', 0.7, 1.3, 'surge', 5000); break;
      }
    }
  }
}
