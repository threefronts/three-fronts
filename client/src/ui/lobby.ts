import type { Difficulty } from '../sim/config';
import { FACTIONS, getFaction, getSub } from '../sim/factions';
import { PUBLIC_MAPS, getMap } from '../sim/maps';
import { PLAYER_COLORS } from '../sim/world';
import type { Quality } from '../render/stage';
import { renderPreview } from './preview';
import { cselect } from './select';
import { MONEY, SPEEDS, saveGameSettings, storedQuality, gameSettings } from './settings';
import type { DayMode } from '../sim/daycycle';

export type SeatKind = 'human' | Difficulty | 'closed';
export interface Seat { slot: number; kind: SeatKind; team: number; faction: string; sub: string }
export interface LobbyResult { map: string; seats: Seat[]; quality: Quality; speed: number; daynight: DayMode; money: number; spectate?: boolean; load?: string; replay?: string; mission?: string }

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const COLOR_NAMES = ['Blue', 'Red', 'Green', 'Gold', 'Violet', 'Cyan', 'Orange', 'Pink'];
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

const SETUP_KEY = 'bf.skirmish';
interface StoredSetup { map: string; seats: Seat[]; spectate: boolean }
function storedSetup(): StoredSetup | null {
  try {
    const o = JSON.parse(localStorage.getItem(SETUP_KEY) ?? 'null') as StoredSetup | null, def = PUBLIC_MAPS.find((m) => m.id === o?.map);
    if (!o || !def || !Array.isArray(o.seats) || o.seats.length !== def.maxPlayers) return null;
    const valid = o.seats.every((s, i) => s.slot === i && s.kind in KIND_LABEL && Number.isInteger(s.team) && s.team >= 0 && s.team < def.maxPlayers
      && FACTIONS.some((f) => f.id === s.faction && (!s.sub || f.subs.some((x) => x.id === s.sub))));
    const humans = o.seats.filter((s) => s.kind === 'human').length;
    return valid && humans === (o.spectate ? 0 : 1) ? o : null;
  } catch { return null; }
}

