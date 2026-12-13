import { isHero, type UnitKind } from '../sim/config';
import { emptyTally, type Tally } from '../sim/entities';
import { ICONS } from './icons';

export interface Totals {
  matches: number; wins: number; losses: number; time: number; campaign: number; cash: number; spent: number; captures: number; bldLost: number;
  winsBy: Record<string, number>; made: Record<string, number>; killed: Record<string, number>; lost: Record<string, number>; built: Record<string, number>; powers: Record<string, number>;
}
export interface Match { id: string; final: boolean; won: boolean; faction: string; time: number; campaign: boolean; cash: number; spent: number; tally: Tally }
export interface Earned { id: string; name: string; icon: string; label: string }
export interface Medal { id: string; name: string; desc: string; icon: string; tiers: number[]; value: (t: Totals, m: Match) => number; single?: boolean }

export const emptyTotals = (): Totals => ({ matches: 0, wins: 0, losses: 0, time: 0, campaign: 0, cash: 0, spent: 0, captures: 0, bldLost: 0, winsBy: {}, made: {}, killed: {}, lost: {}, built: {}, powers: {} });
export const emptyMatch = (): Match => ({ id: '', final: false, won: false, faction: '', time: 0, campaign: false, cash: 0, spent: 0, tally: emptyTally() });

const addRec = (a: Record<string, number>, b: Record<string, number>) => { const r = { ...a }; for (const [k, v] of Object.entries(b)) r[k] = (r[k] ?? 0) + v; return r; };
const sum = (r: Record<string, number>, keep: (k: string) => boolean = () => true) => Object.entries(r).reduce((s, [k, v]) => s + (keep(k) ? v : 0), 0);
const kinds = (r: Record<string, number>) => Object.keys(r).filter((k) => r[k] > 0).length;
const heroKey = (k: string) => isHero(k as UnitKind);
const lostIn = (m: Match) => sum(m.tally.lost);

// Folds a match into the totals. Only a final match counts games, wins and time; a live match adds just its counters.
export function addMatch(t: Totals, m: Match): Totals {
  const x = m.tally;
  const out: Totals = {
    ...t, cash: t.cash + m.cash, spent: t.spent + m.spent, captures: t.captures + x.captures, bldLost: t.bldLost + x.bldLost,
    made: addRec(t.made, x.made), killed: addRec(t.killed, x.killed), lost: addRec(t.lost, x.lost), built: addRec(t.built, x.built), powers: addRec(t.powers, x.powers),
  };
  if (!m.final) return out;
  return {
    ...out, matches: t.matches + 1, wins: t.wins + (m.won ? 1 : 0), losses: t.losses + (m.won ? 0 : 1), time: t.time + m.time,
    campaign: t.campaign + (m.campaign && m.won ? 1 : 0), winsBy: m.won ? addRec(t.winsBy, { [m.faction]: 1 }) : t.winsBy,
  };
}

