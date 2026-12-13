import { describe, expect, it } from 'vitest';
import { csLineIds, resolveWhere, shotCam } from '../src/ui/campaign/cutscene';
import { holds, linesFor, placesOf } from '../src/ui/campaign/dialog';
import { NORMAL, type CampCtx } from '../src/campaign/difficulty';
import { getMission, missionSetup, missionWorld, type Run } from '../src/campaign/mission';
import { MISSIONS } from '../src/campaign/missions';
import { offeredSides, sideDefs, sideEffects } from '../src/campaign/side';
import { ALL_LINES, CUTSCENES, LINES, SIDE_MISSIONS, STORY, type MissionId } from '../src/campaign/story';
import { cloneBalance } from '../src/sim/config';
import type { Building, Unit } from '../src/sim/entities';
import { loadWorld, pack, saveWorld, unpack } from '../src/host/save';
import type { World } from '../src/sim/world';

const run = (w: World, secs: number, stop = () => false) => { for (let t = 0; t < secs * 30 && !stop(); t++) w.step(1 / 30); };
const ctx = (o: Partial<CampCtx>): CampCtx => ({ ...NORMAL, ...o });
const ids = new Set(ALL_LINES.map((l) => l.id));
const keys = (r: Run) => r.s.trig.map(([, k]) => k);
const T = 120000;

describe('story data resolves', () => {
  it('every line id is unique and every cutscene/consequence line exists', () => {
    expect(ids.size).toBe(ALL_LINES.length);
    for (const cs of Object.values(CUTSCENES).flat()) for (const id of csLineIds(cs)) expect(ids, `${cs.id} → ${id}`).toContain(id);
    for (const sm of SIDE_MISSIONS) for (const id of Object.values(sm.consequence)) expect(ids, `${sm.id} → ${id}`).toContain(id);
  });

  it('built missions: objective triggers name real goal ids and cutscene places exist', () => {
    for (const m of MISSIONS) {
      const goals = new Set(m.goals().flatMap((g, i) => [g.id, String(i)])), places = placesOf(m.id);
      const trig = [...LINES.filter((l) => l.mission === m.id).map((l) => l.trigger), ...CUTSCENES[m.id as MissionId].map((c) => c.trigger), ...STORY.missions.find((s) => s.id === m.id)!.setsFlags.map((f) => f.on)];
      for (const t of trig.filter((t) => t.startsWith('objective:'))) expect(goals, `${m.id} ${t}`).toContain(t.split(':')[1]);
      for (const s of CUTSCENES[m.id as MissionId].flatMap((c) => c.shots)) for (const w of [s.at, s.pan]) if (typeof w === 'string') expect(places, `${m.id} ${w}`).toHaveProperty(w);
      expect(m.goals().every((g) => g.id)).toBe(true);
    }
  });

  it('missions follow the braided ORDER and every playable side mission compiles', () => {
    expect(MISSIONS.map((m) => m.id)).toEqual(STORY.missions.map((m) => m.id).slice(0, MISSIONS.length));
    expect(MISSIONS.every((m) => m.campaign)).toBe(true);
    expect(sideDefs().length).toBeGreaterThanOrEqual(6);
    for (const d of sideDefs()) { expect(getMission(d.id)).toBe(d); expect(d.goals().length).toBeGreaterThan(0); expect(d.next).toBeTruthy(); }
  });
});

describe('cutscene shots', () => {
  const env = { places: { bridge: [152, 144] as [number, number] }, size: 288, hq: [40, 140] as [number, number] };
  it('resolves places, fractions and the live HQ', () => {
    expect(resolveWhere('bridge', env)).toEqual([152, 144]);
    expect(resolveWhere({ fx: 0.5, fz: 0.25 }, env)).toEqual([144, 72]);
    expect(resolveWhere('hq', env)).toEqual([40, 140]);
    expect(resolveWhere('nowhere', env)).toEqual([144, 144]);
  });
  it('pans, zooms and orbits across a shot', () => {
    const s = { at: 'bridge', pan: 'hq', zoom: 60, zoomTo: 80, yaw: 0, yawTo: 90, dur: 4, ease: 'linear' as const };
    expect(shotCam(s, env, 0)).toMatchObject({ x: 152, z: 144, zoom: 60, yaw: 0 });
    const mid = shotCam(s, env, 0.5); expect(mid.x).toBe(96); expect(mid.zoom).toBe(70); expect(mid.yaw).toBeCloseTo(Math.PI / 4);
    expect(shotCam(s, env, 1).pitch).toBeCloseTo(38 * Math.PI / 180);
  });
});

