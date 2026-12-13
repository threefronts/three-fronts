import { lowerCurtain } from './curtain';
import { SHOWCASE } from '../campaign/showcase';
import { getFaction } from '../sim/factions';
import { getMap } from '../sim/maps';
import type { Difficulty } from '../sim/config';
import type { PlayerSpec } from '../sim/world';
import { seatName, type LobbyResult } from './lobby';

const LAUNCH = 'bf.launch', MENU = 'bf.menu', TO_CAMPAIGN = 'bf.toCampaign', INTRO_SEEN = 'bf.introSeen';

export function layout(r: LobbyResult): { specs: PlayerSpec[]; ai: { pid: number; diff: Difficulty }[] } {
  const active = r.seats.filter((s) => s.kind !== 'closed').sort((a, b) => Number(b.kind === 'human') - Number(a.kind === 'human') || a.slot - b.slot);
  return {
    specs: active.map((s) => ({ name: seatName(s), human: s.kind === 'human', team: s.team, faction: s.faction, sub: s.sub, slot: s.slot })),
    ai: active.flatMap((s, pid) => (s.kind === 'human' || s.kind === 'closed' ? [] : [{ pid, diff: s.kind }])),
  };
}

const SHOWCASE_FACTIONS = ['aegis', 'dominion', 'militia', 'dominion'];
export function attractSetup(): LobbyResult {
  const map = getMap(SHOWCASE.map);
  return {
    map: map.id, seed: SHOWCASE.seed, quality: 'medium', speed: 1, daynight: 'cycle', money: 2500, spectate: true,
    seats: Array.from({ length: map.maxPlayers }, (_, i) => { const f = getFaction(SHOWCASE_FACTIONS[i % SHOWCASE_FACTIONS.length]); return { slot: i, kind: 'hard' as Difficulty, team: i % 2, faction: f.id, sub: f.subs[0].id }; }),
  };
}

// The game boots from a fresh page load: the lobby result is handed over in sessionStorage, which also discards the background battle.
export function launch(r: LobbyResult) { sessionStorage.setItem(LAUNCH, JSON.stringify(r)); void lowerCurtain().then(() => location.reload()); }
export function takeLaunch(): LobbyResult | null { const s = sessionStorage.getItem(LAUNCH); sessionStorage.removeItem(LAUNCH); return s ? JSON.parse(s) : null; }
export function backToMenu() { sessionStorage.setItem(MENU, '1'); void lowerCurtain().then(() => location.reload()); }
export function takeMenuFlag(): boolean { const f = sessionStorage.getItem(MENU) !== null; sessionStorage.removeItem(MENU); return f; }
export function backToCampaign() { sessionStorage.setItem(TO_CAMPAIGN, '1'); backToMenu(); }
export function takeCampaignFlag(): boolean { const f = sessionStorage.getItem(TO_CAMPAIGN) !== null; sessionStorage.removeItem(TO_CAMPAIGN); return f; }
export function firstVisit(): boolean { const seen = sessionStorage.getItem(INTRO_SEEN) !== null; sessionStorage.setItem(INTRO_SEEN, '1'); return !seen; }
