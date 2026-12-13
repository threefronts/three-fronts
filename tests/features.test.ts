import { describe, expect, it } from 'vitest';
import { NORMAL } from '../src/campaign/difficulty';
import { along, length, livePlaces } from '../src/campaign/features';
import { earn, holdNear, ownIn, race, restraint } from '../src/campaign/objectives';
import { designDefs, missionFromDesign } from '../src/campaign/fromDesign';
import { getMission, missionSetup, missionWorld, type Run } from '../src/campaign/mission';
import { daylight } from '../src/sim/daycycle';
import type { Building, Unit } from '../src/sim/entities';
import { loadWorld, pack, saveWorld, unpack } from '../src/host/save';
import type { World } from '../src/sim/world';

const T = 240000;
const run = (w: World, secs: number, stop = () => false) => { for (let t = 0; t < secs * 30 && !stop(); t++) w.step(1 / 30); };
const units = (r: Run, tag: string) => r.live(tag) as Unit[];
const hash = (w: World, r: Run) => JSON.stringify([w.time, w.rng.state, w.terrain.waterLevel, w.visionK, w.cfg.cycle, w.units.map((u) => [u.id, u.owner, u.team, u.x, u.z, u.hp, u.inv]), w.players.map((p) => [p.team, p.money]), r.info().goals.map((g) => g.st), r.s.flags]);
// Save, keep running the original, then load and replay: the uid counter is module-global, so the copy must run second.
const sameAfterLoad = async (w: World, r: Run, secs: number) => {
  const d = await unpack(await pack(saveWorld(w, r))); run(w, secs); const a = hash(w, r);
  const { w: w2, mission } = loadWorld(d); w2.emitFx = false; run(w2, secs); expect(hash(w2, mission!)).toBe(a);
};
const finish = (r: Run, i: number) => { r.s.st[i] = 'done'; r.fire(`objective:${i}:done`); };

describe('design missions compile and run', () => {
  for (const d of designDefs()) it(`${d.id} runs 60 s`, () => {
    const { w, r } = missionWorld(d.id), info = r.info();
    expect(getMission(d.id)?.id).toBe(d.id);
    expect(info.goals.length).toBeGreaterThan(2); expect(info.goals.some((g) => g.tier === 'primary' && !g.hidden)).toBe(true);
    if (d.base) expect(info.allow?.buildings?.length).toBeGreaterThan(0);
    run(w, 60);
    expect(r.info().result).toBeUndefined();
  }, T);

  it('red1 picks the faction: player takes that beach, the picked army drops out of the allies', () => {
    const camp = { ...NORMAL, flags: ['pick:dominion'] }, { specs } = missionSetup('red1', camp);
    expect(specs[0]).toMatchObject({ faction: 'dominion', slot: 1 });
    expect(specs.map((s) => s.name)).not.toContain('PLA Expedition (Lan)');
    expect(missionFromDesign('red1').faction).toBe('aegis');
    const { r } = missionWorld('red1', undefined, camp);
    expect(r.m.faction).toBe('dominion'); expect(livePlaces(r).beach).toEqual([r.p.baseX, r.p.baseZ]);
  });
});

describe('team flip, defection, invulnerability', () => {
  it('chn3: when the cell reaches the gate Gao flips to the enemy team and takes the truck', () => {
    const { w, r } = missionWorld('chn3'), gao = 2, cell = units(r, 'cell')[0];
    expect(w.players[gao].team).toBe(0); expect(r.foes).not.toContain(gao);
    finish(r, 0); run(w, 1);
    expect(w.players[gao].team).toBe(1); expect(r.foes).toContain(gao);
    expect(cell.owner).toBe(gao); expect(cell.team).toBe(1);
    expect(w.units.filter((u) => u.owner === gao).every((u) => u.team === 1)).toBe(true);
    expect(r.flags.wake2).toBe(1);
  });

  it('usa3: killing an officer jeep hands his group to the player', () => {
    const { w, r } = missionWorld('usa3');
    expect(units(r, 'groupA').every((u) => u.owner === 1)).toBe(true);
    w.killUnit(units(r, 'officerA')[0], 0); run(w, 1);
    expect(units(r, 'groupA').every((u) => u.owner === 0 && u.team === 0)).toBe(true);
    expect(units(r, 'groupB').every((u) => u.owner === 1)).toBe(true);
    expect(r.flags['@event:defect']).toBeGreaterThan(0);
  });

  it('an invulnerable unit ignores damage; an escape shields and removes it', () => {
    const { w, r } = missionWorld('usa3'), [h] = units(r, 'transport');
    h.inv = true; w.damageUnit(h, 1e6, 0); expect(h.alive).toBe(true);
    finish(r, 0); r.s.rev[1] = w.time; r.fire('objective:1:reveal'); run(w, 92);
    expect(r.flags['esc:transport']).toBeGreaterThan(0); expect(units(r, 'transport').every((u) => u.inv)).toBe(true);
  }, T);
});

