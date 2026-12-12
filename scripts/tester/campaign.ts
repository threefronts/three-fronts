// Headless campaign run with a naive scripted player (no AI in your seat). Every few seconds it builds the plan's
// structures, trains and researches what it may, pulls the army home when the HQ is hit, and works the current primary
// objective: a per-goal action (escort a convoy, hunt a tag, stand on a point, sneak a team) or by default attack-move
// to the goal marker. --idle gives no orders at all: such a run must never be won (soft-lock / cheese check).
// --assist adds $15/s to the scripted player (exercises late objectives the naive bot cannot reach on even terms).
// After a win it lists dialog triggers of the mission that never fired.
// npx tsx scripts/tester/campaign.ts [--mission usa1|sm_wire] [--sides] [--max 1800] [--diff easy|normal|hard] [--idle] [--assist] [--all]
import { isHero, type BuildingType, type UnitKind } from '../../src/sim/config';
import type { Building, Unit } from '../../src/sim/entities';
import { MISSIONS } from '../../src/campaign/missions';
import { getMission, missionWorld, type Run } from '../../src/campaign/mission';
import { sideDefs } from '../../src/campaign/side';
import { NORMAL, type DiffId } from '../../src/campaign/difficulty';
import { LINES } from '../../src/campaign/story';

type P = [number, number]; type Ent = Unit | Building;
type Act = (r: Run, army: Unit[]) => boolean | void;
interface Plan { build?: [BuildingType, number, number][]; train: UnitKind[]; research?: string[]; gather?: number; charge?: string; home?: number | ((r: Run) => number); acts?: Record<string, Act> }

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const only = arg('mission', ''), maxT = +arg('max', '1800'), flag = (k: string) => process.argv.includes(`--${k}`);
const dist = (a: { x: number; z: number }, [x, z]: P) => Math.hypot(a.x - x, a.z - z);
const centre = (us: { x: number; z: number }[], d: P): P => (us.length ? [us.reduce((s, u) => s + u.x, 0) / us.length, us.reduce((s, u) => s + u.z, 0) / us.length] : d);
const at = (e: Ent): P => ('cx' in e ? [e.cx, e.cz] : [e.x, e.z]);
let mem: Record<string, number> = {};

