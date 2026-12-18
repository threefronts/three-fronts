import { describe, expect, it } from 'vitest';
import { World } from '../src/sim/world';

const mk = () => { const w = new World([{ name: 'a', human: true, team: 0, faction: 'aegis' }, { name: 'b', human: false, team: 1, faction: 'dominion' }], 3); w.emitFx = false; return w; };
const fly = (w: World) => { let shells = 0; const s = w.schedule.bind(w); w.schedule = (d, e) => { if (e.k === 'shell') shells++; s(d, e); }; for (let i = 0; i < 30 * 60 && w.sorties.length; i++) w.step(1 / 30); return shells; };

describe('air sorties', () => {
  it('carpet bomber launches from the map edge nearest the HQ, bombs the line and leaves', () => {
    const w = mk(), hq = w.buildings.find((b) => b.owner === 0 && b.type === 'hq')!, c = w.size / 2;
    w.unleashPower(0, 'carpet', c - 30, c, c + 30, c);
    const v = w.sorties[0].v, edge = Math.min(v.x, v.z, w.size - v.x, w.size - v.z);
    expect(v.kind).toBe('bomber'); expect(edge).toBeLessThan(5);
    expect(Math.hypot(v.x - hq.cx, v.z - hq.cz)).toBeLessThan(Math.min(hq.cx, hq.cz, w.size - hq.cx, w.size - hq.cz) + 1);
    expect(fly(w)).toBe(w.cfg.powers.carpet.bombs); expect(v.alive).toBe(false);
  });

  it('a shot-down strafing gunship stops firing', () => {
    const w = mk(), c = w.size / 2;
    w.unleashPower(0, 'strafe', c - 30, c, c + 30, c);
    w.sorties[0].v.hp = 1; for (let i = 0; i < 4; i++) w.spawnUnit('aa', 1, c - 20 + i * 3, c + 15);
    expect(fly(w)).toBeLessThan(w.cfg.powers.strafe.bombs);
  });

  it('needs a standing HQ', () => {
    const w = mk(); w.allowed = { pid: 0, powers: ['carpet'] } as never;
    expect(w.canPower(0, 'carpet')).toBe(true);
    for (const b of w.buildings) if (b.owner === 0 && b.type === 'hq') b.collapsed = true;
    expect(w.canPower(0, 'carpet')).toBe(false);
  });
});