describe('train', () => {
  const path: [number, number][] = [[0, 0], [10, 0], [10, 10]];
  it('walks a polyline by arc length', () => {
    expect(length(path)).toBe(20);
    expect(along(path, 15)).toEqual([10, 5, Math.PI / 2]);
    expect(along(path, -5).slice(0, 2)).toEqual([-5, 0]);
    expect(along(path, 99).slice(0, 2)).toEqual([10, 10]);
  });

  it('mec4: cars follow the rail, the engine is shielded, a blown bridge stops it', async () => {
    const { w, r } = missionWorld('mec4');
    run(w, 121); expect(r.flags['train:st']).toBe(1);
    const cars = units(r, 'train'); expect(cars.length).toBe(7); expect(cars[0].inv).toBe(true);
    const d0 = r.flags['train:d']; run(w, 10); expect(r.flags['train:d']).toBeCloseTo(d0 + 10, 0);
    expect(Math.hypot(cars[0].x - cars[1].x, cars[0].z - cars[1].z)).toBeCloseTo(8, 0);
    w.damageUnit(cars[0], 1e6, 0); expect(cars[0].alive).toBe(true);
    const [b] = r.live('bridgeW') as Building[]; b.collapseT = 0; run(w, 6);
    await sameAfterLoad(w, r, 120);
    expect(r.flags['train:st']).toBe(2); expect(r.st[0]).toBe('done'); expect(cars[0].inv).toBe(false);
    expect(Math.hypot(cars[0].x - 110, cars[0].z - 270)).toBeLessThan(25);
  }, T);

  it('mec4: holding the junction switch diverts the train into the siding', () => {
    const { w, r } = missionWorld('mec4');
    r.spawn('squad', r.me, 200, 230, 2); run(w, 12);
    expect(r.flags.switch).toBe(1);
    r.flags['train:d'] = 0; run(w, 110);
    for (let t = 0; t < 400 && r.flags['train:st'] === 1; t++) { r.flags['train:d'] += 2; run(w, 0.5); }
    expect(r.flags['train:br']).toBe(1); expect(r.flags['train:st']).toBe(2);
    expect(Math.hypot(units(r, 'train')[0].x - 210, units(r, 'train')[0].z - 300)).toBeLessThan(2);
  }, T);
});

describe('flood, weather, dawn, power', () => {
  it('usa4: the riverbed floods on the shared clock, drowns and blocks, recedes, survives a save', async () => {
    const { w, r } = missionWorld('usa4'), wl = w.terrain.waterLevel;
    let low: [number, number] | null = null;
    for (let z = 10; z < w.size - 10 && !low; z += 4) for (let x = 10; x < w.size - 10 && !low; x += 4) { const h = w.terrain.heightAt(x, z); if (h > wl + 0.5 && h < wl + 3) low = [x, z]; }
    expect(low).not.toBeNull();
    run(w, 149); expect(w.terrain.waterLevel).toBe(wl);
    const [u] = r.spawn('tank', r.me, ...low!); u.x = u.px = low![0]; u.z = u.pz = low![1];
    run(w, 2); expect(w.terrain.waterLevel).toBeCloseTo(wl + 4.5); expect(r.flags.flood).toBe(1);
    expect(w.nav.isBlocked(0, ...low!)).toBe(true); expect(u.hp).toBeLessThan(u.maxHp);
    await sameAfterLoad(w, r, 30);
    expect(w.terrain.waterLevel).toBe(wl); expect(r.flags.flood).toBe(0);
  }, T);

  it('mec3: the sandstorm cuts vision for its window', () => {
    const { w, r } = missionWorld('mec3');
    run(w, 241); expect(w.visionK).toBeCloseTo(0.4); expect(r.flags['@event:storm']).toBeGreaterThan(0);
    run(w, 30); expect(w.visionK).toBe(1);
  }, T);

  it('usa5: night until the hold is done, then a forced dawn; a dead generator silences its turret line', () => {
    const { w, r } = missionWorld('usa5');
    expect(daylight(w.cfg.cycle, w.time)).toBeLessThan(0.1);
    const line = r.live('line0') as Building[]; expect(line.length).toBeGreaterThan(0);
    (r.live('gen0')[0] as Building).collapseT = 0; run(w, 8);
    expect(line.every((b) => b.cd >= 0.25)).toBe(true); expect(r.flags['pw:gen0']).toBe(1);
    expect((r.live('line1') as Building[]).some((b) => b.cd < 0.25) || r.live('line1').length === 0).toBe(true);
    finish(r, 0); run(w, 1); expect(r.flags.dawn).toBe(1);
    run(w, 25); expect(r.flags.dawn).toBe(2); expect(daylight(w.cfg.cycle, w.time)).toBeGreaterThan(0.95); expect(daylight(w.cfg.cycle, w.time + 600)).toBeGreaterThan(0.95);
  }, T);
});

