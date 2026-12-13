import { describe, expect, it } from 'vitest';
import { MISSIONS } from '../src/campaign/missions';
import { allowOf, missionWorld, type Run } from '../src/campaign/mission';
import { NORMAL, type CampCtx } from '../src/campaign/difficulty';
import { cloneBalance } from '../src/sim/config';
import { unlocked, unlockList } from '../src/campaign/progress';
import { STORY } from '../src/campaign/story';
import type { Building, Unit } from '../src/sim/entities';
import type { World } from '../src/sim/world';

const run = (w: World, secs: number, stop = () => false) => { for (let t = 0; t < secs * 30 && !stop(); t++) w.step(1 / 30); };
const collapse = (w: World, b: Building) => { b.collapseT = 0; run(w, 30, () => b.collapsed); };
const hq = (w: World, pid: number) => w.buildings.find((b) => b.owner === pid && b.type === 'hq')!;
const give = (r: Run, type: 'bunker' | 'supplycenter' | 'factory' | 'barracks', x: number, z: number) => r.place(type, r.me, x, z)!;
const move = (u: Unit, x: number, z: number) => { u.x = u.px = x; u.z = u.pz = z; };
const T = 120000;
const ctx = (o: Partial<CampCtx>): CampCtx => ({ ...NORMAL, ...o });

describe('campaign missions', () => {
  for (const m of MISSIONS) it(`${m.id} runs 120 s and reports objectives`, () => {
    const { w, r } = missionWorld(m.id), info = r.info();
    expect(info.goals.some((g) => g.tier === 'primary' && !g.hidden)).toBe(true);
    expect(info.goals.every((g) => g.st === 'active')).toBe(true);
    expect(info.allow?.units).toBeDefined();
    run(w, 120);
    expect(w.time).toBeGreaterThan(119);
    expect(r.info().result).toBeUndefined();
  }, T);

  it('unlocks accumulate across the campaign', () => {
    expect(allowOf('usa1').units).toEqual(['squad', 'builder']);
    expect(allowOf('usa2').units).toContain('tank');
    expect(allowOf('mec1').buildings).toEqual([]);
    expect(allowOf('mec2').buildings).toContain('market');
  });

  it('the allow hook blocks locked tech in the sim', () => {
    const { w, r } = missionWorld('usa1'); r.p.money = 1e5;
    give(r, 'barracks', r.p.baseX + 30, r.p.baseZ); w.step(1 / 30);
    expect(w.queueUnit(0, 'squad')).toBe(true);
    expect(w.queueUnit(0, 'rpg')).toBe(false);
    expect(w.placeBuilding(0, 'supplycenter', r.p.baseX, r.p.baseZ + 40)).toBeNull();
    expect(w.allows(1, 'units', 'tank')).toBe(true);
  });

  it('objective chains reveal the next stage', () => {
    const { w, r } = missionWorld('usa1');
    expect(r.info().goals[1].hidden).toBe(true);
    give(r, 'barracks', r.p.baseX + 30, r.p.baseZ); run(w, 1);
    expect(r.st[0]).toBe('done'); expect(r.info().goals[1].hidden).toBe(false);
  });

  it('mission state survives a save/load round trip', () => {
    const { w, r } = missionWorld('chn1'); run(w, 30);
    const s = JSON.parse(JSON.stringify(r.save()));
    r.s.flags.wave = 99; r.load(s);
    expect(r.save()).toEqual(s);
  });
});

