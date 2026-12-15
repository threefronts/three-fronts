// Headless campaign runs with a scripted player that follows each mission's intended route.
// --idle gives no orders at all: such a run must never be won (soft-lock / cheese check). --loud plays usa2 without stealth.
// npx tsx scripts/tester/campaign.ts [--mission usa1] [--idle] [--loud] [--max 1500]
import { pathToFileURL } from 'node:url';
import { cloneBalance } from '../../src/sim/config';
import { dayNightCycle } from '../../src/sim/daycycle';
import { World } from '../../src/sim/world';
import { ASHFORD } from '../../src/sim/ashford';
import { getMission, MISSIONS, missionInfo, sidesOf, startMission } from '../../src/campaign/missions';
import type { Camp, MissionInfo, Run } from '../../src/campaign/run';

type P = [number, number];
const dist = (u: { x: number; z: number }, [x, z]: P) => Math.hypot(u.x - x, u.z - z);
export function missionWorld(id: string, camp: Camp = {}) {
  const m = getMission(id)!, cfg = cloneBalance(); cfg.cycle = dayNightCycle(cfg.cycle, m.daynight);
  const w = new World(sidesOf(m).map((s, i) => ({ name: s.name, human: i === 0, team: s.team, faction: s.faction, sub: s.sub, slot: s.slot, bare: true })), 1, cfg, m.map);
  w.emitFx = false; startMission(w, id, camp); return w;
}
const run = (w: World) => w.ais.find((a) => (a as Run).m) as Run;
const fighters = (r: Run) => r.units(r.me, (u) => (u.kind === 'squad' || u.kind === 'rpg' || u.kind === 'tank' || u.kind === 'jeep') && !u.garrison && !u.ride);

const bots: Record<string, (r: Run, loud: boolean) => void> = {
  usa1(r) {
    const w = r.w, t = r.t, home: P = [96, 44], rig: P = [123, 93];
    const intel = r.tagged('intel')[0]; if (intel && t > 2 && intel.order.type !== 'move' && dist(intel, home) > 10) w.orderMove([intel], ...home);
    if (t > 150 && !r.did('bot.farm')) { r.once('bot.farm', true, () => { const farm = w.buildings.find((b) => b.capacity > 0 && dist({ x: b.cx, z: b.cz }, ASHFORD.farm) < 8); if (farm) w.orderGarrison(r.units(r.me, (u) => u.kind === 'squad').slice(0, 2), farm); }); }
    if (!r.did('overrun')) { const idle = fighters(r).filter((u) => u.order.type === 'idle' && dist(u, ASHFORD.station) > 24); if (idle.length && Math.floor(t) % 10 === 0) w.orderMove(idle, ...ASHFORD.station, true); return; }
    const dozer = r.tagged('dozer')[0], armed = (r.v.rig ?? 0) >= 8;
    if (dozer && !w.bridges[0].down) { const goal: P = armed ? [104, 54] : rig; if (dist(dozer, goal) > 3 && (dozer.order.type === 'idle' || dist(dozer.order, goal) > 2)) w.orderMove([dozer], ...goal); }
    if (!w.bridges[0].down) { const runners = fighters(r).filter((u) => !(u.x < 130 && u.z < 100) && (u.order.type === 'idle' || dist(u.order, home) > 4)); if (runners.length) w.orderMove(runners, ...home); return; }
    const foes = r.units(r.foe, (u) => u.z < 200 - (u.x + 10) * 0.58), idle = fighters(r).filter((u) => u.order.type === 'idle');
    if (foes.length && idle.length) w.orderMove(idle, foes[0].x, foes[0].z, true);
  },
  usa2(r, loud) {
    const w = r.w, kane = r.tagged('kane')[0]; if (!kane) return;
    const army = fighters(r), assault = loud || r.v.alarm || army.filter((u) => dist(u, ASHFORD.station) < 50).length >= 6;
    const guards = r.tagged('guard'), isolated = (u: { x: number; z: number }) => guards.every((g) => dist(g, [u.x, u.z]) > 40);
    const watchers = ['sentry', 'patrol0', 'patrol1', 'motor', ...(assault ? ['guard'] : [])].flatMap((k) => r.tagged(k)).filter((u) => (assault ? dist(kane, [u.x, u.z]) < 56 : isolated(u)));
    const lz: P = army.length ? [army.reduce((a, u) => a + u.x, 0) / army.length - 10, army.reduce((a, u) => a + u.z, 0) / army.length] : [kane.x, kane.z];
    if (w.canPower(r.me, 'airlift')) w.usePower(r.me, 'airlift', ...lz);
    const target = watchers.slice().sort((a, b) => dist(kane, [a.x, a.z]) - dist(kane, [b.x, b.z]))[0];
    const back: P = [150, 226];
    if (kane.hp < kane.maxHp * 0.4) { if (kane.order.type !== 'move') w.orderMove([kane], 60, 240); }
    else if (assault && !target) { if (dist(kane, back) > 6 && kane.order.type !== 'move') w.orderMove([kane], ...back); }
    else if (target && (kane.order.type === 'idle' || kane.order.target !== target)) w.orderAttack([kane], target);
    if (!target && kane.order.type === 'idle') w.orderMove([kane], ...ASHFORD.station);
    const goal: P = !loud && r.tagged('motor').length ? ASHFORD.camp : ASHFORD.station;
    const send = army.filter((u) => u.order.type === 'idle' && dist(u, goal) > 12);
    if (send.length && (loud || army.length >= 6 || r.did('freed'))) w.orderMove(send, ...goal, true);
  },
};

export function play(id: string, camp: Camp = {}, opts: { idle?: boolean; loud?: boolean; max?: number } = {}): { info: MissionInfo; t: number; w: World } {
  const w = missionWorld(id, camp), r = run(w), max = opts.max ?? 1500;
  for (let k = 0; w.time < max && w.winner === -2; k++) { if (!opts.idle && k % 15 === 0) bots[id]?.(r, !!opts.loud); w.step(1 / 30); }
  return { info: missionInfo(w)!, t: w.time, w };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; }, flag = (k: string) => process.argv.includes(`--${k}`);
  let camp: Camp = {};
  for (const m of MISSIONS.filter((x) => !arg('mission', '') || x.id === arg('mission', ''))) {
    const t0 = performance.now(), { info, t } = play(m.id, camp, { idle: flag('idle'), loud: flag('loud'), max: +arg('max', '1500') });
    console.log(`${m.id} ${info.result ?? 'timeout'} at ${t.toFixed(0)}s (${((performance.now() - t0) / 1000).toFixed(1)}s wall) ${info.reason}`);
    for (const g of info.goals) console.log(`  ${g.st.padEnd(6)} ${g.bonus ? '(bonus) ' : ''}${g.text}`);
    console.log('  flags', JSON.stringify(info.flags), ' last:', info.log.slice(-3).map((l) => `${l.who}: ${l.text}`).join(' | '));
    camp = { ...camp, ...info.flags };
  }
}