const go = (r: Run, us: Unit[], p: P, attack = true) => { const far = us.filter((u) => dist(u, p) > 7 && (u.order.type !== (attack ? 'attackMove' : 'move') || dist(u.order, p) > 3)); if (far.length) r.w.orderMove(far, p[0], p[1], attack); return true; };
const nearest = <T extends Ent>(xs: T[], p: P) => xs.slice().sort((a, b) => dist({ x: at(a)[0], z: at(a)[1] }, p) - dist({ x: at(b)[0], z: at(b)[1] }, p))[0];
const strike = (r: Run, army: Unit[], t: Ent) => { const p = at(t); if (army.some((u) => dist(u, p) < 70)) r.w.orderAttack(army, t); else go(r, army, p); return true; };
const hunt = (tag: string): Act => (r, army) => { const ts = r.live(tag); return ts.length ? strike(r, army, nearest(ts, centre(army, [r.p.baseX, r.p.baseZ]))) : false; };
const stand = (p: P): Act => (r, army) => go(r, army, p);
// Walk a route waypoint by waypoint (memory per key); returns the current waypoint.
const route = (key: string, lead: { x: number; z: number } | undefined, via: P[], rad = 12) => { let i = mem[key] ?? 0; while (lead && i < via.length - 1 && dist(lead, via[i]) < rad) i++; mem[key] = i; return via[i]; };
const escort = (tags: string[], via: P[]): Act => (r, army) => {
  const vip = tags.flatMap((t) => r.live(t) as Unit[]); if (!vip.length) return false;
  const lead = nearest(vip, via[via.length - 1]), wp = route(`esc${tags}`, lead, via, 14), ahead: P = [lead.x + (wp[0] - lead.x) * 0.5, lead.z + (wp[1] - lead.z) * 0.5];
  const foe = r.w.units.filter((e) => e.alive && e.team !== r.team && (dist(e, wp) < 45 || dist(e, [lead.x, lead.z]) < 40)), guard = army.filter((u) => !vip.includes(u));
  // Trucks hold while anything hostile is near them or the next waypoint; the army clears it first.
  if (foe.length) { r.w.stop(vip.filter((u) => u.order.type !== 'idle')); return go(r, guard, [foe[0].x, foe[0].z]); }
  const lag = vip.filter((u) => dist(u, [lead.x, lead.z]) > 18), fwd = vip.filter((u) => !lag.includes(u));
  r.w.orderMove(fwd, ...wp); if (lag.length) r.w.orderMove(lag, lead.x, lead.z);
  return go(r, guard, ahead);
};
// Infiltration: snipers pick off nearby watchers, the rest hang back; otherwise the team walks its route.
const sneak = (team: string, via: P[]): Act => (r, army) => {
  const us = (r.live(team) as Unit[]).filter((u) => army.includes(u) || u.owner === r.me); if (!us.length) return false;
  const st = r.m.stealth, watch = st && !r.flags.alarm ? st.watchers.flatMap((t) => r.live(t) as Unit[]).filter((e) => us.some((u) => dist(u, [e.x, e.z]) < 64)) : [];
  const snipers = us.filter((u) => u.kind === 'sniper');
  if (watch.length && snipers.length) {
    const e = nearest(watch, centre(us, via[0])); r.w.orderAttack(snipers, e);
    for (const u of us.filter((u) => u.kind !== 'sniper')) { const d = dist(u, [e.x, e.z]) || 1; if (d < 56) r.w.orderMove([u], u.x + (u.x - e.x) / d * 20, u.z + (u.z - e.z) / d * 20); }
    return true;
  }
  const lead = nearest(us, via[via.length - 1]), wp = route(`sn${team}`, lead, via, 10);
  r.w.orderMove(us.filter((u) => dist(u, wp) > 6), ...wp); return true;
};
const seq = (...acts: Act[]): Act => (r, army) => acts.some((a) => a(r, army));
const others = (r: Run, army: Unit[], tags: string[]) => army.filter((u) => !tags.some((t) => r.s.tags[t]?.includes(u.id)));
const split = (tags: string[], team: Act, rest: Act): Act => (r, army) => { team(r, army); rest(r, others(r, army, tags)); return true; };
const inTurn = (pts: P[]): Act => (r, army) => { const p = pts.find((q) => !r.owns(r.point(...q))); return p ? capture(p)(r, army) : false; };
// Guns covering the point (turrets, bunkers, flak) are knocked out before standing on it.
const guns = (r: Run, p: P, rad: number) => r.w.buildings.filter((b) => b.team !== r.team && b.owner >= 0 && !b.dead && !!r.w.cfg.buildings[b.type].gun && dist({ x: b.cx, z: b.cz }, p) < rad);
// First enemy within 45 of a building, if any (defend what is under attack).
const w0 = (r: Run, b: Building): P | undefined => { const e = r.w.units.find((u) => u.alive && u.team !== r.team && dist(u, [b.cx, b.cz]) < 45); return e && [e.x, e.z]; };
const capture = (p: P): Act => (r, army) => { const pt = r.point(...p), g = guns(r, p, 40); if (g.length) return strike(r, army, nearest(g, centre(army, p))); if (pt && r.owns(pt)) return go(r, army.slice(0, 4), p); return go(r, army, p); };

