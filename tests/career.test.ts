import { describe, expect, it } from 'vitest';
import { cloneBalance } from '../src/sim/config';
import { emptyTally } from '../src/sim/entities';
import { loadWorld, saveWorld } from '../src/host/save';
import { World } from '../src/sim/world';
import { loadCareer, recordMatch } from '../src/ui/career';
import { addMatch, emptyMatch, emptyTotals, judge, type Match } from '../src/ui/medals';

const store = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as unknown as Storage;
};
const match = (over: Partial<Match> = {}): Match => ({ ...emptyMatch(), id: 'm1', final: true, won: true, faction: 'aegis', time: 900, ...over });

describe('career', () => {
  it('merges a finished match exactly once, even when its save is loaded again', () => {
    const s = store();
    const t = emptyTally(); t.made.tank = 3;
    recordMatch(match({ tally: t }), s);
    expect(recordMatch(match({ tally: t }), s)).toBeNull();
    const c = loadCareer(s);
    expect(c.totals.matches).toBe(1);
    expect(c.totals.made.tank).toBe(3);
  });

  it('a live (non-final) match adds counters but not games or wins', () => {
    const t = addMatch(emptyTotals(), match({ final: false, tally: { ...emptyTally(), made: { tank: 2 } } }));
    expect(t.made.tank).toBe(2);
    expect(t.matches).toBe(0);
    expect(t.wins).toBe(0);
  });

  it('tiers follow the lifetime totals', () => {
    const t = { ...emptyTotals(), made: { tank: 500 } };
    const r = judge(t, emptyMatch(), {});
    expect(r.medals.tanks).toBe(2);
    expect(r.earned.find((e) => e.id === 'tanks')?.label).toBe('Silver');
    expect(r.medals.infantry).toBe(0);
  });

  it('single-match medals only fire on the final match they describe', () => {
    const flawless = match({ won: true });
    expect(judge(emptyTotals(), flawless, {}).medals.flawless).toBe(1);
    expect(judge(emptyTotals(), match({ won: true, tally: { ...emptyTally(), lost: { tank: 1 } } }), {}).medals.flawless).toBe(0);
    expect(judge(emptyTotals(), match({ final: false }), {}).medals.flawless).toBe(0);
  });

  it('a corrupt or foreign-version career starts fresh', () => {
    const s = store();
    s.setItem('bf.career', '{not json');
    expect(loadCareer(s).totals.matches).toBe(0);
    s.setItem('bf.career', JSON.stringify({ v: 99, totals: { matches: 5 } }));
    expect(loadCareer(s).totals.matches).toBe(0);
  });

  it('a save without per-player tallies loads with empty counters', () => {
    const w = new World([{ name: 'a', human: true, team: 0, faction: 'aegis' }, { name: 'b', human: false, team: 1, faction: 'dominion' }], 7, cloneBalance(), 'valley');
    const d = saveWorld(w);
    for (const p of d.world.players) delete p.tally;
    const { w: r } = loadWorld(d);
    expect(r.players[0].tally).toEqual(emptyTally());
    expect(r.id).toBe(w.id);
  }, 30000);
});
