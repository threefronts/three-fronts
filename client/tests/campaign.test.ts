import { describe, expect, it } from 'vitest';
import { missionWorld, play } from '../scripts/tester/campaign';
import { missionInfo } from '../src/campaign/missions';
import { loadWorld, pack, saveWorld, unpack } from '../src/host/save';
import { recordWin, loadProgress, unlocked } from '../src/campaign/progress';
import { getMission } from '../src/campaign/missions';

const T = 240000;
const step = (w: ReturnType<typeof missionWorld>, secs: number) => { for (let i = 0; i < secs * 30; i++) w.step(1 / 30); };

describe('campaign', () => {
  it('usa1: holding, rigging and blowing the bridge wins and writes carry-over flags', () => {
    const { info, w } = play('usa1');
    expect(info.result).toBe('won');
    expect(w.bridges[0].down).toBe(true);
    expect(info.flags['usa1.stay']).toBeGreaterThan(0);
    expect(info.flags['usa1.intel']).toBe(1);
  }, T);

  it('usa1: an idle player never wins', () => {
    expect(play('usa1', {}, { idle: true, max: 600 }).info.result).not.toBe('won');
  }, T);

  it('usa2: the stay-behind team starts garrisoned and the mission can be won with carry-over', () => {
    const camp = { 'usa1.stay': 2, 'usa1.intel': 1 }, w = missionWorld('usa2', camp);
    expect(w.units.filter((u) => u.owner === 0 && u.garrison).length).toBe(2);
    expect(play('usa2', camp).info.result).toBe('won');
  }, T);

  it('airlift: needs vision, cannot be commanded, lands its 4 troops and flies home', () => {
    const w = missionWorld('usa2'); w.players[0].cd.airlift = 0; w.stepVision(1);
    expect(w.usePower(0, 'airlift', 206, 228)).toBe(false);
    expect(w.usePower(0, 'airlift', 50, 222)).toBe(true);
    const lift = w.lifts[0].v;
    expect(lift.locked).toBe(true);
    step(w, 60);
    expect(lift.alive).toBe(false);
    expect(w.units.filter((u) => u.owner === 0 && (u.kind === 'rpg' || u.kind === 'squad') && Math.hypot(u.x - 50, u.z - 222) < 25).length).toBeGreaterThanOrEqual(4);
  }, T);

  it('a saved mission resumes its script', async () => {
    const w = missionWorld('usa1'); step(w, 40);
    const back = loadWorld(await unpack(await pack(saveWorld(w)))).w;
    expect(missionInfo(back)?.id).toBe('usa1');
    step(back, 60);
    expect(missionInfo(back)!.log.length).toBeGreaterThan(missionInfo(w)!.log.length);
  }, T);

  it('progress unlocks usa2 after usa1 and keeps the latest flags', () => {
    const mem = new Map<string, string>(), store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) } as Storage;
    recordWin('usa1', { 'usa1.stay': 1 }, store); recordWin('usa1', { 'usa1.home': 7 }, store);
    expect(loadProgress(store).flags).toEqual({ 'usa1.home': 7 });
    expect(unlocked(getMission('usa2')!, loadProgress(store))).toBe(true);
  });
});