const PLAN: Record<string, Plan> = {
  usa1: { build: [['barracks', 90, 120]], train: ['squad'], gather: 7 },
  chn1: { build: [['bunker', 132, 172], ['bunker', 156, 172], ['bunker', 144, 186]], train: ['squad', 'rpg'] },
  mec1: { train: [], charge: 'fuel' },
  usa2: { build: [['supplycenter', 96, 236], ['factory', 70, 222], ['factory', 100, 260]], train: ['tank', 'tank', 'rpg'], research: ['plating'], gather: 9, acts: { rigs: inTurn([[128, 150], [176, 104]]) } },
  chn2: { build: [['techlab', 90, 210], ['emplacement', 110, 230]], train: ['tank', 'rpg', 'squad', 'howitzer'], gather: 8, charge: 'radar', acts: { escort: escort(['vip'], [[228, 236]]), holdRig: capture([228, 236]), radar: split(['cmdo'], sneak('cmdo', [[80, 92], [120, 92], [176, 92], [226, 84], [246, 72]]), stand([228, 236])) } },
  mec2: { build: [['market', 80, 96], ['factory', 96, 70], ['tunnel', 70, 90]], train: ['tank', 'rpg', 'squad', 'jeep'], research: ['smuggler'], gather: 12, acts: { district: inTurn([[122, 160], [160, 160], [198, 160]]), plant: capture([160, 160]) } },
  chn3: { train: [], acts: { gate: escort(['cell', 'convoy'], [[104, 292], [140, 270], [192, 224], [250, 170], [284, 150], [330, 96], [350, 70]]), breakout: (r, army) => { go(r, r.live('hero') as Unit[], [300, 12], false); return go(r, army, [300, 12]); } } },
  usa3: { train: ['tank', 'rpg', 'squad'], research: ['composite'], gather: 10, acts: { officers: hunt('officers'), tower: capture([250, 120]) } },
  mec3: { build: [['market', 100, 120], ['market', 176, 290], ['market', 176, 70], ['market', 290, 176], ['factory', 70, 150]], train: ['rpg', 'squad', 'jeep', 'truck'], research: ['smuggler', 'supplylines', 'convoys'], home: 1,
    acts: { markets: stand([120, 176]), guestList: stand([120, 176]) } },
  usa4: { build: [['supplycenter', 70, 220], ['barracks', 60, 180], ['factory', 70, 250]], train: ['tank', 'rpg', 'heli'], acts: { aa: hunt('aa'), lz: stand([80, 140]), control: capture([192, 150]) } },
  chn4: { build: [['emplacement', 320, 220], ['flak', 330, 180]], train: ['tank', 'howitzer', 'rpg', 'squad'], research: ['rangefinders'], gather: 10, acts: { towers: hunt('towers'), abutment: capture([254, 150]), control: capture([192, 150]) } },
  mec4: { build: [['supplycenter', 90, 80], ['factory', 80, 110]], train: ['rpg', 'squad', 'tank'], acts: {
    train: stand([200, 230]),
    su: (r, army) => { const p = r.live('prison')[0]; return p ? go(r, army, at(p), false) : false; },
  } },
  chn5: { train: ['tank', 'squad', 'rpg'], research: ['massprod'], acts: {
    bao: split(['cmdo'], sneak('cmdo', [[24, 72], [42, 100], [62, 114], [80, 120]]), stand([176, 210])),
    lab: (r, army) => go(r, [...army, ...(r.live('cmdo') as Unit[])], [176, 140]),
  } },
  usa5: { build: [['turret', 104, 120], ['turret', 112, 206], ['turret', 84, 222]], train: ['tank', 'squad', 'rpg'], research: ['optics'], home: 0.2, acts: {
    night: (r, army) => { const hot = (r.live('gen') as Building[]).map((g) => w0(r, g)).find((e) => e); return go(r, army, hot ?? [96, 162]); },
    voss: (r, army) => { const [v] = r.live('voss') as Unit[]; if (!v) return false; if (v.inv) { r.w.orderMove(r.units(r.me, ['squad', 'rpg']), v.x, v.z); return true; } return strike(r, army, v); },
  } },
  mec5: { build: [['barracks', 80, 250], ['factory', 90, 290]], train: ['rpg', 'squad', 'tank'], acts: {
    seaGate: sneak('team', [[62, 262], [50, 200], [70, 130], [90, 94], [99, 84], [150, 64], [240, 58], [262, 70], [270, 120]]),
    gate: (r) => go(r, r.live('team') as Unit[], at(r.live('gatectl')[0] ?? { x: 270, z: 120 } as Unit), false),
    beacon: (r) => go(r, r.live('team') as Unit[], [320, 80], false),
    batteries: hunt('battery'),
  } },
  sm_dryfeet: { train: [], acts: { '': (r, army) => { const pts: P[] = [[200, 220], [188, 290], [196, 350]], k = pts.findIndex((_, i) => !(r.s.mem[0] & (1 << i))); return k >= 0 && go(r, army, pts[k]); } } },
  red1: { build: [['factory', 70, 220]], train: ['tank', 'squad', 'rpg'], gather: 10, acts: {
    batteries: hunt('battery'),
    vault: split(['hero'], (r) => go(r, r.live('hero') as Unit[], [200, 232], false), stand([200, 290])),
    holdVault: split(['hero'], (r) => go(r, r.live('hero') as Unit[], [200, 230], false), stand([200, 290])),
  } },
};

