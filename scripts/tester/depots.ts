import { MAPS, baseSupply } from '../../src/sim/maps';
for (const m of MAPS) {
  const deps = [...m.points.filter((p) => p[0] === 'supply').map(([, x, z]) => [x, z]), ...m.slots.map((_, i) => baseSupply(m, i))] as [number, number][];
  const rows = m.slots.map(([bx, bz], i) => { const d = deps.map(([x, z]) => Math.round(Math.hypot(x - bx, z - bz))).sort((a, b) => a - b); return `slot${i}: own ${Math.round(Math.hypot(baseSupply(m, i)[0] - bx, baseSupply(m, i)[1] - bz))} nearest ${d.slice(0, 3).join('/')}`; });
  let minPair = 1e9; for (let i = 0; i < deps.length; i++) for (let j = i + 1; j < deps.length; j++) minPair = Math.min(minPair, Math.hypot(deps[i][0] - deps[j][0], deps[i][1] - deps[j][1]));
  console.log(m.id, 'minDepotGap', Math.round(minPair), '\n  ' + rows.join('\n  '));
}
