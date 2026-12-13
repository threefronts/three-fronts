import { isInf, type BuildingType } from '../../sim/config';
import { buildRequires } from '../../sim/factions';
import { missionLock } from '../../campaign/allow';
import { UF } from '../../host/protocol';
import { classic, costMult, factionOf, nameOf, paletteFor, type Ctx } from '../ctx';

export const BOLTS = [['armor', 'Armor Plates', UF.armor], ['rockets', 'Rocket Rack', UF.rockets], ['turbo', 'Turbo', UF.turbo]] as const;

export const buildLock = (c: Ctx, t: BuildingType) => {
  if (!paletteFor(c).includes(t)) return `Not available to ${factionOf(c)?.name ?? 'your faction'}`;
  const miss = buildRequires(factionOf(c)?.id ?? 'aegis', t, classic(c)).filter((r) => !c.client.buildings.some((x) => x.owner === c.me && x.state === 0 && x.type === r && x.construct >= 1));
  return missionLock(c.client.mission?.allow, 'buildings', t) || (miss.length ? `Requires ${miss.map((r) => nameOf(c, r)).join(' + ')}` : '');
};

export const buildBlock = (c: Ctx, t: BuildingType) => {
  const cost = Math.round(c.cfg.buildings[t].cost * (costMult(c)?.buildCost ?? 1));
  return buildLock(c, t) || ((c.client.players[c.me]?.money ?? 0) < cost ? `Need $${cost}` : '');
};

export const boltable = (c: Ctx, k: string) => !classic(c) && factionOf(c)?.id === 'militia' && !isInf(k as 'squad') && k !== 'builder' && k !== 'truck' && k !== 'convoy';

export const trainBuilding = (c: Ctx) => { const b = c.selB !== null ? c.client.bById.get(c.selB) : undefined; return b && b.owner === c.me && b.state === 0 && b.construct >= 1 ? b : undefined; };

export const occupants = (c: Ctx, id: number) => {
  const cl = c.client, b = cl.bById.get(id);
  return cl.units.filter((u) => u.owner === c.me && u.garrison && (b?.type === 'tunnel' ? cl.bById.get(u.garrison)?.type === 'tunnel' : u.garrison === id));
};
