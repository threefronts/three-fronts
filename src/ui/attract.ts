import * as THREE from 'three';
import { SimClient } from '../client/client';
import { Stage } from '../render/stage';
import { WorldView } from '../render/worldView';
import { Fx } from '../render/fx';
import { loadBalance } from '../debug/panel';
import { attractSetup, layout } from './session';
import { Cinematic, playIntro } from './cinematic';
import { gfx, onQuality, storedQuality } from './settings';
import { afterFrames } from './curtain';
import { SHOWCASE, SHOWCASE_INTRO_S, SHOWCASE_PLACES, SHOWCASE_SHOTS } from '../campaign/showcase';

const ROUND_SIM_S = 300, END_HOLD_MS = 5000, FADE_MS = 1400, WARMUP_FRAMES = 6;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function clearScene(stage: Stage) {
  const keep = new Set<THREE.Object3D>([stage.sun, stage.sun.target, stage.hemi]);
  for (const o of [...stage.scene.children]) {
    if (keep.has(o)) continue;
    stage.scene.remove(o);
    o.traverse((n) => { const m = n as THREE.Mesh; m.geometry?.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x?.dispose()); });
  }
}

type Progress = (p: number, s: string) => void;
export interface Attract { ready: Promise<void>; play(): void; intro(): Promise<void> }

export function startAttract(canvas: HTMLCanvasElement, prog: Progress = () => {}): Attract {
  const stage = new Stage(canvas, gfx), gl = canvas;
  stage.setQuality(storedQuality() ?? 'medium'); onQuality((q) => stage.setQuality(q));
  let cl!: SimClient, view!: WorldView, fx!: Fx, cine!: Cinematic, gy = 0, busy = true, endAt = 0;

  const round = async (report: Progress = () => {}, held = false) => {
    busy = true; const menu = attractSetup(), l = layout(menu);
    report(0.05, 'Generating terrain and cities…');
    cl = new SimClient(); const first = new Promise<void>((r) => (cl.onSnap = r));
    cl.send({ c: 'init', specs: l.specs, seed: menu.seed, cfg: loadBalance(), ai: [], map: menu.map, mission: SHOWCASE.id });
    if (held) cl.send({ c: 'pause', v: true });
    await cl.ready; report(0.35, 'Deploying forces…'); await first; cl.onSnap = null;
    endAt = 0;
    report(0.6, 'Building the battlefield…');
    view = new WorldView(stage, cl); fx = new Fx(stage, cl); cine = new Cinematic(stage, SHOWCASE_SHOTS, { places: SHOWCASE_PLACES, size: cl.size });
    report(0.85, 'Compiling shaders…'); stage.renderer.compile(stage.scene, stage.camera);
    busy = false; gl.classList.remove('fade');
    await afterFrames(WARMUP_FRAMES); report(1, 'Ready');
  };

  const restart = async () => {
    busy = true; gl.classList.add('fade');
    try { await wait(FADE_MS); cl.worker.terminate(); clearScene(stage); await round(); }
    catch (e) { console.error('attract restart failed', e); }
    finally { busy = false; gl.classList.remove('fade'); }
  };

  let last = performance.now();
  const frame = (t: number) => {
    requestAnimationFrame(frame);
    const raw = t - last, dt = Math.min(0.1, raw / 1000); last = t;
    if (busy) return;
    cl.interpolate(t); cine.update(dt, cl);
    gy += (cl.terrain.heightAt(stage.target.x, stage.target.z) - gy) * Math.min(1, dt * 4);
    stage.updateCamera(dt, gy); view.update(t, dt); fx.update(dt); stage.render(raw, t);
    if (!endAt && (cl.winner !== -2 || cl.time > ROUND_SIM_S)) endAt = t;
    if (endAt && t - endAt > END_HOLD_MS) void restart();
  };
  requestAnimationFrame(frame);
  return {
    ready: round(prog, true),
    play: () => cl.send({ c: 'pause', v: false }),
    intro: () => playIntro(() => cine, SHOWCASE_INTRO_S),
  };
}
