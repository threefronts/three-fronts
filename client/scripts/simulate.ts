import { installAI } from '../src/ai/brain';
import { cloneBalance, type Difficulty } from '../src/sim/config';
import { World } from '../src/sim/world';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const ds = arg('ai', 'hard,easy').split(',') as Difficulty[];
const games = +arg('games', '5'), maxT = +arg('max', '1500'), mode = arg('mode', '1v1'), mapId = arg('map', 'valley');
const teams = mode === '2v2' ? [0, 1, 0, 1] : ds.map((_, i) => i);

export function runGame(seed: number, diffs: Difficulty[], teamIds: number[], maxTime = maxT, cfg = cloneBalance(), map = mapId) {
  const w = new World(diffs.map((_, i) => ({ name: `P${i}`, human: false, team: teamIds[i] })), seed, cfg, map);
  w.emitFx = false;
  installAI(w, diffs.map((diff, pid) => ({ pid, diff })));
  const dt = 1 / 30; let wallMs = 0;
  while (w.time < maxTime && w.winner === -2) { const t0 = performance.now(); w.step(dt); wallMs += performance.now() - t0; }
  return { w, wallMs, ticks: w.tickN };
}

if (process.argv[1]?.includes('simulate')) {
  const wins: Record<string, number> = {};
  for (let g = 0; g < games; g++) {
    const { w, wallMs, ticks } = runGame(g + 1, ds.slice(0, teams.length), teams);
    const win = w.winner >= 0 ? `team${w.winner}(${w.players.filter((p) => p.team === w.winner).map((p) => ds[p.id]).join('+')})` : 'draw/timeout';
    wins[win] = (wins[win] ?? 0) + 1;
    const pl = w.players.map((p) => `${ds[p.id]}:$${Math.round(p.spent)} k${p.kills}/l${p.lost}`).join(' ');
    console.log(`game ${g + 1} seed ${g + 1}: ${win} @${w.time.toFixed(0)}s units=${w.units.length} blds=${w.buildings.filter((b) => !b.collapsed).length} | ${pl} | ${(wallMs / ticks).toFixed(3)}ms/tick`);
  }
  console.log('results', wins);
}