export const MEDALS: Medal[] = [
  { id: 'tanks', name: 'Armoured Column', desc: 'Produce battle tanks', icon: 'tank', tiers: [100, 500, 1000], value: (t) => t.made.tank ?? 0 },
  { id: 'infantry', name: 'Boots on the Ground', desc: 'Produce rifle squads', icon: 'squad', tiers: [100, 500, 1000], value: (t) => t.made.squad ?? 0 },
  { id: 'artillery', name: 'Shell Shock', desc: 'Produce howitzers', icon: 'howitzer', tiers: [25, 100, 300], value: (t) => t.made.howitzer ?? 0 },
  { id: 'gunships', name: 'Eagles of War', desc: 'Produce attack helicopters', icon: 'heli', tiers: [25, 100, 300], value: (t) => t.made.heli ?? 0 },
  { id: 'mobilise', name: 'Total Mobilisation', desc: 'Produce units of any kind', icon: 'factory', tiers: [500, 2500, 10000], value: (t) => sum(t.made) },
  { id: 'legends', name: 'Legends Rise', desc: 'Deploy heroes', icon: '', tiers: [1, 5, 20], value: (t) => sum(t.made, heroKey) },
  { id: 'bodycount', name: 'Body Count', desc: 'Destroy enemy units', icon: 'sniper', tiers: [10, 100, 1000], value: (t) => sum(t.killed) },
  { id: 'tankhunter', name: 'Tank Hunter', desc: 'Destroy enemy battle tanks', icon: 'rocketpit', tiers: [25, 100, 300], value: (t) => t.killed.tank ?? 0 },
  { id: 'slayer', name: 'Giant Slayer', desc: 'Destroy enemy heroes', icon: '', tiers: [1, 5, 20], value: (t) => sum(t.killed, heroKey) },
  { id: 'flawless', name: 'Flawless Victory', desc: 'Win a match without losing a unit', icon: 'hq', tiers: [1], single: true, value: (t, m) => (m.final && m.won && lostIn(m) === 0 ? 1 : 0) },
  { id: 'blitz', name: 'Blitzkrieg', desc: 'Win a match in under 10 minutes', icon: 'jeep', tiers: [1], single: true, value: (t, m) => (m.final && m.won && m.time < 600 ? 1 : 0) },
  { id: 'cash', name: 'Cash Flow', desc: 'Earn money', icon: 'market', tiers: [50000, 500000, 2000000], value: (t) => t.cash },
  { id: 'quartermaster', name: 'Quartermaster', desc: 'Spend money', icon: 'truck', tiers: [50000, 500000, 2000000], value: (t) => t.spent },
  { id: 'builder', name: 'Master Builder', desc: 'Construct buildings', icon: 'barracks', tiers: [50, 250, 1000], value: (t) => sum(t.built) },
  { id: 'powers', name: 'Call It In', desc: 'Use commander powers', icon: 'barrage', tiers: [10, 50, 200], value: (t) => sum(t.powers) },
  { id: 'seasoned', name: 'Seasoned Commander', desc: 'Play matches', icon: 'radar', tiers: [5, 25, 100], value: (t) => t.matches },
  { id: 'victor', name: 'Victor', desc: 'Win matches', icon: 'techlab', tiers: [1, 10, 50], value: (t) => t.wins },
  { id: 'campaign', name: 'Campaign Veteran', desc: 'Win campaign missions', icon: 'emplacement', tiers: [1, 5, 15], value: (t) => t.campaign },
  { id: 'nations', name: 'Flag Bearer', desc: 'Win with every nation', icon: 'supplycenter', tiers: [1, 2, 3], value: (t) => kinds(t.winsBy) },
  { id: 'usa', name: 'Stars and Stripes', desc: 'Win with the United States', icon: 'turret', tiers: [5, 25, 100], value: (t) => t.winsBy.aegis ?? 0 },
  { id: 'china', name: 'Dragon Banner', desc: 'Win with China', icon: 'bunker', tiers: [5, 25, 100], value: (t) => t.winsBy.dominion ?? 0 },
  { id: 'mec', name: 'Crescent Command', desc: 'Win with the Middle East Coalition', icon: 'tunnel', tiers: [5, 25, 100], value: (t) => t.winsBy.militia ?? 0 },
];

export const TIER_NAMES = ['Bronze', 'Silver', 'Gold'];
// A medal with fewer than three tiers starts at Silver or Gold, so its label always means the same rank.
export const tierLabel = (md: Medal, i: number) => TIER_NAMES[TIER_NAMES.length - md.tiers.length + i];
export const reached = (md: Medal, v: number) => md.tiers.filter((x) => v >= x).length;

// Evaluates every medal against totals (plus an optional match), returns the new tier counts and the medals raised above `have`.
export function judge(t: Totals, m: Match, have: Record<string, number>): { medals: Record<string, number>; earned: Earned[] } {
  const medals: Record<string, number> = {}, earned: Earned[] = [];
  for (const md of MEDALS) {
    const prev = have[md.id] ?? 0, now = Math.max(prev, reached(md, md.value(t, m)));
    medals[md.id] = now;
    if (now > prev) earned.push({ id: md.id, name: md.name, icon: md.icon, label: tierLabel(md, now - 1) });
  }
  return { medals, earned };
}

export const medalIcon = (icon: string) => ICONS[icon] ?? '<b>★</b>';
