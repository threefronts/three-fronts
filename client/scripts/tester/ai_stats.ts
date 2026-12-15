import { FACTIONS } from '../../src/sim/factions';
import { HERO, cloneBalance, type Difficulty } from '../../src/sim/config';
import { World } from '../../src/sim/world';

const { installAI } = await import(process.env.BRAIN ?? '../../src/ai/brain');
const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const ds = arg('ai', 'hard,medium').split(',') as Difficulty[], games = +arg('games', '6'), maxT = +arg('max', '1500'), map = arg('map', 'valley'), fac = arg('fac', 'rot'), seed0 = +arg('seed', '1');
const teams = arg('mode', 'ffa') === '2v2' ? [0, 1, 0, 1] : ds.map((_, i) => i);
const F = FACTIONS.map((f) => f.id), agg: Record<string, Record<string, number>> = {}, wins: Record<string, number> = {}, lens: number[] = [];
const add = (k: string, f: string, v: number) => { const a = (agg[k] ??= {}); a[f] = (a[f] ?? 0) + v; };
for (let g = 0; g < games; g++) {
  const seed = seed0 + g, facs = ds.map((_, i) => fac === 'rot' ? F[(g + i) % 3] : fac.split(',')[i] ?? F[i % 3]);
  const w = new World(ds.map((_, i) => ({ name: `P${i}`, human: false, team: teams[i], faction: facs[i] })), seed, cloneBalance(), map); w.emitFx = false;
  const ev: Record<string, number>[] = ds.map(() => ({}));
  const st = w.usePower.bind(w); w.usePower = (pid, k, ...r) => { const ok = st(pid, k, ...r); if (ok) ev[pid][k] = (ev[pid][k] ?? 0) + 1; return ok; };
  const td = w.toggleDeploy.bind(w); w.toggleDeploy = (us) => { if (us.length) ev[us[0].owner].deploy = (ev[us[0].owner].deploy ?? 0) + us.length; td(us); };
  installAI(w, ds.map((diff, pid) => ({ pid, diff })));
  const t0 = performance.now(), mk = new Set<number>(), heroes = new Set<number>(), how = new Set<number>(), extra = new Set<number>();
  while (w.time < maxT && w.winner === -2) {
    w.step(1 / 30);
    if (w.tickN % 30 === 0) { for (const b of w.buildings) if (b.type === 'market' && b.owner >= 0) mk.add(b.id * 8 + b.owner); for (const u of w.units) { if (u.kind === HERO[w.players[u.owner].faction]) heroes.add(u.id * 8 + u.owner); if (u.kind === 'howitzer') how.add(u.id * 8 + u.owner); if (u.kind === 'apc' || u.kind === 'medic') { if (!extra.has(u.id)) { extra.add(u.id); ev[u.owner][u.kind] = (ev[u.owner][u.kind] ?? 0) + 1; } } if (u.ride) ev[u.owner].rideS = (ev[u.owner].rideS ?? 0) + 1; if (u.kind === 'phantom' && u.garrison?.type === 'tunnel') ev[u.owner].phTunnelS = (ev[u.owner].phTunnelS ?? 0) + 1; if (u.horde) ev[u.owner].hordeUnitS = (ev[u.owner].hordeUnitS ?? 0) + 1; } }
  }
  for (const id of mk) ev[id % 8].market = (ev[id % 8].market ?? 0) + 1;
  for (const id of heroes) ev[id % 8].hero = (ev[id % 8].hero ?? 0) + 1;
  for (const id of how) ev[id % 8].howitzer = (ev[id % 8].howitzer ?? 0) + 1;
  const prof = w.ais.map((a) => String((a as { phase?: string }).phase).split(' ')[0]);
  w.players.forEach((p, i) => { ev[i].research = p.upgrades.size; for (const [k, v] of Object.entries(ev[i])) add(ds[i], k, v); add(ds[i], 'n', 1); });
  const win = w.winner >= 0 ? w.players.filter((p) => p.team === w.winner).map((p) => `${ds[p.id]}/${p.faction}`).join('+') : 'timeout';
  wins[win] = (wins[win] ?? 0) + 1; lens.push(w.time);
  for (const p of w.players) if (p.team === w.winner) { add(`win:${p.faction}`, 'n', 1); add(`win:${ds[p.id]}`, 'n', 1); }
  console.log(`g${g + 1} s${seed} ${map}: ${win} @${w.time.toFixed(0)}s ${(performance.now() - t0) / 1000 | 0}s wall | ${w.players.map((p, i) => `${ds[i]}/${p.faction}/${prof[i]} $${Math.round(p.spent)} k${p.kills} up${p.upgrades.size} ${JSON.stringify(ev[i])}`).join(' | ')}`);
}
console.log('wins', wins, 'avg len', (lens.reduce((a, b) => a + b, 0) / lens.length).toFixed(0));
for (const [k, v] of Object.entries(agg)) console.log(k, JSON.stringify(v));
