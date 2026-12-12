import { getFaction } from '../sim/factions';
import { getMap } from '../sim/maps';
import { PLAYER_COLORS } from '../sim/world';
import type { LobbyResult } from './lobby';

const TIPS = [
  'Garrison squads in buildings: they gain range and cover, and the building takes the fire.',
  'RPG teams shred armour but lose to rifle squads. Mix your forces.',
  'Howitzers need a spotter. Keep a scout or squad forward.',
  'Right-click the map with a production building selected to set its rally point.',
  'Press I to find idle builders, H to jump home.',
  'Cancel a queued unit by clicking it in the Production panel: full refund if it has not started.',
  'Units earn veterancy: keep them alive and they hit harder.',
  'Middle East tunnels hold 10 units and let them pop out at any entrance.',
  'Oil rigs and depots stay hidden until you scout them.',
];
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

// Compact boot card shown while the backdrop battle loads; fades out before the title appears.
export function showBootLoading() {
  const el = document.getElementById('screen')!;
  el.style.display = 'flex';
  el.innerHTML = `<div class="card loading boot"><small class="lk">Battlefield</small><h1>STANDING BY</h1><div class="lbar"><i></i></div><div class="lstep">Preparing the front…</div></div>`;
  const bar = el.querySelector('.lbar i') as HTMLElement, step = el.querySelector('.lstep') as HTMLElement;
  return {
    async set(p: number, text: string) { bar.style.width = `${Math.round(p * 100)}%`; step.textContent = text; await new Promise((f) => setTimeout(f, 0)); },
    async fadeOut() { el.style.opacity = '0'; await new Promise((f) => setTimeout(f, 650)); },
  };
}

// Comic-panel loading screen shown between DEPLOY and the first rendered frame.
export function showLoading(r: LobbyResult) {
  const el = document.getElementById('screen')!, def = getMap(r.map), seats = r.seats.filter((s) => s.kind !== 'closed');
  const teams = [...new Set(seats.map((s) => s.team))];
  el.style.display = 'flex';
  el.innerHTML = `<div class="card loading"><small class="lk">Operation · ${def.name}</small><h1>DEPLOYING</h1>
    <div class="vs">${teams.map((t) => `<div class="side">${seats.filter((s) => s.team === t).map((s) => { const f = getFaction(s.faction); return `<span class="fc" style="--c:${hex(PLAYER_COLORS[s.slot % PLAYER_COLORS.length])}"><b>${f.short}</b>${s.kind === 'human' ? 'You' : `AI · ${s.kind}`}</span>`; }).join('')}</div>`).join('<em>VS</em>')}</div>
    <div class="lbar"><i></i></div><div class="lstep">Preparing…</div><p class="tip"><b>TIP</b> ${TIPS[(Math.random() * TIPS.length) | 0]}</p></div>`;
  const bar = el.querySelector('.lbar i') as HTMLElement, step = el.querySelector('.lstep') as HTMLElement;
  return {
    async set(p: number, text: string) { bar.style.width = `${Math.round(p * 100)}%`; step.textContent = text; await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f))); },
    done() { el.style.display = 'none'; el.innerHTML = ''; },
  };
}
