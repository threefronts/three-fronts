import type { Difficulty } from '../sim/config';
import { FACTIONS, getFaction, getSub } from '../sim/factions';
import { PUBLIC_MAPS, getMap } from '../sim/maps';
import { PLAYER_COLORS } from '../sim/world';
import type { Quality } from '../render/stage';
import { renderPreview } from './preview';
import { cselect } from './select';
import { SPEEDS, saveQuality, saveGameSettings, storedQuality, gameSettings, type DayMode } from './settings';

export type SeatKind = 'human' | Difficulty | 'closed';
export interface Seat { slot: number; kind: SeatKind; team: number; faction: string; sub: string }
export interface LobbyResult { map: string; seed: number; seats: Seat[]; quality: Quality; speed: number; daynight: DayMode; spectate?: boolean }

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const COLOR_NAMES = ['Blue', 'Red', 'Green', 'Gold', 'Violet', 'Cyan'];
const KIND_LABEL: Record<SeatKind, string> = { human: 'You', easy: 'AI · Easy', medium: 'AI · Medium', hard: 'AI · Hard', closed: 'Closed' };

export const seatName = (s: Seat) => (s.kind === 'human' ? 'You' : COLOR_NAMES[s.slot % COLOR_NAMES.length]);

const defaultSeats = (max: number): Seat[] => Array.from({ length: max }, (_, i) => ({
  slot: i, kind: i === 0 ? 'human' : i === 1 ? 'medium' : 'closed', team: i === 0 ? 0 : 1, faction: FACTIONS[i % FACTIONS.length].id, sub: '',
}));

const PRESETS: { name: string; apply: (s: Seat[]) => void }[] = [
  { name: '1v1', apply: (s) => s.forEach((x, i) => { x.kind = i === 0 ? 'human' : i === 1 ? 'medium' : 'closed'; x.team = i === 0 ? 0 : 1; }) },
  { name: '2v2', apply: (s) => s.forEach((x, i) => { x.kind = i === 0 ? 'human' : i < 4 ? 'medium' : 'closed'; x.team = i === 0 || i === 2 ? 0 : 1; }) },
  { name: 'Free-for-all', apply: (s) => s.forEach((x, i) => { x.kind = i === 0 ? 'human' : 'medium'; x.team = i; }) },
  { name: 'Co-op vs AI', apply: (s) => s.forEach((x, i) => { x.kind = i === 0 ? 'human' : i === 1 ? 'medium' : i < 4 ? 'hard' : 'closed'; x.team = i < 2 ? 0 : 1; }) },
];