describe('objective types', () => {
  const at = (r: Run, i = 0) => { r.i = i; r.s.rev[i] = r.w.time; };
  it('earn counts income, not cash on hand', () => {
    const { r } = missionWorld('mec3'), p = earn(1000); at(r);
    expect(p.test(r)).toBeUndefined(); r.p.money += 600; r.p.spent += 600; r.p.money -= 600; expect(p.test(r)).toBeUndefined();
    r.p.money += 500; expect(p.test(r)).toBe('done');
  });
  it('race: first owner of the point decides', () => {
    const { w, r } = missionWorld('usa4'), p = race(192, 150, 1), pt = r.point(192, 150); at(r);
    expect(p.test(r)).toBeUndefined(); pt.owner = w.players[1].team; expect(p.test(r)).toBe('failed'); pt.owner = r.team; expect(p.test(r)).toBe('done');
  });
  it('restraint counts only our kills of that player', () => {
    const { w, r } = missionWorld('usa3'), p = restraint(1, 1); at(r);
    const foe = r.units(1).slice(0, 3);
    expect(p.test(r)).toBeUndefined(); w.killUnit(foe[0], 0); w.killUnit(foe[1], -1); expect(p.test(r)).toBeUndefined();
    w.killUnit(foe[2], 0); expect(p.test(r)).toBe('failed');
  });
  it('ownIn needs finished markets in distinct zones; holdNear needs adjacency for T seconds', () => {
    const { w, r } = missionWorld('mec3'), p = ownIn([[100, 120], [176, 290]], 30, 2); at(r);
    expect(p.test(r)).toBeUndefined();
    for (const z of [[100, 120], [176, 290]] as [number, number][]) r.place('market', r.me, ...z);
    expect(p.test(r)).toBe('done');
    const [t] = r.spawn('truck', 1, 150, 150, 1, 'tgt'), h = holdNear('tgt', 1); at(r, 1); r.dt = 0.5;
    expect(h.test(r)).toBeUndefined(); r.spawn('squad', r.me, 152, 150); expect(h.test(r)).toBeUndefined(); expect(h.test(r)).toBe('done');
    w.killUnit(t, 0); r.mem = 0; expect(h.test(r)).toBe('failed');
  });
  it('mec3 caravans run between owned oases and count deliveries', () => {
    const { w, r } = missionWorld('mec3');
    for (const z of [[176, 70], [290, 176]] as [number, number][]) r.place('market', r.me, ...z);
    run(w, 92); const [c] = units(r, 'caravan'); expect(c).toBeDefined();
    c.x = c.px = 290; c.z = c.pz = 176; const m = r.p.money; run(w, 1);
    expect(r.flags['caravan:n']).toBe(1); expect(r.p.money).toBeGreaterThan(m + 240);
  }, T);
});

describe('hero-only corridor', () => {
  it('red1: non-heroes are held at the corridor edge, heroes walk through', () => {
    const { w, r } = missionWorld('red1');
    const [s] = r.spawn('squad', r.me, 200, 282), [h] = r.spawn('titan', r.me, 201, 282);
    const [t] = r.spawn('squad', r.me, 200, 262); w.orderMove([t], 200, 240);
    w.orderMove([s], 200, 240); w.orderMove([h], 201, 240); run(w, 20);
    expect(s.z).toBeGreaterThan(270); expect(t.z).toBeGreaterThan(258); expect(h.z).toBeLessThan(250);
  }, T);
});