describe('campaign win/lose', () => {
  it('chn1 is won by fortifying and holding the pass', () => {
    const { w, r } = missionWorld('chn1');
    give(r, 'bunker', 130, 170); give(r, 'bunker', 160, 170); run(w, 1);
    expect(r.st[0]).toBe('done');
    w.time += 361; run(w, 1);
    expect(r.info().result).toBe('won'); expect(w.winner).toBe(0);
  }, T);

  it('chn1 is lost when the depot falls', () => {
    const { w, r } = missionWorld('chn1');
    collapse(w, r.live('depot')[0] as Building); run(w, 1);
    expect(r.info().result).toBe('lost'); expect(r.info().reason).toContain('depot');
  }, T);

  it('mec1 stealth: being seen raises the alarm', () => {
    const { w, r } = missionWorld('mec1');
    const p = r.live('pat1')[0] as Unit, u = r.live('team')[0] as Unit; move(u, p.x + Math.cos(p.heading) * 8, p.z + Math.sin(p.heading) * 8);
    run(w, 6, () => !!r.flags.alarm);
    expect(r.flags.alarm).toBe(1); expect(r.info().alarm).toBe(true);
  }, T);

  it('mec1 is won by sabotage and exfiltration', () => {
    const { w, r } = missionWorld('mec1');
    const u = r.live('team')[0] as Unit; move(u, 150, 182); run(w, 1);
    expect(r.st[0]).toBe('done');
    for (const b of r.live('fuel') as Building[]) collapse(w, b);
    expect(r.st[1]).toBe('done');
    const s = r.live('team')[0] as Unit; move(s, 44, 270); run(w, 1);
    expect(r.info().result).toBe('won');
  }, T);

  it('mec1 is lost when the strike team dies', () => {
    const { w, r } = missionWorld('mec1');
    for (const u of r.live('team') as Unit[]) w.killUnit(u, 1); run(w, 1);
    expect(r.info().result).toBe('lost'); expect(r.info().reason).toContain('strike team');
  }, T);

  it('chn2 is won by escort, hold, radar raid and the island HQ', () => {
    const { w, r } = missionWorld('chn2');
    move(r.live('vip')[0] as Unit, 228, 232); run(w, 1);
    expect(r.st[0]).toBe('done');
    r.point(228, 236).owner = 0; run(w, 92, () => r.st[1] === 'done');
    expect(r.st[1]).toBe('done'); run(w, 1);
    expect(r.live('cmdo').length).toBeGreaterThan(0);
    collapse(w, r.live('radar')[0] as Building); run(w, 1);
    expect(r.st[2]).toBe('done');
    collapse(w, hq(w, r.foes[0])); run(w, 1);
    expect(r.info().result).toBe('won'); expect(w.winner).toBe(0);
  }, T);

  it('usa2 fails when the artillery timer runs out', () => {
    const { w, r } = missionWorld('usa2');
    give(r, 'supplycenter', r.p.baseX + 40, r.p.baseZ - 30); give(r, 'factory', r.p.baseX + 10, r.p.baseZ - 46); run(w, 1);
    r.spawn('tank', 0, r.p.baseX + 20, r.p.baseZ - 20, 4); run(w, 1);
    expect(r.info().goals[2].hidden).toBe(false);
    w.time += 725; run(w, 1);
    expect(r.info().result).toBe('lost'); expect(r.info().reason).toContain('artillery');
    expect(r.info().goals.filter((g) => g.tier === 'primary').length).toBe(5);
  }, T);

  it('usa1 is lost when the HQ falls', () => {
    const { w, r } = missionWorld('usa1');
    collapse(w, hq(w, 0)); run(w, 2);
    expect(r.info().result).toBe('lost'); expect(r.info().reason).toContain('headquarters');
  }, T);
});

describe('campaign integration', () => {
  const KEYS = ['units', 'buildings', 'upgrades', 'powers'] as const;
  it('every mission from Fault Lines on still brings something new for its faction', () => {
    for (const m of MISSIONS.slice(6)) expect(unlockList(m).length, m.id).toBeGreaterThan(0);
    expect(allowOf('chn2').units).not.toContain('heli'); expect(allowOf('usa4', true).units).toContain('heli');
    expect(allowOf('mec3').buildings).not.toContain('dropzone'); expect(allowOf('mec5').buildings).toContain('dropzone');
  });
  it('unlocks never shrink along the braid', () => {
    for (let i = 1; i < MISSIONS.length; i++) for (const k of KEYS) expect(allowOf(MISSIONS[i].id, true)[k], `${MISSIONS[i].id} ${k}`).toEqual(expect.arrayContaining(allowOf(MISSIONS[i - 1].id, true)[k]!));
  });
  for (const m of MISSIONS) it(`${m.id} starts in a sane state`, () => {
    const { w, r } = missionWorld(m.id), ids = r.goals.map((g) => g.id);
    expect(ids.every(Boolean)).toBe(true); expect(new Set(ids).size).toBe(ids.length);
    expect(r.goals.some((g, k) => g.tier === 'primary' && r.visible(k))).toBe(true);
    expect(r.st.every((s) => s === 'active')).toBe(true);
    expect(r.units().length).toBeGreaterThan(0); expect(r.foes.some((f) => w.buildings.some((b) => b.owner === f && b.type === 'hq'))).toBe(true);
    for (const g of r.goals) if (g.at) for (const v of g.at) expect(v, `${m.id} ${g.id}`).toBeGreaterThanOrEqual(0), expect(v).toBeLessThanOrEqual(w.size);
    for (const [n, p] of Object.entries(STORY.missions.find((s) => s.id === m.id)!.places)) for (const v of p) expect(v, `${m.id} place ${n}`).toBeLessThanOrEqual(w.size + 10);
    for (const t of ['hero', 'aa', 'towers', 'officers', 'gen', 'battery', 'cell', 'cmdo', 'team'] as const) if (r.total(t)) expect(r.live(t).length, `${m.id} ${t}`).toBe(r.total(t));
    if (m.base !== false) expect(w.allowed?.buildings?.length).toBeGreaterThan(0);
  });
});