function autopilot(r: Run) {
  const w = r.w, plan = PLAN[r.m.id] ?? { train: [] }, me = r.me, base = r.m.base !== false || w.buildings.some((b) => b.owner === me && b.type === 'barracks');
  const mine = (t: BuildingType, done = false) => w.buildings.filter((b) => b.owner === me && b.type === t && !b.dead && (!done || b.done)).length;
  const want = (j: number) => (plan.build ?? []).slice(0, j + 1).filter(([t]) => t === plan.build![j][0]).length;
  (plan.build ?? []).forEach(([t, x, z], j) => { if (mine(t) < want(j) && w.allows(me, 'buildings', t)) for (let k = 0; k < 60 && !w.placeBuilding(me, t, x + Math.cos(k * 2.4) * Math.sqrt(k) * 5, z + Math.sin(k * 2.4) * Math.sqrt(k) * 5); k++); });
  // Rich and idle money: add production (up to 3 barracks + 3 factories), like a player would.
  if (r.p.money > 2000 && base) for (const t of ['factory', 'barracks'] as BuildingType[]) if (mine(t) < 3 && mine(t) > 0 && w.allows(me, 'buildings', t)) {
    const a = Math.atan2(w.size / 2 - r.p.baseZ, w.size / 2 - r.p.baseX) + (mine(t) - 1) * 0.9 + (t === 'factory' ? 0.45 : -0.45);
    for (let k = 0; k < 40 && !w.placeBuilding(me, t, r.p.baseX + Math.cos(a) * (34 + k), r.p.baseZ + Math.sin(a) * (34 + k)); k += 4);
  }
  const building = (plan.build ?? []).some(([t], j) => w.allows(me, 'buildings', t) && mine(t, true) < want(j) && w.buildings.some((b) => b.owner === me && b.type === t && !b.done));
  if (!building) { const queued = (k: UnitKind) => w.buildings.reduce((n, b) => n + (b.owner === me ? b.queue.filter((q) => q.kind === k).length : 0), 0);
    // Priority order: a unit it cannot afford yet blocks the cheaper ones after it, so the money saves up; three trucks first.
    for (const k of [...(r.units(me, ['truck']).length + queued('truck') < 3 && mine('supplycenter', true) && r.m.base !== false ? ['truck' as UnitKind] : []), ...plan.train]) if (queued(k) < 2 * Math.max(1, w.buildings.filter((b) => b.owner === me && b.done && !b.dead && w.def(me, k).producedBy.includes(b.type)).length) && !w.queueUnit(me, k) && w.allows(me, 'units', k) && w.buildings.some((b) => b.owner === me && b.done && !b.dead && w.def(me, k).producedBy.includes(b.type))) break; for (const u of plan.research ?? []) w.research(me, u); }
  const all = r.units(me).filter((u) => u.kind !== 'builder' && u.kind !== 'truck' && !u.garrison);
  const hq = w.buildings.find((b) => b.owner === me && b.type === 'hq' && !b.dead), hqP: P = hq ? [hq.cx, hq.cz] : [r.p.baseX, r.p.baseZ];
  const raid = base && hq ? w.units.filter((u) => u.alive && u.team !== r.team && dist(u, hqP) < 55) : [];
  const hf = typeof plan.home === 'function' ? plan.home(r) : plan.home, keep = Math.round(all.length * (hf ?? (base ? 1 / 3 : 0))), home = raid.length ? all : all.filter((u, i) => i < keep && u.kind !== 'sniper' && !isHero(u.kind));
  if (home.length) go(r, home, raid.length ? [raid[0].x, raid[0].z] : hqP);
  const army = all.filter((u) => !home.includes(u)), gi = r.goals.findIndex((g, i) => g.tier === 'primary' && r.visible(i) && r.st[i] === 'active' && !g.guard), g = r.goals[gi];
  if (!g) return;
  const act = plan.acts?.[g.id ?? ''];
  if (act?.(r, army)) return;
  const ch = plan.charge ? (r.live(plan.charge)[0] as Building | undefined) : undefined, tgt = g.at;
  const st = r.m.stealth;
  if (st && r.m.base === false && !r.flags.alarm && (!st.active || st.active(r))) {
    const snipers = army.filter((u) => u.kind === 'sniper'), watch = st.watchers.flatMap((t) => r.live(t) as Unit[]).filter((e) => army.some((u) => dist(u, [e.x, e.z]) < 64));
    if (watch.length && snipers.length) { const e = watch[0]; w.orderAttack(snipers, e); for (const u of army.filter((u) => u.kind !== 'sniper')) { const d = dist(u, [e.x, e.z]) || 1; if (d < 56) w.orderMove([u], u.x + (u.x - e.x) / d * 20, u.z + (u.z - e.z) / d * 20); } return; }
  }
  if (ch && tgt && dist(ch, tgt) < 40) { go(r, army, [ch.cx, ch.cz], false); return; }
  if (!tgt || (army.length < (plan.gather ?? 0) && !mem[`eng${gi}`])) return;
  mem[`eng${gi}`] = 1;
  const prey = Object.keys(r.s.tags).flatMap((t) => r.live(t)).filter((x) => x.owner !== me && x.team !== r.team && dist({ x: at(x)[0], z: at(x)[1] }, tgt) < 50);
  const ehq = w.buildings.find((b) => b.type === 'hq' && b.team !== r.team && !b.dead && dist({ x: b.cx, z: b.cz }, tgt) < 40);
  const target: Ent | undefined = prey.find((x) => 'collapsed' in x) ?? ehq;
  if (target && army.some((u) => dist(u, at(target)) < 70)) w.orderAttack(army, target); else w.orderMove(army, tgt[0], tgt[1], r.m.base !== false || !r.m.stealth);
}

