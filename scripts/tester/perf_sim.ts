// Sim-worker perf harness: drives the real worker module (step + snapshot + terrain packing) on a fake clock.
// tsx scripts/tester/perf_sim.ts <duel|six|fight|det|all> [--secs N] [--prof] [--json out.json]
import { createHash } from 'node:crypto';
import { Session } from 'node:inspector/promises';
import { writeFileSync } from 'node:fs';
import { cloneBalance } from '../../src/sim/config';
import { World } from '../../src/sim/world';
import { NavGrid } from '../../src/sim/nav';
import { AIPlayer } from '../../src/ai/brain';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const hr = () => Number(process.hrtime.bigint()) / 1e6;
let fake = 0, loopFn: (() => void) | null = null, lastPost: any = null, postBytes = 0, posts = 0;
const g = globalThis as any;
g.self = g; g.setTimeout = (fn: () => void) => { loopFn = fn; return 0; };
performance.now = () => fake;
let snapHash = createHash('sha1');
let hookMs = 0;
g.postMessage = (m: any) => {
  const h0 = hr(); try { post(m); } finally { hookMs += hr() - h0; }
};
const post = (m: any) => {
  lastPost = m; posts++;
  if (m.m !== 'snap') return;
  for (const [k, v] of Object.entries(m)) {
    if (k === 'stepMs' || k === 'stepsPerSec') continue;
    if (ArrayBuffer.isView(v)) { snapHash.update(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)); postBytes += v.byteLength; }
    else snapHash.update(JSON.stringify(v, (_, x) => (ArrayBuffer.isView(x) ? Array.from(x as Uint8Array) : x)) ?? '');
  }
};

const B: Record<string, { ms: number; n: number }> = {};
const add = (k: string, ms: number) => { const b = (B[k] ??= { ms: 0, n: 0 }); b.ms += ms; b.n++; };
const wrap = (proto: any, name: string, key: string) => { const f = proto[name]; proto[name] = function (this: any, ...a: any[]) { const t = hr(); try { return f.apply(this, a); } finally { add(key, hr() - t); } }; };
let world: World | null = null;
{ const f = World.prototype.step; World.prototype.step = function (this: World, dt: number) { world = this; const t = hr(); f.call(this, dt); add('step', hr() - t); }; }
wrap(World.prototype, 'stepVision', 'vision'); wrap(World.prototype, 'stepPoints', 'points'); wrap(World.prototype, 'economy', 'economy');
wrap(AIPlayer.prototype, 'update', 'ai'); wrap(NavGrid.prototype, 'field', 'nav.field'); wrap(NavGrid.prototype, 'rebuild', 'nav.rebuild');

await import('../../src/host/worker');
const send = (c: any) => g.onmessage({ data: c });
const DT = 1000 / 30;

function stateHash(w: World) {
  const h = createHash('sha1');
  h.update(JSON.stringify([w.time, w.tickN, w.rng.state, w.winner, w.pending.length, w.projectiles.map((p) => [p.x, p.y, p.z]),
    w.units.map((u) => [u.id, u.kind, u.x, u.z, u.y, u.heading, u.turret, u.hp, u.order.type, u.deployT, (u.target as any)?.id ?? 0, u.cd]),
    w.buildings.map((b) => [b.id, b.health, b.construct, b.research?.t ?? -1, b.queue.length, b.collapsed, b.collapseT]),
    w.players.map((p) => [p.money, p.heroCd, [...p.upgrades], p.defeated, p.kills, p.lost]), w.points.map((p) => [p.owner, p.prog, p.stock]), w.markers.length, w.nav.version]));
  h.update(new Uint8Array(w.terrain.h.buffer)); return h.digest('hex').slice(0, 16);
}

type Sc = { map: string; n: number; human: boolean; secs: number; teams?: number[]; fight?: number; diff?: string };
const SC: Record<string, Sc> = {
  det: { map: 'valley', n: 2, human: false, secs: 120 },
  duel: { map: 'valley', n: 2, human: true, secs: 600 },
  six: { map: 'dunes', n: 6, human: false, secs: 900 },
  fight: { map: 'steppe', n: 2, human: true, secs: 75, fight: 170 },
};
const FAC = ['aegis', 'dominion', 'militia'];