export function showLobby(): Promise<LobbyResult | null> {
  const el = document.getElementById('screen')!, q = new URLSearchParams(location.search);
  const saved = q.has('map') ? null : storedSetup();
  const st = { map: saved?.map ?? q.get('map') ?? 'valley', seats: [] as Seat[], pick: 0, spectate: !!saved?.spectate, was: 0 };
  const reset = () => { st.seats = defaultSeats(getMap(st.map).maxPlayers); st.pick = 0; st.was = 0; if (st.spectate) st.seats[0].kind = 'medium'; };
  if (saved) { st.seats = saved.seats; st.pick = Math.max(0, saved.seats.findIndex((s) => s.kind === 'human')); } else reset();

  el.innerHTML = `<div class="menu lobby"><div class="brand"><h1>THREE FRONTS</h1><p>Slow-burn tactical warfare. Build a base. Hold the oil. One resource: money.</p></div>
    <div class="lcols">
      <section><h3>Battlefield</h3><div id="lpv" class="pvbox"></div><button id="mapcard" class="mapcard" title="Choose battlefield"></button></section>
      <section><h3>Players</h3><div class="presets" id="presets"></div><div id="seats" class="seats"></div><div id="fdesc" class="fdesc"></div></section>
      <section><h3>Game setup</h3><label style="margin-top:0">Starting funds</label><div id="mn"></div><label>Game speed</label><div id="gs"></div><label>Day / night</label><div id="dn"></div></section>
    </div>
    <div class="lfoot"><div class="lbtns"><button id="back" class="ghost">BACK</button><button id="go" class="cta"><span>DEPLOY</span></button></div></div></div>
    <div id="mapmodal" class="mapmodal"><div class="menu mapsel"><div class="brand"><h1>THREE FRONTS</h1><p>Choose a battlefield.</p></div>
      <div class="mcols"><div id="maps" class="mlist"></div><div><div id="pv" class="pvbox"></div></div></div>
      <button id="mapok" class="cta"><span>CONFIRM MAP</span></button></div></div>`;
  el.style.display = 'flex';
  const $ = (id: string) => el.querySelector('#' + id) as HTMLInputElement;

  const mapsEl = $('maps'), cards = new Map<string, HTMLElement>();
  let thumbsLoaded = false;
  PUBLIC_MAPS.forEach((m) => {
    const c = document.createElement('button'); c.className = 'map';
    c.innerHTML = `<div class="pv"></div><div class="mt"><b>${m.name}</b><small>${m.maxPlayers} players · ${m.biome}</small><span>${m.desc}</span></div>`;
    c.onclick = () => { st.map = m.id; reset(); render(); }; mapsEl.appendChild(c); cards.set(m.id, c);
  });
  const loadThumbs = () => {
    if (thumbsLoaded) return;
    thumbsLoaded = true;
    let i = 0;
    const step = () => {
      if (i >= PUBLIC_MAPS.length || !mapsEl.isConnected) return;
      const m = PUBLIC_MAPS[i++], host = cards.get(m.id)?.querySelector('.pv') as HTMLElement | null;
      if (host && !host.childElementCount) host.appendChild(renderPreview(m, 110));
      setTimeout(step, 30);
    };
    setTimeout(step, 30);
  };

  const presets = $('presets');
  PRESETS.forEach((p) => { const b = document.createElement('button'); b.textContent = p.name; b.onclick = () => { p.apply(st.seats); st.seats.forEach((s) => { if (s.slot >= getMap(st.map).maxPlayers) s.kind = 'closed'; }); if (st.spectate) { st.was = 0; st.seats[0].kind = 'medium'; } render(); }; presets.appendChild(b); });

  const drawPreview = () => {
    const def = getMap(st.map), box = $('lpv'); box.innerHTML = '';
    const cv = renderPreview(def, 420); box.appendChild(cv);
    def.slots.forEach(([x, z], i) => {
      const s = st.seats[i], b = document.createElement('button'); b.className = 'spot' + (s.kind === 'closed' ? ' off' : '') + (st.pick === i ? ' pick' : '') + (s.kind === 'human' ? ' me' : '');
      b.style.left = `${(x / def.size) * 100}%`; b.style.top = `${(z / def.size) * 100}%`; b.style.setProperty('--c', hex(PLAYER_COLORS[i % PLAYER_COLORS.length]));
      b.innerHTML = `<i>${i + 1}</i>${s.kind === 'human' ? '<em>YOU</em>' : ''}`; b.title = `Start ${i + 1} — click to start here`;
      b.onclick = () => { setHuman(i); st.pick = i; render(); };
      box.appendChild(b);
    });
    const eye = document.createElement('button'); eye.className = 'spec-btn' + (st.spectate ? ' on' : ''); eye.textContent = '◉ Spectator'; eye.title = 'Watch without taking a start position';
    eye.onclick = () => setSpectate(!st.spectate); box.appendChild(eye);
  };
  const setHuman = (slot: number) => {
    const old = st.seats.find((s) => s.kind === 'human'), to = st.seats[slot];
    if (!old) { st.spectate = false; to.kind = 'human'; return; }
    if (old === to) return;
    old.kind = to.kind === 'closed' ? 'medium' : to.kind; to.kind = 'human';
  };

  const gs = gameSettings(q);
  const drawGame = () => {
    $('mn').replaceChildren(cselect(MONEY.map((v) => ({ v: String(v), l: `$${v.toLocaleString('en-US')}` })), String(gs.money), (v) => { gs.money = +v; saveGameSettings({ money: gs.money }); drawGame(); }));
    $('gs').replaceChildren(cselect(SPEEDS.map((v) => ({ v: String(v), l: `×${v}` })), String(gs.speed), (v) => { gs.speed = +v; saveGameSettings({ speed: gs.speed }); drawGame(); }));
    $('dn').replaceChildren(cselect([['cycle', 'Day / night cycle'], ['day', 'Always day'], ['night', 'Always night']].map(([v, l]) => ({ v, l })), gs.daynight, (v) => { gs.daynight = v as DayMode; saveGameSettings({ daynight: gs.daynight }); drawGame(); }));
  };
  drawGame();
  const quality: Quality = storedQuality() ?? 'high';
  const setSpectate = (on: boolean) => {
    if (on === st.spectate) return;
    if (on) { const h = st.seats.find((s) => s.kind === 'human'); if (h) { st.was = h.slot; h.kind = 'medium'; } } else st.seats[st.was].kind = 'human';
    st.spectate = on; render();
  };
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
    const sr = document.createElement('div'); sr.className = 'seat specrow';
    sr.innerHTML = '<span class="dot">◉</span><b>Spectator</b>';
    sr.append(cselect([{ v: 'off', l: 'Off · I play' }, { v: 'on', l: 'On · watch, no slot' }], st.spectate ? 'on' : 'off', (v) => setSpectate(v === 'on')));
    box.appendChild(sr);
  };
  const drawDesc = () => {
    const s = st.seats[st.pick], f = getFaction(s.faction), sub = getSub(f, s.sub);
    const sig = f.id === 'aegis' ? 'ironside' : f.id === 'dominion' ? 'hunter' : 'vbied';
    $('fdesc').innerHTML = `<div class="fh"><span class="tag" style="--c:${hex(PLAYER_COLORS[st.pick % PLAYER_COLORS.length])}">${f.short}</span><b>${f.name}</b><small>Slot ${st.pick + 1}</small></div><span>${f.desc}</span><div class="fsub"><b>${sub.name}</b> — ${sub.desc}</div><div class="froster">${(['squad', 'rpg', 'tank', sig, 'heli', f.defense] as const).map((k) => `<em>${f.names[k]}</em>`).join('')}</div>`;
  };

  const mapcard = $('mapcard'), modal = $('mapmodal');
  let cardKey = '';
  const drawCard = () => {
    if (st.map === cardKey) return; cardKey = st.map;
    const def = getMap(st.map); $('pv').replaceChildren(renderPreview(def, 420));
    mapcard.innerHTML = `<div class="mt"><b>${def.name}</b><small>${def.maxPlayers} players · ${def.biome}</small><span>${def.desc}</span><em>CHANGE MAP</em></div>`;
  };
  const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); closeMaps(); } };
  const closeMaps = () => { modal.classList.toggle('on', false); window.removeEventListener('keydown', onEsc, true); };
  mapcard.onclick = () => { modal.classList.toggle('on', true); window.addEventListener('keydown', onEsc, true); loadThumbs(); };
  $('mapok').onclick = closeMaps; modal.onmousedown = (e) => { if (e.target === modal) closeMaps(); };

  const setGo = (label: string) => { const s = $('go').querySelector('span'); if (s) s.textContent = label; else $('go').textContent = label; };
  function render(preview = true) {
    cards.forEach((c, id) => c.classList.toggle('on', id === st.map));
    if (preview) drawPreview(); else el.querySelectorAll('.spot').forEach((b, i) => b.classList.toggle('pick', i === st.pick));
    drawSeats(); drawDesc(); if (preview) drawCard();
    setGo(st.spectate ? 'Watch battle' : 'Deploy');
  }
  render();

  return new Promise((res) => {
    const back = (e: KeyboardEvent) => { if (e.key === 'Escape' && !modal.classList.contains('on') && !document.getElementById('slots')) done(null); };
    const done = (r: LobbyResult | null) => { removeEventListener('keydown', back); res(r); };
    addEventListener('keydown', back);
    $('back').onclick = () => done(null);
    $('go').onclick = () => {
      if (new Set(st.seats.filter((s) => s.kind !== 'closed').map((s) => s.team)).size < 2) { setGo('Need at least two teams'); setTimeout(() => setGo(st.spectate ? 'Watch battle' : 'Deploy'), 1600); return; }
      el.style.display = 'none';
      localStorage.setItem(SETUP_KEY, JSON.stringify({ map: st.map, seats: st.seats, spectate: st.spectate } satisfies StoredSetup));
      done({ map: st.map, seats: st.seats.map((s) => ({ ...s, sub: s.sub || getFaction(s.faction).subs[0].id })), quality, speed: gs.speed, daynight: gs.daynight, money: gs.money, spectate: st.spectate });
    };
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