const DIFFS: DiffId[] = ['easy', 'normal', 'hard'];
const runs: { diff: DiffId; idle: boolean; assist?: boolean }[] = flag('all') ? [...DIFFS.map((diff) => ({ diff, idle: false })), { diff: 'normal', idle: false, assist: true }, { diff: 'normal', idle: true }] : [{ diff: arg('diff', 'normal') as DiffId, idle: flag('idle'), assist: flag('assist') }];
const score: Record<string, string[]> = {};
for (const m of only ? [getMission(only)!] : flag('sides') ? sideDefs() : MISSIONS) for (const { diff, idle, assist } of runs) {
  const t0 = performance.now(), { w, r } = missionWorld(m.id, undefined, { ...NORMAL, diff }); mem = {};
  let tick = 5; if (process.env.KILL) r.remove(r.live(process.env.KILL) as Unit[]);
  while (!r.over && w.time < maxT) { w.step(1 / 30); if (!idle && (tick += 1 / 30) >= (m.stealth ? 2 : 4)) { tick = 0; autopilot(r); if (assist) r.p.money += 60; } if (process.env.DBG2 && Math.abs(w.time % 60) < 1 / 60) { const pt = r.point(...(JSON.parse(process.env.DBG2) as P)), a = r.units().filter((u) => u.kind !== 'builder' && u.kind !== 'truck' && Math.hypot(u.x - r.p.baseX, u.z - r.p.baseZ) > 60); if (process.env.DBG3) console.log(a.slice(0, 8).map((u) => `${u.kind}@${Math.round(u.x)},${Math.round(u.z)} ${u.order.type}>${Math.round(u.order.x)},${Math.round(u.order.z)} t${u.target ? Math.round(dist(u, at(u.target))) : '-'} st${u.stuck.toFixed(1)}`).join(' | ')); console.log('  pt', pt.owner, pt.capTeam, pt.prog.toFixed(2), 'army@', centre(a, [0, 0]).map(Math.round).join(','), 'orders', [...new Set(a.map((u) => u.order.type))].join('/'), 'foes near', w.units.filter((u) => u.alive && u.team !== r.team && dist(u, [pt.x, pt.z]) < 40).map((u) => u.kind[0]).join(''), 'guns', guns(r, [pt.x, pt.z], 40).map((b) => b.type).join()); }
    if (process.env.DBG && (Math.abs(w.time % 60) < 1 / 60 || r.st.join() !== mem.dbg as unknown as string) && ((mem.dbg as unknown) = r.st.join())) console.log(w.time.toFixed(0), r.st.join(','), `$${Math.round(r.p.money)}`, 'units', r.units().length, 'foe', r.foes.map((f) => r.units(f).length).join('/'), 'nearHQ', w.units.filter((u) => u.alive && u.team !== r.team && Math.hypot(u.x - r.p.baseX, u.z - r.p.baseZ) < 60).map((u) => u.kind).join(''), 'hq', w.buildings.find((b) => b.owner === r.me && b.type === 'hq')?.frac?.toFixed(2), r.s.alert.toFixed(0), r.flags.alarm ?? 0); }
  const i = r.info(), ok = idle ? i.result !== 'won' : i.result === 'won', tag = idle ? 'idle' : assist ? 'assist' : diff;
  (score[m.id] ??= []).push(`${tag}:${idle ? (ok ? 'ok' : 'WON!') : i.result === 'won' ? `won@${w.time.toFixed(0)}` : `${i.result ?? 'timeout'}@${w.time.toFixed(0)}`}`);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${m.id.padEnd(5)} ${tag.padEnd(6)} ${m.name.padEnd(16)} ${(i.result ?? 'timeout').padEnd(7)} @${w.time.toFixed(0)}s ${((performance.now() - t0) / 1000).toFixed(1)}s wall${i.alarm ? ' · alarm' : ''}${i.reason ? ` · ${i.reason}` : ''}`);
  if (!flag('all') || !ok) for (const g of i.goals) console.log(`      ${g.hidden ? '?' : g.st === 'done' ? '✔' : g.st === 'failed' ? '✖' : '○'} [${g.tier}] ${g.text}${g.prog ? ` (${g.prog})` : ''}`);
  if (i.result === 'won' && !idle) {
    const fired = new Set(r.s.trig.map(([, k]) => k).concat(Object.keys(r.flags).filter((k) => k.startsWith('@')).map((k) => k.slice(1)), Object.keys(r.flags).map((k) => `event:${k}`)));
    const silent = [...new Set(LINES.filter((l) => l.mission === m.id && /^(event|objective):/.test(l.trigger) && !l.trigger.endsWith(':failed') && !l.when?.length).map((l) => l.trigger))].filter((t) => !fired.has(t));
    if (silent.length) console.log(`      never fired: ${silent.join(' ')}`);
  }
}
console.log(Object.entries(score).map(([id, s]) => `${id.padEnd(5)} ${s.join('  ')}`).join('\n'));