describe('dynamic maps and scripted support', () => {
  it('sm_cutline starts in a small playable rect that cannot be left', () => {
    const { w, r } = missionWorld('sm_cutline'), team = r.live('team') as Unit[];
    w.orderMove(team, 260, 150); run(w, 20);
    for (const u of team) expect(u.x).toBeLessThanOrEqual(171);
  });
  it('sm_cutline cuts the bridge and widens the playable area when the garrison falls', () => {
    const { w, r } = missionWorld('sm_cutline'), team = r.live('team') as Unit[];
    for (const u of r.live('guard') as Unit[]) w.killUnit(u, 1);
    run(w, 1);
    expect(r.st[0]).toBe('done');
    expect(w.terrain.heightAt(152, 144)).toBeLessThan(w.terrain.waterLevel);
    expect(r.s.banners.some((b) => b.text.includes('whole valley'))).toBe(true);
    w.orderMove(team, 240, 250); run(w, 15);
    expect(team.some((u) => u.x > 171 || u.z > 180)).toBe(true);
  }, T);
  it('sm_cutline schedules drops and air strikes on their timers', () => {
    const { w, r } = missionWorld('sm_cutline');
    run(w, 41); expect(r.flags.sup1).toBe(1); expect(r.flags.sup0).toBeUndefined();
    run(w, 25); expect(r.flags.sup0).toBe(1);
  });
  it('usa5 opens with the bridge already down when the Ashford cut carried over', () => {
    const plain = missionWorld('usa5'), cut = missionWorld('usa5', cloneBalance(), ctx({ flags: ['bridgeCut'] }));
    run(plain.w, 1); run(cut.w, 1);
    expect(plain.w.terrain.heightAt(160, 160)).toBeGreaterThan(cut.w.terrain.waterLevel);
    expect(cut.w.terrain.heightAt(160, 160)).toBeLessThan(cut.w.terrain.waterLevel);
  });
});

describe('soft-lock and branch fixes', () => {
  it('a tagged reach objective fails when its whole tag is dead', () => {
    const { w, r } = missionWorld('chn5');
    for (const u of r.live('cmdo') as Unit[]) w.killUnit(u, 1);
    run(w, 1);
    expect(r.st[r.goals.findIndex((g) => g.id === 'bao')]).toBe('failed');
  }, T);
  it('usa2 pilot is shielded until the team reaches her, then the squads come', () => {
    const { w, r } = missionWorld('usa2');
    w.time = 361; run(w, 1);
    const pilot = r.live('pilot') as Unit[]; expect(pilot.length).toBe(1); expect(pilot[0].inv).toBe(true);
    run(w, 60); expect(r.live('pilot').length).toBe(1); expect(r.flags.pilotWave).toBeUndefined();
    const [x, z] = [pilot[0].x, pilot[0].z]; const t = r.units()[0]; t.x = x; t.z = z;
    run(w, 1);
    expect(r.flags.pilotWave).toBe(1); expect(pilot[0].inv).toBe(false);
  }, T);
  it('unlocks are by act: one stuck faction does not lock the others', () => {
    expect(unlocked(3, ['usa1', 'mec1'])).toBe(true);
    expect(unlocked(4, ['usa1', 'mec1'])).toBe(false);
    expect(unlocked(3, ['usa1', 'chn1'])).toBe(true);
    expect(unlocked(9, ['usa1', 'chn1', 'mec1', 'usa2', 'chn2', 'mec2'])).toBe(false);
    expect(unlocked(15, ['usa5', 'chn5'])).toBe(false);
  });
  it('the cheapest ending conditions are each one objective', () => {
    expect(STORY.endings.find((e) => e.id === 'sunrise')!.when).toEqual(['cellTracked']);
    expect(STORY.endings.find((e) => e.id === 'three_keys')!.when).toEqual(['allyStood']);
  });
  it('the camera clamp reports the play rect for campaign side ops', () => {
    const { r } = missionWorld('sm_cutline');
    expect(r.info().env?.play).toEqual([40, 110, 170, 180]);
  });
});
