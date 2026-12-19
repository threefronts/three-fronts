import { describe, expect, it } from 'vitest';
import { installAI } from '../src/ai/brain';
import { cloneBalance } from '../src/sim/config';
import { nextUid } from '../src/sim/entities';
import { World } from '../src/sim/world';
import { applyCmd, type SimCmd } from '../src/host/commands';
import { feed, type Entry } from '../src/host/replay';
import { saveWorld } from '../src/host/save';

const specs = [{ name: 'me', human: true, team: 0, faction: 'aegis' }, { name: 'ai', human: false, team: 1, faction: 'dominion' }];
const make = () => { const w = new World(specs, 1, cloneBalance(), 'valley'); installAI(w, [{ pid: 1, diff: 'hard' }]); w.stepVision(1); return w; };
const sig = (w: World) => `${w.rng.state}|${w.units.map((u) => `${u.id}:${u.x}:${u.z}:${u.hp}`).join(',')}|${w.players.map((p) => p.money).join(',')}`;
const TICKS = 120 * 30;

describe('replays', () => {
  it('replaying the logged commands and saves rebuilds the same match', () => {
    const uid = nextUid(), a = make(), log: Entry[] = [];
    const run = (t: number, c: SimCmd) => { log.push({ t, c }); applyCmd(a, c); };
    for (let t = 0; t < TICKS; t++) {
      const mine = a.units.filter((u) => u.owner === 0).map((u) => u.id);
      if (t % 300 === 150) run(t, { c: 'move', ids: mine, x: 100 + (t % 900) / 10, z: 120, attack: true });
      if (t === 900) run(t, { c: 'queue', pid: 0, kind: 'squad' });
      if (t === 1500) { log.push({ t, c: { c: 'save' } }); saveWorld(a); }
      a.step(1 / 30); a.events = [];
    }
    nextUid(uid);
    const b = make(); let i = 0;
    for (let t = 0; t < TICKS; t++) { i = feed(b, log, i); b.step(1 / 30); b.events = []; }
    expect(i).toBe(log.length);
    expect(sig(b)).toBe(sig(a));
  }, 120000);
});
