import type { Ctx } from './ctx';
import type { LobbyResult } from './lobby';
import { launch } from './session';
import { VERSION } from './updates';
import { getFaction } from '../sim/factions';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export interface Slot { id: string; name: string; at: number; map: string; mapName: string; t: number; thumb: string; lobby: LobbyResult; data: Blob; replay?: boolean; ver?: string }
type Mode = 'save' | 'load';

const STORE = 'saves', AUTOSAVE = 120, LOADED = 'bf.loaded', REPLAYS_KEPT = 5;
let dbp: Promise<IDBDatabase> | null = null;
const db = () => (dbp ??= new Promise((res, rej) => { const r = indexedDB.open('redcell', 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
const req = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest) => db().then((d) => new Promise<T>((res, rej) => { const r = fn(d.transaction(STORE, mode).objectStore(STORE)); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
export const listSlots = () => req<Slot[]>('readonly', (s) => s.getAll()).then((l) => l.sort((a, b) => b.at - a.at));
export const getSlot = (id: string) => req<Slot | undefined>('readonly', (s) => s.get(id));
const putSlot = (x: Slot) => req('readwrite', (s) => s.put(x));
const delSlot = (id: string) => req('readwrite', (s) => s.delete(id));
export async function slotBytes(id: string) { const s = await getSlot(id); return s ? new Uint8Array(await s.data.arrayBuffer()) : null; }

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
function b64(u: Uint8Array) { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); }

let game: { ctx: Ctx; menu: LobbyResult } | null = null;
const note = (text: string) => game?.ctx.controls?.flash(text);

function thumb(ctx: Ctx) {
  const c = document.createElement('canvas'); c.width = 224; c.height = 126;
  // The WebGL buffer is only readable in the same task as a render (preserveDrawingBuffer is off).
  ctx.stage.render(16, performance.now()); c.getContext('2d')!.drawImage(ctx.stage.renderer.domElement, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.72);
}

function modeOf(menu: LobbyResult) {
  const me = menu.seats.find((s) => s.kind === 'human'), sizes = [...menu.seats.filter((s) => s.kind !== 'closed').reduce((a, s) => a.set(s.team, (a.get(s.team) ?? 0) + 1), new Map<number, number>()).values()];
  return menu.spectate || !me ? 'Spectating' : `${getFaction(me.faction).name} · ${sizes.length > 2 && sizes.every((n) => n === 1) ? 'FFA' : sizes.join('v')} skirmish`;
}

let replayed: Promise<string | null> | null = null;
export function saveReplay() {
  return (replayed ??= (async () => {
    if (!game) return null;
    const { ctx, menu } = game, cl = ctx.client, shot = thumb(ctx), data = await cl.replay();
    if (!data.length) return null;
    const id = `r${Date.now()}`;
    await putSlot({ id, name: `Replay · ${modeOf(menu)}`, at: Date.now(), map: menu.map, mapName: cl.mapName, t: cl.time, thumb: shot, lobby: { ...menu, load: undefined }, data: new Blob([data as BlobPart]), replay: true, ver: VERSION });
    for (const s of (await listSlots()).filter((x) => x.replay).slice(REPLAYS_KEPT)) await delSlot(s.id);
    note('Replay saved');
    return id;
  })().catch((e) => { note(`Replay failed: ${(e as Error).message}`); return null; }));
}
export async function watchReplay() { const id = await saveReplay(); if (id) await loadGame(id); }

export async function saveGame(id = 'quick', label = id === 'quick' ? 'Quicksave' : '') {
  if (!game) return;
  const { ctx, menu } = game, cl = ctx.client, shot = thumb(ctx);
  try {
    const data = await cl.save();
    const mode = modeOf(menu);
    await putSlot({ id, name: `${label ? `${label} · ` : ''}${mode}`, at: Date.now(), map: menu.map, mapName: cl.mapName, t: cl.time, thumb: shot, lobby: { ...menu, load: undefined }, data: new Blob([data as BlobPart]) });
    note(label === 'Autosave' ? 'Autosaved' : 'Saved');
  } catch (e) { note(`Save failed: ${(e as Error).message}`); }
}

export async function loadGame(src?: string | Blob) {
  const id = src instanceof Blob ? await importSave(src) : src ?? (await listSlots())[0]?.id;
  const s = id ? await getSlot(id) : undefined;
  if (!s) { note('No saved game'); return; }
  if (s.replay) { launch({ ...s.lobby, load: undefined, replay: s.id, spectate: true }); return; }
  sessionStorage.setItem(LOADED, '1'); launch({ ...s.lobby, load: s.id });
}

async function importSave(f: Blob) {
  const j = JSON.parse(await f.text()) as Omit<Slot, 'data'> & { redcell?: number; data: string };
  if (!j.redcell || !j.data || !j.lobby) throw new Error('Not a Three Fronts save file');
  const bytes = Uint8Array.from(atob(j.data), (c) => c.charCodeAt(0)), id = `i${Date.now()}`;
  await putSlot({ ...j, id, at: Date.now(), data: new Blob([bytes]) });
  return id;
}

async function exportSave(s: Slot) {
  const { data, ...meta } = s, a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ redcell: 1, ...meta, data: b64(new Uint8Array(await data.arrayBuffer())) })], { type: 'application/json' }));
  a.download = `threefronts-${s.name.replace(/[^\w]+/g, '-').toLowerCase()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

const CSS = `#slots{position:fixed;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;background:rgba(4,6,9,.68);backdrop-filter:blur(5px)}
#slots .pmenu{width:min(580px,94vw);max-height:86vh;display:flex;flex-direction:column}#slots .ph{justify-content:space-between}#slots .sx{background:none;border:1px solid var(--line);color:var(--mute);width:30px;height:30px;cursor:pointer;font-size:14px;display:grid;place-items:center}#slots .sx:hover{border-color:var(--acc);color:var(--acc2)}
#slots .slist{overflow:auto;margin-top:14px;padding-right:4px;display:flex;flex-direction:column;gap:6px;min-height:60px}
#slots .slot{display:flex;align-items:center;gap:12px;padding:6px;border:1px solid var(--line);background:rgba(255,255,255,.03);cursor:pointer;color:var(--ink);text-align:left;font:inherit;transition:border-color .12s,background .12s}
#slots .slot:hover,#slots .slot.arm{border-color:var(--acc);background:color-mix(in srgb,var(--acc) 7%,transparent)}#slots .slot.arm b{color:var(--acc2)}#slots .slot img{width:112px;height:63px;object-fit:cover;background:#000;flex:none;border:1px solid var(--line)}
#slots .slot div{flex:1;min-width:0}#slots .slot b{display:block;font-size:13px;letter-spacing:.06em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#slots .slot small{color:var(--mute);font-size:11px}
#slots .slot i{font-style:normal;padding:6px 8px;color:var(--mute)}#slots .slot i:hover,#slots .slot i.arm{color:var(--bad)}#slots .slot i[data-x=exp]:hover{color:var(--acc2);border-color:var(--acc)}#slots .slot i[data-x=exp]{font-size:10.5px;font-weight:700;letter-spacing:.14em;border:1px solid var(--line)}
#slots .slot.new{justify-content:center;padding:14px;letter-spacing:.2em;font-weight:700}#slots .empty{color:var(--mute);padding:18px;text-align:center}#slots .sb{display:flex;gap:10px;margin-top:12px}#slots .sb .ghost{margin-top:0}`;

export async function openSlots(mode: Mode, onClose?: () => void) {
  if (!document.getElementById('slotcss')) document.head.insertAdjacentHTML('beforeend', `<style id="slotcss">${CSS}</style>`);
  document.getElementById('slots')?.remove();
  const el = document.createElement('div'); el.id = 'slots'; document.body.appendChild(el);
  const close = () => { el.remove(); removeEventListener('keydown', key, true); onClose?.(); };
  el.onmousedown = (e) => { if (e.target === el) close(); };
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  addEventListener('keydown', key, true);
  const draw = async () => {
    const list = await listSlots().catch(() => [] as Slot[]);
    el.innerHTML = `<div class="pmenu"><div class="ph"><div><h2>${mode === 'save' ? 'Save game' : 'Load game'}</h2><small>${list.length} saved · F5 quicksave · F9 quickload</small></div><button class="sx" data-close title="Close (Esc)">✕</button></div><div class="slist">
      ${mode === 'save' ? '<button class="slot new" data-new>+ NEW SAVE</button>' : ''}
      ${list.map((s) => `<div class="slot" data-id="${esc(s.id)}"><img src="${s.thumb}" alt=""><div><b>${esc(s.name)}</b><small>${esc(s.mapName)} · ${fmt(s.t)} played · ${new Date(s.at).toLocaleString()}${s.replay && s.ver !== VERSION ? ` · recorded in ${esc(s.ver ?? 'an older version')}, may play out differently` : ''}</small></div><i data-x="exp" title="Export as .json file">EXPORT</i><i data-x="del" title="Delete">✕</i></div>`).join('') || (mode === 'load' ? '<div class="empty">No saved games yet</div>' : '')}
      </div><div class="sb">${mode === 'load' ? '<button class="ghost" data-imp>IMPORT .JSON</button>' : ''}<button class="ghost" data-close>BACK</button></div></div>`;
    el.querySelectorAll<HTMLElement>('[data-close]').forEach((b) => (b.onclick = close));
    const imp = el.querySelector<HTMLElement>('[data-imp]');
    if (imp) imp.onclick = () => { const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json'; f.onchange = () => f.files?.[0] && loadGame(f.files[0]).catch((e) => alert((e as Error).message)); f.click(); };
    const nw = el.querySelector<HTMLElement>('[data-new]');
    if (nw) nw.onclick = () => { close(); saveGame(`s${Date.now()}`); };
    el.querySelectorAll<HTMLElement>('.slot[data-id]').forEach((row) => (row.onclick = async (e) => {
      const s = list.find((x) => x.id === row.dataset.id)!, x = (e.target as HTMLElement).dataset.x;
      if (x === 'exp') return exportSave(s);
      if (x === 'del') { const i = e.target as HTMLElement; if (!i.classList.contains('arm')) { i.classList.add('arm'); i.title = 'Click again to delete'; return; } await delSlot(s.id); return draw(); }
      if (mode === 'load') return loadGame(s.id);
      if (!row.classList.contains('arm')) { el.querySelectorAll('.arm').forEach((a) => a.classList.remove('arm')); row.classList.add('arm'); row.querySelector('b')!.textContent = 'Click again to overwrite'; return; }
      close(); saveGame(s.id);
    }));
  };
  await draw();
}

export function mountSaves(ctx: Ctx, menu: LobbyResult) {
  game = { ctx, menu };
  Object.assign((window as unknown as { __game: object }).__game, { save: (id?: string) => saveGame(id), load: (src?: string | Blob) => loadGame(src), saves: listSlots });
  if (sessionStorage.getItem(LOADED) !== null) { sessionStorage.removeItem(LOADED); setTimeout(() => note('Loaded'), 300); }
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'F5' && e.key !== 'F9') return;
    e.preventDefault(); if ((e.target as HTMLElement)?.tagName === 'INPUT' || e.repeat) return;
    if (e.key === 'F5') saveGame('quick'); else loadGame('quick');
  });
  let next = ctx.client.time + AUTOSAVE;
  setInterval(async () => {
    const cl = ctx.client; if (!ctx.spectate && cl.winner !== -2) void saveReplay();
    if (ctx.spectate || cl.paused || cl.winner !== -2 || cl.time < next) return;
    next = cl.time + AUTOSAVE;
    const newest = (await listSlots()).find((s) => s.id.startsWith('auto'));
    saveGame(newest?.id === 'auto0' ? 'auto1' : 'auto0', 'Autosave');
  }, 1000);
}
