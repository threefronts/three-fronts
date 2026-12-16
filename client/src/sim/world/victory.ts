import type { World } from '../world';

export function checkVictory(w: World) {
  for (const p of w.players) {
    if (p.defeated || !w.buildingDefeat) continue;
    const standing = w.buildings.some((b) => b.owner === p.id && !b.dead) || w.units.some((u) => u.owner === p.id && u.alive && u.packed);
    if (!standing) {
      p.defeated = true; w.emit({ t: 'defeat', owner: p.id });
      for (const u of w.units) if (u.owner === p.id && u.alive) w.schedule(w.rng.range(0.5, 6), { k: 'kill', u });
    }
  }
  if (w.winner !== -2 || !w.autoWin) return;
  if (w.cfg.mutators?.koth) {
    const rigs = w.points.filter((p) => p.kind === 'rig');
    if (rigs.length) {
      const counts = new Map<number, number>();
      for (const r of rigs) if (r.owner >= 0) counts.set(r.owner, (counts.get(r.owner) ?? 0) + 1);
      let lead = -1;
      for (const [t, c] of counts) if (c > rigs.length / 2) { lead = t; break; }
      if (lead >= 0) {
        if (lead !== w.kothTeam) { w.kothTeam = lead; w.kothLeft = 180; }
        else if (--w.kothLeft <= 0) { w.winner = lead; return; }
      } else { w.kothTeam = -1; w.kothLeft = 180; }
    }
  }
  const alive = new Set(w.players.filter((p) => !p.defeated).map((p) => p.team));
  if (alive.size <= 1) w.winner = alive.size ? [...alive][0] : -1;
}
