import { FACTIONS } from '../sim/factions';
import { BACKDROP, getMap } from '../sim/maps';
import type { Difficulty } from '../sim/config';
import type { PlayerSpec } from '../sim/world';
import { seatName, type LobbyResult } from './lobby';

const LAUNCH = 'bf.launch', MENU = 'bf.menu', TO_CAMPAIGN = 'bf.toCampaign';
const pick = <T>(a: readonly T[]) => a[(Math.random() * a.length) | 0];

export function layout(r: LobbyResult): { specs: PlayerSpec[]; ai: { pid: number; diff: Difficulty }[] } {
  const active = r.seats.filter((s) => s.kind !== 'closed').sort((a, b) => Number(b.kind === 'human') - Number(a.kind === 'human') || a.slot - b.slot);
  return {
    specs: active.map((s) => ({ name: seatName(s), human: s.kind === 'human', team: s.team, faction: s.faction, sub: s.sub, slot: s.slot })),
    ai: active.flatMap((s, pid) => (s.kind === 'human' || s.kind === 'closed' ? [] : [{ pid, diff: s.kind }])),
  };
}

// Random all-AI setup for the background battle: small/medium maps only, so the attract loop stays cheap.
export function attractSetup(): LobbyResult {
  const map = getMap(BACKDROP), diff = pick<Difficulty>(['medium', 'hard']);
  return {
    map: map.id, seed: 1 + ((Math.random() * 9000) | 0), quality: 'medium', speed: 1, daynight: 'cycle', money: 2500, spectate: true,
    seats: Array.from({ length: map.maxPlayers }, (_, i) => { const f = pick(FACTIONS); return { slot: i, kind: diff, team: i % 2, faction: f.id, sub: pick(f.subs).id }; }),
  };
}

// The game boots from a fresh page load: the lobby result is handed over in sessionStorage, which also discards the background battle.
export function launch(r: LobbyResult) { sessionStorage.setItem(LAUNCH, JSON.stringify(r)); location.reload(); }
export function takeLaunch(): LobbyResult | null { const s = sessionStorage.getItem(LAUNCH); sessionStorage.removeItem(LAUNCH); return s ? JSON.parse(s) : null; }
export function backToMenu() { sessionStorage.setItem(MENU, '1'); location.reload(); }
export function takeMenuFlag(): boolean { const f = sessionStorage.getItem(MENU) !== null; sessionStorage.removeItem(MENU); return f; }
export function backToCampaign() { sessionStorage.setItem(TO_CAMPAIGN, '1'); backToMenu(); }
export function takeCampaignFlag(): boolean { const f = sessionStorage.getItem(TO_CAMPAIGN) !== null; sessionStorage.removeItem(TO_CAMPAIGN); return f; }
