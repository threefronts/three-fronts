import * as THREE from 'three';
import { SimClient } from '../client/client';
import { Stage } from '../render/stage';
import { WorldView } from '../render/worldView';
import { Fx } from '../render/fx';
import { loadBalance } from '../debug/panel';
import { attractSetup, layout } from './session';
import { Director } from './director';
import { onQuality, storedQuality } from './settings';
import { Weather } from '../render/weather';

const ROUND_SIM_S = 240, FAST_FORWARD_S = 60, END_HOLD_MS = 5000, FADE_MS = 1400;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Drops everything the previous round put into the scene (meshes, geometry, materials); lights and the sun target stay.
function clearScene(stage: Stage) {
  const keep = new Set<THREE.Object3D>([stage.sun, stage.sun.target, stage.hemi]);
  for (const o of [...stage.scene.children]) {
    if (keep.has(o)) continue;
    stage.scene.remove(o);
    o.traverse((n) => { const m = n as THREE.Mesh; m.geometry?.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x?.dispose()); });
  }
}

// AI-vs-AI battle rendered behind the title and lobby. No HUD, no audio, no fog. Rounds loop with a fade.
type Progress = (p: number, s: string) => void;
// Resolves once the first backdrop round is built and compiled; rounds after that loop on their own.
export function startAttract(canvas: HTMLCanvasElement, prog: Progress = () => {}): Promise<void> {
  const stage = new Stage(canvas), gl = canvas;
  stage.setQuality(storedQuality() ?? 'medium'); onQuality((q) => stage.setQuality(q));
  gl.classList.add('fade');
  let cl!: SimClient, view!: WorldView, fx!: Fx, weather!: Weather, dir!: Director, ffwd = true, gy = 0, busy = true, endAt = 0;

  const round = async (report: Progress = () => {}) => {
    busy = true; const menu = attractSetup(), l = layout(menu);
    report(0.05, 'Generating terrain and cities…');
    cl = new SimClient(); const first = new Promise<void>((r) => (cl.onSnap = r));
    cl.send({ c: 'init', specs: l.specs, seed: menu.seed, cfg: loadBalance(), ai: l.ai, map: menu.map });
    await cl.ready; report(0.35, 'Deploying forces…'); await first; cl.onSnap = null;
    cl.send({ c: 'speed', v: 3 }); ffwd = true; endAt = 0;
    report(0.6, 'Building the battlefield…');
    view = new WorldView(stage, cl); fx = new Fx(stage, cl); weather = new Weather(stage, cl, menu.weather); dir = new Director(stage);
    report(0.85, 'Compiling shaders…'); stage.renderer.compile(stage.scene, stage.camera);
    busy = false; gl.classList.remove('fade'); report(1, 'Ready');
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
    cl.interpolate(t); dir.update(dt, cl);
    gy += (cl.terrain.heightAt(stage.target.x, stage.target.z) - gy) * Math.min(1, dt * 4);
    stage.updateCamera(dt, gy); view.update(t, dt); weather.update(cl.time, dt); fx.update(dt); stage.render(raw, t);
    if (ffwd && cl.time > FAST_FORWARD_S) { ffwd = false; cl.send({ c: 'speed', v: 1 }); }
    if (!endAt && (cl.winner !== -2 || cl.time > ROUND_SIM_S)) endAt = t;
    if (endAt && t - endAt > END_HOLD_MS) void restart();
  };
  requestAnimationFrame(frame);
  return round(prog);
}