export function showLobby(): Promise<LobbyResult> {
  const el = document.getElementById('screen')!, q = new URLSearchParams(location.search);
  const st = { map: q.get('map') ?? 'valley', seed: +(q.get('seed') ?? Math.floor(Math.random() * 9000 + 1)), seats: [] as Seat[], pick: 0 };
  const reset = () => { st.seats = defaultSeats(getMap(st.map).maxPlayers); st.pick = 0; };
  reset();

  el.innerHTML = `<div class="menu lobby"><div class="brand"><h1>BATTLEFIELD</h1><p>Slow-burn tactical warfare. Build a base. Hold the oil. One resource: money.</p></div>
    <div class="lcols">
      <section><h3>Battlefield</h3><div id="maps" class="mlist"></div></section>
      <section><h3>Start positions</h3><div id="pv" class="pvbox"></div><div class="presets" id="presets"></div>
        <div class="row" style="margin-top:10px"><div><label>Map seed</label><div class="seed"><input id="s" type="number" value="${st.seed}"><button id="dice" title="Random seed">⟳</button></div></div>
        <div><label>Graphics</label><div id="q"></div></div></div>
        <div class="row" style="margin-top:10px"><div><label>Game speed</label><div id="gs"></div></div><div><label>Day / night</label><div id="dn"></div></div></div></section>
      <section><h3>Players</h3><div id="seats" class="seats"></div><div id="fdesc" class="fdesc"></div></section>
    </div>
    <div class="lfoot"><div class="lbtns"><button id="go" class="cta"><span>DEPLOY</span></button><button id="specai" class="ghost">SPECTATE AI BATTLE</button></div>
    <div class="small"><kbd>LMB</kbd> select · <kbd>RMB</kbd> move / attack / garrison / capture · building selected + <kbd>RMB</kbd> rally point · <kbd>A</kbd> attack-move · <kbd>1</kbd>–<kbd>4</kbd> <kbd>G</kbd> train · <kbd>5</kbd>–<kbd>0</kbd> construct · <kbd>R</kbd> barrage · <kbd>T</kbd> carpet bomb · <kbd>Z</kbd>/<kbd>X</kbd> ping · <kbd>Esc</kbd> menu · <kbd>F2</kbd> debug</div></div></div>`;
  el.style.display = 'flex';
  const $ = (id: string) => el.querySelector('#' + id) as HTMLInputElement;

  const mapsEl = $('maps'), cards = new Map<string, HTMLElement>();
  PUBLIC_MAPS.forEach((m, i) => {
    const c = document.createElement('button'); c.className = 'map';
    c.innerHTML = `<div class="pv"></div><div class="mt"><b>${m.name}</b><small>${m.size}×${m.size} · ${m.maxPlayers} players · ${m.biome}</small><span>${m.desc}</span></div>`;
    c.onclick = () => { st.map = m.id; reset(); render(); }; mapsEl.appendChild(c); cards.set(m.id, c);
    setTimeout(() => (c.querySelector('.pv') as HTMLElement).appendChild(renderPreview(m, st.seed, 110)), 40 + i * 50);
  });

  const presets = $('presets');
  PRESETS.forEach((p) => { const b = document.createElement('button'); b.textContent = p.name; b.onclick = () => { p.apply(st.seats); st.seats.forEach((s) => { if (s.slot >= getMap(st.map).maxPlayers) s.kind = 'closed'; }); render(); }; presets.appendChild(b); });

  let pvTimer = 0;
  const drawPreview = () => {
    const def = getMap(st.map), box = $('pv'); box.innerHTML = '';
    const cv = renderPreview(def, st.seed, 420); box.appendChild(cv);
    def.slots.forEach(([x, z], i) => {
      const s = st.seats[i], b = document.createElement('button'); b.className = 'spot' + (s.kind === 'closed' ? ' off' : '') + (st.pick === i ? ' pick' : '') + (s.kind === 'human' ? ' me' : '');
      b.style.left = `${(x / def.size) * 100}%`; b.style.top = `${(z / def.size) * 100}%`; b.style.setProperty('--c', hex(PLAYER_COLORS[i % PLAYER_COLORS.length]));
      b.innerHTML = `<i>${i + 1}</i>${s.kind === 'human' ? '<em>YOU</em>' : ''}`; b.title = `Start ${i + 1} — click to select, double-click to start here`;
      b.onclick = () => { st.pick = i; render(false); }; b.ondblclick = () => { setHuman(i); render(); };
      box.appendChild(b);
    });
  };
  const setHuman = (slot: number) => {
    const old = st.seats.find((s) => s.kind === 'human')!, to = st.seats[slot];
    if (old === to) return;
    old.kind = to.kind === 'closed' ? 'medium' : to.kind; to.kind = 'human';
  };

  const gs = gameSettings(q);
  const drawGame = () => {
    $('gs').replaceChildren(cselect(SPEEDS.map((v) => ({ v: String(v), l: `×${v}` })), String(gs.speed), (v) => { gs.speed = +v; saveGameSettings({ speed: gs.speed }); drawGame(); }));
    $('dn').replaceChildren(cselect([['cycle', 'Day / night cycle'], ['day', 'Always day'], ['night', 'Always night']].map(([v, l]) => ({ v, l })), gs.daynight, (v) => { gs.daynight = v as DayMode; saveGameSettings({ daynight: gs.daynight }); drawGame(); }));
  };
  drawGame();
  let quality: Quality = storedQuality() ?? 'high';
  const drawQ = () => $('q').replaceChildren(cselect((['low', 'medium', 'high', 'ultra'] as Quality[]).map((v) => ({ v, l: v[0].toUpperCase() + v.slice(1) })), quality, (v) => { quality = v as Quality; saveQuality(quality); drawQ(); }));
  drawQ();
  const drawSeats = () => {
    const box = $('seats'), def = getMap(st.map); box.innerHTML = '';
    st.seats.forEach((s, i) => {
      const f = getFaction(s.faction), row = document.createElement('div');
      row.className = 'seat' + (s.kind === 'closed' ? ' off' : '') + (st.pick === i ? ' pick' : '');
      row.style.setProperty('--c', hex(PLAYER_COLORS[i % PLAYER_COLORS.length]));
      row.innerHTML = `<span class="dot">${i + 1}</span>`;
      const off = s.kind === 'closed', set = (k: string, v: string) => {
        if (k === 'kind') { if (v === 'human') setHuman(i); else if (s.kind === 'human') return render(); else s.kind = v as SeatKind; }
        else if (k === 'faction') { s.faction = v; s.sub = ''; } else if (k === 'sub') s.sub = v; else s.team = +v;
        st.pick = i; render();
      };
      row.append(
        cselect((['human', 'easy', 'medium', 'hard', 'closed'] as SeatKind[]).map((k) => ({ v: k, l: KIND_LABEL[k] })), s.kind, (v) => set('kind', v)),
        cselect(FACTIONS.map((x) => ({ v: x.id, l: x.name, hint: x.desc })), s.faction, (v) => set('faction', v), off),
        cselect(f.subs.map((x) => ({ v: x.id, l: x.name, hint: x.desc })), s.sub || f.subs[0].id, (v) => set('sub', v), off),
        cselect(Array.from({ length: def.maxPlayers }, (_, t) => ({ v: String(t), l: `Team ${t + 1}` })), String(s.team), (v) => set('team', v), off),
      );
      row.onclick = () => { if (st.pick !== i) { st.pick = i; render(false); } };
      box.appendChild(row);
    });
  };
  const drawDesc = () => {
    const s = st.seats[st.pick], f = getFaction(s.faction), sub = getSub(f, s.sub);
    $('fdesc').innerHTML = `<div class="fh"><span class="tag" style="--c:${hex(PLAYER_COLORS[st.pick % PLAYER_COLORS.length])}">${f.short}</span><b>${f.name}</b><small>Slot ${st.pick + 1}</small></div><span>${f.desc}</span><div class="fsub"><b>${sub.name}</b> — ${sub.desc}</div><div class="froster">${(['squad', 'rpg', 'tank', 'heli', f.defense] as const).map((k) => `<em>${f.names[k]}</em>`).join('')}</div>`;
  };

  function render(preview = true) {
    cards.forEach((c, id) => c.classList.toggle('on', id === st.map));
    if (preview) drawPreview(); else el.querySelectorAll('.spot').forEach((b, i) => b.classList.toggle('pick', i === st.pick));
    drawSeats(); drawDesc();
  }
  $('dice').onclick = () => { $('s').value = String(Math.floor(Math.random() * 9000 + 1)); $('s').dispatchEvent(new Event('input')); };
  $('s').oninput = () => { st.seed = +$('s').value || 1; clearTimeout(pvTimer); pvTimer = window.setTimeout(() => drawPreview(), 200); };
  render();

  return new Promise((res) => {
    const go = (spectate: boolean) => {
      const seats = st.seats.map((s) => (spectate && s.kind === 'human' ? { ...s, kind: 'medium' as SeatKind } : s));
      if (new Set(seats.filter((s) => s.kind !== 'closed').map((s) => s.team)).size < 2) { $('go').textContent = 'NEED AT LEAST TWO TEAMS'; setTimeout(() => ($('go').textContent = 'DEPLOY'), 1600); return; }
      el.style.display = 'none';
      res({ map: st.map, seed: st.seed, seats: seats.map((s) => ({ ...s, sub: s.sub || getFaction(s.faction).subs[0].id })), quality, speed: gs.speed, daynight: gs.daynight, spectate });
    };
    $('go').onclick = () => go(false);
    $('specai').onclick = () => go(true);
  });
}

export function seatsFromParams(q: URLSearchParams, maxPlayers: number): Seat[] {
  const allies = +(q.get('allies') ?? 0), enemies = +(q.get('enemies') ?? 1), ffa = q.has('ffa'), spec = q.has('spec');
  const enemy = (q.get('ai') as Difficulty) ?? 'medium', ally = (q.get('ally') as Difficulty) ?? 'medium';
  const kinds: ('me' | 'enemy' | 'ally')[] = ['me'];
  for (let e = 0, a = 0; e < enemies || a < allies;) { if (e < enemies) { kinds.push('enemy'); e++; } if (a < allies) { kinds.push('ally'); a++; } }
  return Array.from({ length: maxPlayers }, (_, i) => {
    const k = kinds[i], faction = q.get(i === 0 ? 'fac' : 'efac') ?? FACTIONS[i % FACTIONS.length].id;
    return { slot: i, kind: !k ? 'closed' : k === 'me' ? (spec ? enemy : 'human') : k === 'ally' ? ally : enemy, team: ffa ? i : k === 'enemy' ? 1 : 0, faction, sub: q.get(i === 0 ? 'sub' : 'esub') ?? '' } as Seat;
  });
}