describe('dialog triggers', () => {
  it('fire in mission order with goal ids and once() keys', () => {
    const { w, r } = missionWorld('usa1');
    expect(keys(r).slice(0, 2)).toEqual(['objective:0:reveal', 'objective:barracks:reveal']);
    r.place('barracks', 0, r.p.baseX + 30, r.p.baseZ); run(w, 1);
    const k = keys(r), done = k.indexOf('objective:barracks:done');
    expect(done).toBeGreaterThan(0); expect(k.indexOf('objective:rangers:reveal')).toBeGreaterThan(done); expect(k).toContain('event:cam1');
    expect(linesFor('usa1', 'objective:barracks:done').map((l) => l.speaker)).toEqual(['callaway']);
  }, T);
  it('conditions read carry-over flags, run flags and negation', () => {
    const f = new Set(['ridgeScouted']);
    expect(holds(['ridgeScouted'], f)).toBe(true); expect(holds(['!ridgeScouted'], f)).toBe(false);
    expect(holds(['alarm'], f, { alarm: 1 })).toBe(true); expect(holds(['!alarm'], f, {})).toBe(true);
    expect(holds(['pick:aegis'], f, {}, 'aegis')).toBe(true);
    const zhao = linesFor('chn1', 'event:guns', (l) => holds(l.when, f)); expect(zhao.some((l) => l.text.includes('already on that ridge'))).toBe(true);
  });
  it('stealth fires alert50/alarm, sim hero loss fires heroLost, and objectives earn carry-over flags', () => {
    const { w, r } = missionWorld('mec1');
    const p = r.live('pat1')[0] as Unit, u = r.live('team')[0] as Unit; u.x = u.px = p.x + Math.cos(p.heading) * 8; u.z = u.pz = p.z + Math.sin(p.heading) * 8;
    run(w, 6, () => !!r.flags.alarm);
    expect(keys(r).indexOf('event:alert50')).toBeLessThan(keys(r).indexOf('event:alarm'));
    const hero = r.live('hero')[0] as Unit | undefined; if (hero) { w.killUnit(hero, 1); run(w, 1); expect(keys(r)).toContain('event:heroLost'); }
    const { w: w2, r: r2 } = missionWorld('usa1'); r2.units()[0].x = 70; r2.units()[0].z = 50; r2.units()[0].px = 70; r2.units()[0].pz = 50; run(w2, 1);
    expect(r2.s.earned).toContain('magpieContact');
  }, T);
});

describe('difficulty', () => {
  it('scales enemies, money, AI level, waves and deadlines', () => {
    const n = missionWorld('usa2'), h = missionWorld('usa2', cloneBalance(), ctx({ diff: 'hard' })), e = missionWorld('usa2', cloneBalance(), ctx({ diff: 'easy' }));
    const f = n.r.foes[0];
    expect(h.w.def(f, 'tank').hp / n.w.def(f, 'tank').hp).toBeCloseTo(1.2); expect(h.w.def(f, 'tank').dmg / n.w.def(f, 'tank').dmg).toBeCloseTo(1.15);
    expect(h.w.def(0, 'tank').hp).toBe(n.w.def(0, 'tank').hp);
    expect(h.r.p.money).toBe(Math.round(n.r.p.money * 0.85)); expect(e.r.p.money).toBe(Math.round(n.r.p.money * 1.3));
    expect(missionSetup('usa2', ctx({ diff: 'hard' })).ai[0].diff).toBe('medium'); expect(missionSetup('mec2', ctx({ diff: 'easy' })).ai.map((a) => a.diff)).toEqual(['easy', 'medium', 'easy']);
    expect(h.r.lim(720)).toBeCloseTo(612); expect(e.r.lim(720)).toBeCloseTo(936);
    expect(h.r.wave(f, { squad: 4 }, [100, 100], [120, 120]).length).toBe(6); expect(e.r.wave(f, { squad: 4 }, [100, 100], [120, 120]).length).toBe(3);
  }, T);
});

