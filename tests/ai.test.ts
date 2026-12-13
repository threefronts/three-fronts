import { describe, expect, it } from 'vitest';
import { AIPlayer, installAI } from '../src/ai/brain';
import { HERO } from '../src/sim/config';
import { World } from '../src/sim/world';

describe('AI uses the new content', () => {
  it('hard AI builds its income building (China: Commune Farm), researches and fields its hero when rich', () => {
    const w = new World([{ name: 'ai', human: false, team: 0, faction: 'dominion' }, { name: 'idle', human: true, team: 1 }], 5, undefined, 'valley'); w.emitFx = false;
    installAI(w, [{ pid: 0, diff: 'hard' }]);
    const ai = w.ais[0] as AIPlayer, p = w.players[0], market = () => w.buildings.some((b) => b.owner === 0 && b.type === 'farm' && b.done);
    expect(ai.phase).toMatch(/^(balanced|rush|turtle|air|tech) (gather|attack)$/);
    while (w.time < 600 && !(market() && p.upgrades.size && w.heroOf(0))) { if (w.tickN % 30 === 0) p.money = Math.max(p.money, 20000); w.step(1 / 30); }
    expect(market()).toBe(true);
    expect(p.upgrades.size).toBeGreaterThan(0);
    expect(w.heroOf(0)?.kind).toBe(HERO.dominion);
  }, 120000);
});
