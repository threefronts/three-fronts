import type { GameEvent } from '../sim/world';
import type { SimClient } from '../client/client';

type Def = { files: string[]; gain: number; voices: number; retriggerMs: number; rate?: number; sub?: [gain: number, hz: number, sec: number] };
const SND = {
  rifle: { files: ['rifle_1', 'rifle_2'], gain: 0.38, voices: 12, retriggerMs: 35, sub: [0.35, 120, 0.08] },
  sniper: { files: ['sniper'], gain: 0.7, voices: 4, retriggerMs: 350, sub: [0.4, 90, 0.15] },
  cannon: { files: ['cannon'], gain: 0.8, voices: 8, retriggerMs: 60, sub: [0.7, 55, 0.5] },
  rocket: { files: ['rocket'], gain: 0.55, voices: 6, retriggerMs: 70, sub: [0.3, 70, 0.3] },
  shell: { files: ['cannon'], gain: 0.9, voices: 6, retriggerMs: 80, rate: 0.72, sub: [0.8, 45, 0.7] },
  bomb: { files: ['bomb'], gain: 0.9, voices: 2, retriggerMs: 200, sub: [0.7, 40, 0.9] },
  flak: { files: ['rifle_1', 'rifle_2'], gain: 0.45, voices: 6, retriggerMs: 60, rate: 0.55, sub: [0.3, 80, 0.12] },
  whistle: { files: ['whistle'], gain: 0.6, voices: 2, retriggerMs: 600 },
  expl_small: { files: ['expl_small_1', 'expl_small_2', 'expl_small_3'], gain: 0.6, voices: 6, retriggerMs: 40, sub: [0.4, 65, 0.3] },
  expl_large: { files: ['expl_large', 'expl_large_2'], gain: 0.9, voices: 4, retriggerMs: 120, sub: [0.8, 42, 0.8] },
  collapse: { files: ['collapse'], gain: 0.9, voices: 2, retriggerMs: 800, sub: [0.6, 38, 1.2] },
  debris: { files: ['debris_1', 'debris_2'], gain: 0.5, voices: 3, retriggerMs: 300 },
  impact: { files: ['impact_1', 'impact_2', 'impact_3', 'impact_4'], gain: 0.25, voices: 8, retriggerMs: 60 },
  ricochet: { files: ['ricochet'], gain: 0.3, voices: 4, retriggerMs: 120 },
  hammer: { files: ['hammer_1', 'hammer_2'], gain: 0.4, voices: 3, retriggerMs: 150 },
  ratchet: { files: ['ratchet'], gain: 0.3, voices: 2, retriggerMs: 400 },
  complete: { files: ['complete'], gain: 0.5, voices: 2, retriggerMs: 800 },
  ui_click: { files: ['ui_click'], gain: 0.5, voices: 2, retriggerMs: 60 },
  ui_confirm: { files: ['ui_confirm'], gain: 0.5, voices: 2, retriggerMs: 60 },
  cash: { files: ['cash'], gain: 0.4, voices: 3, retriggerMs: 250 },
  rumble: { files: ['rumble'], gain: 0.6, voices: 1, retriggerMs: 400 },
  gust: { files: ['wind'], gain: 0.9, voices: 1, retriggerMs: 3000 },
} satisfies Record<string, Def>;
type Snd = keyof typeof SND;
const LOOPS = { engine: 'engine', rotor: 'rotor', wind: 'wind' };
const FILES = [...new Set([...Object.values(SND).flatMap((s) => s.files), ...Object.values(LOOPS)])];
const MUZZLE: Partial<Record<string, Snd>> = { cannon: 'cannon', rocket: 'rocket', shell: 'shell', bomb: 'bomb', flak: 'flak' };
const R = <T,>(a: T[]) => a[(Math.random() * a.length) | 0];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export class Sfx {
  private ac: AudioContext | null = null; private bus!: GainNode; private send!: GainNode; private urban!: GainNode;
  private env?: { surface(x: number, z: number): number; buildingAt(x: number, z: number): unknown }; private out!: GainNode; private buf = new Map<string, AudioBuffer>();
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
    const verb = ac.createConvolver(); verb.buffer = this.ir(ac); verb.connect(this.bus);
    this.send = ac.createGain(); this.send.connect(verb); this.echo(this.send, 0.23, 0.3, 1600, 0.35);
    this.urban = ac.createGain(); this.urban.connect(verb); this.echo(this.urban, 0.055, 0.45, 3200, 0.5);
    this.loaded = this.load();
  }

  private async load() {
    const ac = this.ac!, base = import.meta.env.BASE_URL + 'sfx/';
    await Promise.all(FILES.map(async (n) => {
      try { const r = await fetch(`${base}${n}.mp3`); if (r.ok) this.buf.set(n, await ac.decodeAudioData(await r.arrayBuffer())); } catch {}
    }));
    this.loop(LOOPS.wind, 0.15);
    this.eng = this.loop(LOOPS.engine, 0, 9); this.rot = this.loop(LOOPS.rotor, 0, 8);
  }

  private echo(input: AudioNode, sec: number, fb: number, hz: number, out: number) {
    const ac = this.ac!, d = ac.createDelay(1), lp = ac.createBiquadFilter(), f = ac.createGain(), o = ac.createGain();
    d.delayTime.value = sec; lp.frequency.value = hz; f.gain.value = fb; o.gain.value = out;
    input.connect(d).connect(lp).connect(f).connect(d); lp.connect(o).connect(this.bus);
  }

  private acoustics(x: number, z: number) {
    const w = this.env; if (!w) return { occ: 0, urban: 0 };
    const cx = this.cam.x, cz = this.cam.z, ly = w.surface(cx, cz) + 6, sy = w.surface(x, z) + 1.5;
    let occ = 0, n = 0;
    for (let i = 1; i < 8; i++) {
      const f = i / 8, h = w.surface(cx + (x - cx) * f, cz + (z - cz) * f) - (ly + (sy - ly) * f);
      if (h > occ) occ = h;
    }
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (w.buildingAt(x + i * 5, z + j * 5)) n++;
    return { occ: Math.min(1, occ / 4), urban: Math.min(1, n / 8) };
  }

  private ir(ac: AudioContext) {
    const sr = ac.sampleRate, len = (sr * 2.6) | 0, b = ac.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0;
      for (let i = 0; i < len; i++) { lp += 0.25 * (Math.random() * 2 - 1 - lp); d[i] = i < sr * 0.02 ? 0 : lp * Math.exp((-i / sr) * 2.6); }
    }
    return b;
  }

  private loop(name: string, g: number, lowDb = 0) {
    const b = this.buf.get(name); if (!b) return undefined;
    const ac = this.ac!, src = ac.createBufferSource(), gn = ac.createGain(), shelf = ac.createBiquadFilter(), pan = ac.createStereoPanner(), s = ac.createGain();
    shelf.type = 'lowshelf'; shelf.frequency.value = 160; shelf.gain.value = lowDb; s.gain.value = 0.3;
    src.buffer = b; src.loop = true; gn.gain.value = g; src.connect(gn).connect(shelf).connect(pan).connect(this.bus); pan.connect(s).connect(this.send); src.start();
    return { src, gn, pan };
  }

  private pan(dx: number, dz: number, reach: number) {
    return clamp((dx * Math.cos(this.cam.yaw) - dz * Math.sin(this.cam.yaw)) / reach, -0.9, 0.9);
  }

  ack(what: 'select' | 'move' | 'attack' | 'build' | 'repair') {
    this.voice?.(what);
    if (what === 'select') this.cue('ui_click', 1, 1, 'ack:select', 700);
    else this.cue('ui_confirm', 1, what === 'attack' ? 0.92 : 1, 'ack:' + what, 450);
  }

  private cue(k: Snd, g = 1, rate = 1, key: string = k, gap = SND[k].retriggerMs) { this.play(k, g, rate, 0, key, gap); }

  private at(k: Snd, x: number, z: number, g = 1, rate = 1, key: string = k, gap = SND[k].retriggerMs) {
    const dx = x - this.cam.x, dz = z - this.cam.z, reach = 85 + this.cam.zoom * 1.8, d = Math.min(1, Math.hypot(dx, dz) / reach), v = (1 - d) ** 1.4;
    if (v < 0.03) return;
    this.play(k, g * v, rate, this.pan(dx, dz, reach), key, gap, { x, z, d });
  }

  private play(k: Snd, g: number, rate: number, pan: number, key: string, gap: number, pos?: { x: number; z: number; d: number }) {
    const t = performance.now(), b = this.pick(k);
    if (!b || t - (this.last[key] ?? -1e9) < gap || (this.live[k] ?? 0) >= SND[k].voices) return;
    const { occ, urban } = pos ? this.acoustics(pos.x, pos.z) : { occ: 0, urban: 0 };
    const ac = this.ac!, src = ac.createBufferSource(), vg = ac.createGain(), p = ac.createStereoPanner();
    const def: Def = SND[k], r = rate * (def.rate ?? 1) * (0.94 + Math.random() * 0.12), amp = g * (1 - 0.45 * occ) * def.gain * (0.85 + Math.random() * 0.3);
    src.buffer = b; src.playbackRate.value = r; vg.gain.value = amp; p.pan.value = pan;
    this.last[key] = t; this.live[k] = (this.live[k] ?? 0) + 1;
    src.onended = () => { this.live[k] = (this.live[k] ?? 1) - 1; };
    src.connect(vg);
    if (!pos) vg.connect(p);
    else {
      const lp = ac.createBiquadFilter(), s = ac.createGain(), u = ac.createGain(), wet = 0.25 + 0.6 * pos.d + 0.35 * occ;
      lp.frequency.value = 18000 * 0.13 ** pos.d * (1 - 0.85 * occ); s.gain.value = wet * (1 - urban); u.gain.value = wet * urban * 1.4;
      vg.connect(lp).connect(p); p.connect(s).connect(this.send); p.connect(u).connect(this.urban);
    }
    p.connect(this.bus); src.start();
    if (def.sub) {
      const [sg, hz, dur] = def.sub, o = ac.createOscillator(), og = ac.createGain(), t0 = ac.currentTime;
      o.frequency.setValueAtTime(hz * r, t0); o.frequency.exponentialRampToValueAtTime(hz * r * 0.55, t0 + dur);
      og.gain.setValueAtTime(0.0001, t0); og.gain.exponentialRampToValueAtTime(sg * amp, t0 + 0.008); og.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(og).connect(p); o.start(t0); o.stop(t0 + dur);
    }
  }

  private pick(k: Snd) { const f = SND[k].files.filter((n) => this.buf.has(n)); return f.length ? this.buf.get(R(f)) : undefined; }

  private eng?: ReturnType<Sfx['loop']>; private rot?: ReturnType<Sfx['loop']>;
  private seen = new Map<number, [number, number]>(); private ambT = 0;
  ambient(cl: SimClient, cx: number, cz: number, zoom: number) {
    this.env = cl;
    if (!this.ac || this.ac.state !== 'running') return;
    const now = performance.now(); if (now - this.ambT < 200) return; this.ambT = now;
    const reach = 50 + zoom * 1.2; let moving = 0, helis = 0, mx = 0, mz = 0, hx = 0, hz = 0;
    for (const u of cl.units) {
      if (u.garrison || Math.hypot(u.x - cx, u.z - cz) > reach) continue;
      if (u.kind === 'heli') { helis++; hx += u.x - cx; hz += u.z - cz; continue; }
      if (u.kind === 'squad' || u.kind === 'rpg' || u.kind === 'medic') continue;
      const p = this.seen.get(u.id); if (p && Math.hypot(u.x - p[0], u.z - p[1]) > 0.15) { moving++; mx += u.x - cx; mz += u.z - cz; }
      this.seen.set(u.id, [u.x, u.z]);
    }
    if (this.seen.size > 600) this.seen.clear();
    const t = this.ac.currentTime;
    if (this.eng) {
      this.eng.gn.gain.setTargetAtTime(Math.min(0.4, moving * 0.05), t, 0.4); this.eng.src.playbackRate.setTargetAtTime(0.65 + Math.min(moving, 8) * 0.04, t, 0.5);
      if (moving) this.eng.pan.pan.setTargetAtTime(this.pan(mx / moving, mz / moving, reach), t, 0.3);
    }
    if (this.rot) {
      this.rot.gn.gain.setTargetAtTime(Math.min(0.35, helis * 0.12), t, 0.3);
      if (helis) this.rot.pan.pan.setTargetAtTime(this.pan(hx / helis, hz / helis, reach), t, 0.3);
    }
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
        case 'captured': if (e.team === team) this.cue('complete', 1, 0.9, 'captured', 6000); break;
        case 'incoming': if (!myTeam(e.owner)) this.at('whistle', e.x, e.z); break;
        case 'cash': if (myTeam(e.owner)) this.at('cash', e.x, e.z); break;
        case 'tunnel': this.at('rumble', e.x, e.z, 0.6, 1, 'tunnel', 250); break;
        case 'board': case 'unload': this.at('ratchet', e.x, e.z, 0.5, 0.8, 'board', 400); break;
        case 'heal': if (myTeam(e.owner)) this.at('complete', e.x, e.z, 0.2, 1.7, 'heal', 2500); break;
        case 'promote': if (e.owner === me) this.cue('complete', 1, 1.25, 'promote', 5000); break;
        case 'upgrade': if (e.owner === me) this.cue('complete', 1, 1.15, 'upgrade', 2000); break;
        case 'heroReady': if (e.owner === me) this.cue('complete', 1, 0.8, 'hero', 3000); break;
        case 'heroLost': this.at('expl_large', e.x, e.z); break;
        case 'repair': this.at('ratchet', e.x, e.z, 1, 1.3); this.at('complete', e.x, e.z, 0.6, 1.4); break;
        case 'frenzy': this.at('rumble', e.x, e.z, 0.8, 1.3); break;
        case 'reveal': if (myTeam(e.owner)) this.cue('ui_confirm', 1, 0.8, 'reveal', 1000); break;
        case 'bomber': this.at('rumble', (e.x0 + e.x1) / 2, (e.z0 + e.z1) / 2, 1, 0.7, 'bomber', 1500); break;
        case 'storm': this.at('gust', e.x, e.z, 1.2, 1.15); break;
        case 'smoke': this.at('gust', e.x, e.z, 0.8, 0.8); break;
        case 'rankUp': if (e.owner === me) this.cue('ui_confirm', 1, 1.2, 'rankUp', 1000); break;
        case 'flare': this.at('rocket', e.x, e.z, 0.6, 1.5, 'flare', 500); break;
        case 'ambush': this.at('rifle', e.x, e.z, 1.2, 0.9, 'ambush', 200); this.at('expl_small', e.x, e.z, 0.7); break;
        case 'pack': case 'unpack': case 'salvaged': case 'recovered': this.at('ratchet', e.x, e.z, 0.8, 0.9, e.t, 400); break;
        case 'bolt': this.at('hammer', e.x, e.z, 0.9, 1.1); break;
        case 'requisition': if (e.owner === me) this.cue('cash', 1, 0.9, 'requisition', 5000); break;
        case 'surge': if (e.owner === me) this.cue('rumble', 0.7, 1.3, 'surge', 5000); break;
      }
    }
  }
}