describe('side missions', () => {
  it('are offered after their mission until the next one is played', () => {
    expect(offeredSides(['usa1']).map((d) => d.id)).toEqual(['sm_wire', 'sm_goatpath']);
    expect(offeredSides(['usa1', 'chn1']).map((d) => d.id)).toEqual(['sm_longwalk', 'sm_littlehawk']);
  });
  for (const d of sideDefs()) it(`${d.id} runs 60 s`, () => {
    const { w, r } = missionWorld(d.id);
    expect(r.live('team').length).toBeGreaterThan(0); run(w, 60);
    expect(r.info().goals.some((g) => !g.hidden)).toBe(true);
  }, T);
  it('sm_wire is won by destroying both relays', () => {
    const { w, r } = missionWorld('sm_wire');
    for (const b of r.live('relay') as Building[]) { b.collapseT = 0; } run(w, 30, () => !!r.info().result);
    expect(r.info().result).toBe('won');
  }, T);
  it('outcomes become effects and consequence lines of the next mission', () => {
    const won = sideEffects('chn1', { sm_wire: 'won', sm_goatpath: 'won' }), lost = sideEffects('chn1', { sm_wire: 'lost' }), skip = sideEffects('chn1', {});
    expect(won.fx.wavesDelayedBy).toBe(40); expect(won.lines).toEqual(['vo.sm_wire.101', 'vo.sm_goatpath.101']); expect(won.fx.flags).toEqual(['relayCut', 'ridgeScouted']);
    expect(lost.fx.wavesDelayedBy).toBe(-15); expect(skip.fx).toEqual({}); expect(skip.lines).toEqual([]);
    const { w, r } = missionWorld('chn1', cloneBalance(), ctx({ flags: won.fx.flags, fx: won.fx }));
    expect(r.live('ridgeTeam').length).toBe(2); expect(r.owns(r.point(64, 114))).toBe(true);
    run(w, 100); expect(r.flags.wave).toBeUndefined(); run(w, 12); expect(r.flags.wave).toBe(1);
  }, T);
  it('spotters weaken the gun parks and scouts pre-complete mec1 objectives', () => {
    const fx = sideEffects('usa2', { sm_spotters: 'won', sm_halo: 'won' }).fx, { w, r } = missionWorld('usa2', cloneBalance(), ctx({ fx }));
    const g = r.live('guns')[0] as Building; expect(g.hp[0]).toBeCloseTo(g.maxBlockHp * 0.6);
    expect(r.p.money).toBe(2500 + 500); run(w, 301); expect(r.flags.fxHelp0).toBe(1);
    const m = missionWorld('mec1', cloneBalance(), ctx({ fx: sideEffects('mec1', { sm_littlehawk: 'won' }).fx }));
    expect(m.r.st[m.r.goals.findIndex((x) => x.id === 'scouts')]).toBe('done');
  }, T);
});

describe('flags persist through saves', () => {
  it('campaign context and earned flags survive a full save/load', async () => {
    const fx = sideEffects('chn2', { sm_wetpowder: 'won' }).fx, { w, r } = missionWorld('chn2', cloneBalance(), ctx({ diff: 'hard', flags: ['causewaySaved', 'ridgeSilenced'], fx }));
    r.fire('objective:hero:done'); run(w, 2);
    const d = await unpack(await pack(saveWorld(w, r))), { mission } = loadWorld(d);
    expect(mission!.camp).toEqual(r.camp); expect(mission!.s.earned).toEqual(['dragonLived']); expect(mission!.s.trig).toEqual(r.s.trig);
    expect(mission!.goals.length).toBe(r.goals.length); expect(mission!.lim(100)).toBeCloseTo(85);
  }, T);
});