async function run(name: string) {
  const s = SC[name], secs = +arg('secs', String(s.secs));
  for (const k in B) delete B[k];
  fake = 0; posts = 0; postBytes = 0; hookMs = 0; snapHash = createHash("sha1");
  const specs = Array.from({ length: s.n }, (_, i) => ({ name: `P${i}`, human: s.human && i === 0, team: s.teams?.[i] ?? i, faction: FAC[i % 3] }));
  send({ c: 'init', specs, seed: 7, cfg: cloneBalance(), ai: specs.map((_, pid) => ({ pid, diff: s.diff ?? 'hard' })), map: s.map });
  send({ c: 'speed', v: 1 });
  const prof = process.argv.includes('--prof') ? new Session() : null;
  if (prof) { prof.connect(); await prof.post('Profiler.enable'); await prof.post('Profiler.setSamplingInterval', { interval: 200 }); await prof.post('Profiler.start'); }
  let loopMs = 0, worst = 0, peakUnits = 0, unitTicks = 0; const t0 = hr(), ticks = secs * 30;
  const late: number[] = [];
  for (let i = 0; i < ticks; i++) {
    if (s.fight && i === 90) {
      const w = world!, mid = w.size / 2, kinds = ['tank', 'squad', 'rpg', 'squad', 'heli', 'tank', 'howitzer', 'jeep'];
      for (let p = 0; p < 2; p++) for (let k = 0; k < s.fight; k += 10) send({ c: 'debug', op: 'spawn', pid: p, kind: kinds[(k / 10) % kinds.length], n: 10, x: mid + (p ? 40 : -55) , z: mid - 30 + (k / 10) * 3.6 });
      for (let p = 0; p < 2; p++) send({ c: 'move', ids: w.units.filter((u) => u.owner === p && u.kind !== 'builder' && u.kind !== 'truck').map((u) => u.id), x: mid + (p ? -50 : 50), z: mid, attack: true });
    }
    fake += DT; const hk = hookMs, t = hr(); loopFn!(); const ms = hr() - t - (hookMs - hk); loopMs += ms; if (ms > worst) worst = ms;
    if (i >= ticks * 0.8) late.push(ms);
    const n = world!.units.length; peakUnits = Math.max(peakUnits, n); unitTicks += n;
  }
  const wall = hr() - t0;
  let top: string[] = [];
  if (prof) {
    const { profile } = await prof.post('Profiler.stop') as any; prof.disconnect();
    const dts = profile.timeDeltas as number[], self = new Map<number, number>();
    profile.samples.forEach((id: number, i: number) => self.set(id, (self.get(id) ?? 0) + (dts[i] ?? 0) / 1000));
    const agg = new Map<string, number>();
    for (const nd of profile.nodes) { const cf = nd.callFrame, k = `${cf.functionName || '(anon)'} ${cf.url.split('/').slice(-2).join('/')}:${cf.lineNumber + 1}`; agg.set(k, (agg.get(k) ?? 0) + (self.get(nd.id) ?? 0)); }
    const tot = [...agg.values()].reduce((a, b) => a + b, 0);
    top = [...agg].sort((a, b) => b[1] - a[1]).slice(0, +arg('top', '30')).map(([k, v]) => `${(100 * v / tot).toFixed(1).padStart(5)}%  ${k}`);
  }
  const w = world!, step = B.step;
  const res = {
    name, map: s.map, players: s.n, secs, ticks, peakUnits, avgUnits: +(unitTicks / ticks).toFixed(0), units: w.units.length, buildings: w.buildings.filter((b) => !b.collapsed).length, winner: w.winner,
    wallMs: +wall.toFixed(0), loopMsPerTick: +(loopMs / ticks).toFixed(3), stepMsPerTick: +(step.ms / ticks).toFixed(3), snapMsPerTick: +((loopMs - step.ms) / ticks).toFixed(3),
    lateLoopMs: +(late.reduce((a, b) => a + b, 0) / late.length).toFixed(3), worstLoopMs: +worst.toFixed(1), postKBPerSnap: +(postBytes / 1024 / posts).toFixed(1),
    buckets: Object.fromEntries(Object.entries(B).map(([k, v]) => [k, { msPerTick: +(v.ms / ticks).toFixed(3), calls: v.n }])),
    heapMB: +(process.memoryUsage().heapUsed / 1048576).toFixed(0), state: stateHash(w), snaps: snapHash.copy().digest('hex').slice(0, 16),
  };
  console.log(JSON.stringify(res));
  if (top.length) console.log(top.join('\n'));
  return res;
}

const which = process.argv[2] ?? 'det', out: any[] = [];
for (const n of which === 'all' ? ['det', 'duel', 'six', 'fight'] : which.split(',')) out.push(await run(n));
const j = arg('json', ''); if (j) writeFileSync(j, JSON.stringify(out, null, 1));
process.exit(0);
