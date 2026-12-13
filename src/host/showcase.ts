import type { UnitKind } from '../sim/config';
import type { World } from '../sim/world';

const ARMY: UnitKind[] = ['tank', 'tank', 'tank', 'squad', 'squad', 'squad', 'rpg', 'rpg', 'jeep', 'aa'];
const MARCH_SHARE = 0.35, RANKS = 5, SPACING = 5;

export function stageShowcase(w: World) {
  const mid = w.size / 2;
  for (const p of w.players) {
    const dx = mid - p.baseX, dz = mid - p.baseZ, l = Math.hypot(dx, dz) || 1, fx = dx / l, fz = dz / l;
    const cx = p.baseX + dx * MARCH_SHARE, cz = p.baseZ + dz * MARCH_SHARE;
    const army = ARMY.map((kind, i) => {
      const across = (i % RANKS - (RANKS - 1) / 2) * SPACING, back = -Math.floor(i / RANKS) * SPACING;
      return w.spawnUnit(kind, p.id, cx - fz * across + fx * back, cz + fx * across + fz * back);
    });
    const foe = w.players.filter((o) => o.team !== p.team).sort((a, b) => Math.hypot(a.baseX - p.baseX, a.baseZ - p.baseZ) - Math.hypot(b.baseX - p.baseX, b.baseZ - p.baseZ))[0];
    if (foe) w.orderMove(army, foe.baseX, foe.baseZ, true);
  }
}
