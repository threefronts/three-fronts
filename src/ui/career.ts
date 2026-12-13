import type { SimClient } from '../client/client';
import { MEDALS, addMatch, emptyMatch, emptyTotals, judge, medalIcon, tierLabel, type Earned, type Match, type Totals } from './medals';

const KEY = 'bf.career', VERSION = 1, KEEP = 25;
export interface Career { totals: Totals; medals: Record<string, number>; merged: string[] }

// Tolerant of missing or corrupt data: anything unreadable starts a fresh career.
export function loadCareer(store: Storage = localStorage): Career {
  const base = emptyTotals();
  try {
    const o = JSON.parse(store.getItem(KEY) ?? 'null');
    if (o?.v === VERSION) {
      const totals = Object.fromEntries(Object.keys(base).map((k) => [k, o.totals?.[k] ?? base[k as keyof Totals]])) as unknown as Totals;
      return { totals, medals: o.medals ?? {}, merged: Array.isArray(o.merged) ? o.merged : [] };
    }
  } catch { /* corrupt: start over */ }
  return { totals: base, medals: {}, merged: [] };
}

// Merges a finished match into the lifetime record exactly once. Returns the medals it raised, or null if the match was already merged.
export function recordMatch(m: Match, store: Storage = localStorage): Earned[] | null {
  const c = loadCareer(store);
  if (c.merged.includes(m.id)) return null;
  const totals = addMatch(c.totals, m), r = judge(totals, m, c.medals);
  store.setItem(KEY, JSON.stringify({ v: VERSION, totals, medals: r.medals, merged: [...c.merged, m.id].slice(-KEEP) }));
  return r.earned;
}

export function endMatch(cl: SimClient, pid: number, won: boolean): Earned[] {
  const me = cl.players[pid];
  return recordMatch({ id: cl.matchId, final: true, won, faction: cl.setup[pid]?.faction ?? '', time: cl.time, campaign: !!cl.mission, cash: me.earned, spent: me.spent, tally: me.tally }) ?? [];
}

const n = (x: number) => Math.round(x).toLocaleString('en-US');
const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
const pips = (md: { tiers: number[] }, have: number) => md.tiers.map((_, i) => `<i class="${i < have ? 'on' : ''}"></i>`).join('');

export function careerHtml(c: Career = loadCareer()) {
  const t = c.totals, time = `${Math.floor(t.time / 3600)}h ${Math.floor((t.time % 3600) / 60)}m`;
  const stats: [string, string][] = [
    ['Matches', n(t.matches)], ['Victories', n(t.wins)], ['Defeats', n(t.losses)], ['Time in battle', time],
    ['Cash earned', '$' + n(t.cash)], ['Cash spent', '$' + n(t.spent)], ['Units built', n(sum(t.made))], ['Kills', n(sum(t.killed))],
    ['Units lost', n(sum(t.lost))], ['Structures built', n(sum(t.built))], ['Structures lost', n(t.bldLost)], ['Points captured', n(t.captures)],
    ['Powers used', n(sum(t.powers))], ['Campaign wins', n(t.campaign)],
  ];
  const cards = MEDALS.map((md) => {
    const have = c.medals[md.id] ?? 0, v = md.value(t, emptyMatch()), next = md.tiers[have];
    const tier = have ? tierLabel(md, have - 1).toLowerCase() : 'locked';
    const progress = md.single ? '<small class="pg">Single match</small>'
      : next ? `<div class="bar"><i style="width:${Math.min(100, (v / next) * 100).toFixed(1)}%"></i></div><small class="pg">${n(Math.min(v, next))} / ${n(next)}</small>`
      : '<small class="pg">Complete</small>';
    return `<div class="mcard ${tier}"><span class="medal ${tier}">${medalIcon(md.icon)}</span><div><b>${md.name}</b><small>${md.desc}</small><div class="pips">${pips(md, have)}</div>${progress}</div></div>`;
  }).join('');
  return `<div class="career"><h2>Career</h2><p class="csub">Lifetime record across every match you commanded</p>
    <div class="cstats">${stats.map(([k, x]) => `<div><small>${k}</small><b>${x}</b></div>`).join('')}</div>
    <div class="cmedals">${cards}</div></div>`;
}

export const newMedalsHtml = (e: Earned[]) => e.length
  ? `<div class="mnew medals"><b>Medals earned</b>${e.map((x) => `<span class="mchip">${medalIcon(x.icon)}${x.name} · ${x.label}</span>`).join('')}</div>` : '';
