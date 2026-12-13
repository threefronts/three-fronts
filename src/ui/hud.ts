import type { UnitKind } from '../sim/config';
import { UNIT_NAMES } from '../sim/names';
import { esc, classic, costMult, factionOf, nameOf, paletteFor, unitDef, unitPrice, type Ctx } from './ctx';
import { KEYS, keyFor, keysHtml } from './keys';
import { backToMenu } from './session';
import { endStats } from './endstats';
import { endMatch, newMedalsHtml } from './career';
import { daylight } from '../sim/daycycle';
import { ICONS } from './icons';
import { cselect } from './select';
import { objectivesOn, saveObjectives, saveQuality } from './settings';
import type { Quality } from '../render/stage';
import { missionLock } from '../campaign/allow';
import { openSlots } from './saves';
import { gfxPanel } from './gfx';
import { BUILDABLE, BUILD_GROUPS, PACKABLE, UNIT_FACTION, isHero, POWERS, POWER_FACTION, UNIT_REQUIRES, isInf, sellValue, upgradeHost, upgradeLock, type BuildingType, type PowerKind } from '../sim/config';
import { buildRequires, powerRequires } from '../sim/factions';
import { UF } from '../host/protocol';

const setHtmlIfChanged = (el: HTMLElement, h: string) => { if ((el as { _h?: string })._h !== h) { el.innerHTML = h; (el as { _h?: string })._h = h; } };
const setTextIfChanged = (el: HTMLElement, t: string) => { if (el.textContent !== t) el.textContent = t; };
const setStyleIfChanged = (el: HTMLElement, k: 'display' | 'height', v: string) => { if (el.style[k] !== v) el.style[k] = v; };
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
export const buildLock = (c: Ctx, t: BuildingType) => {
  if (!paletteFor(c).includes(t)) return `Not available to ${factionOf(c)?.name ?? 'your faction'}`;
  const miss = buildRequires(factionOf(c)?.id ?? 'aegis', t, classic(c)).filter((r) => !c.client.buildings.some((x) => x.owner === c.me && x.state === 0 && x.type === r && x.construct >= 1));
  return missionLock(c.client.mission?.allow, 'buildings', t) || (miss.length ? `Requires ${miss.map((r) => nameOf(c, r)).join(' + ')}` : '');
};
export const buildBlock = (c: Ctx, t: BuildingType) => {
  const cost = Math.round(c.cfg.buildings[t].cost * (costMult(c)?.buildCost ?? 1));
  return buildLock(c, t) || ((c.client.players[c.me]?.money ?? 0) < cost ? `Need $${cost}` : '');
};
const BOLTS = [['armor', 'Armor Plates', UF.armor], ['rockets', 'Rocket Rack', UF.rockets], ['turbo', 'Turbo', UF.turbo]] as const;
const SHORT: Record<string, string> = { hold: 'Hold', guard: 'Guard', scatter: 'Scatter', uplink: 'Uplink', recoverybay: 'Bay', farm: 'Farm', speaker: 'Speaker', cache: 'Cache', storm: 'Storm', armor: 'Armor', rockets: 'Rockets', turbo: 'Turbo', unpack: 'Unpack', factory: 'Factory', squad: 'Rifle', tank: 'Tank', howitzer: 'Gun', heli: 'Gunship', supplycenter: 'Supply', techlab: 'Tech', turret: 'Turret', bunker: 'Bunker', rocketpit: 'Rockets', rpg: 'AT', apc: 'APC', medic: 'Medic', unload: 'Unload', builder: 'Builder', truck: 'Truck', carpet: 'Carpet', markA: 'Attack', markD: 'Defend', jeep: 'Jeep', aa: 'AA', sniper: 'Sniper', ironside: 'Heavy', hunter: 'ATGM', vbied: 'Bomb', radar: 'Radar', dropzone: 'Drop', flak: 'Flak', emplacement: 'Artillery', market: 'Market', titan: 'Hero', dragon: 'Hero', phantom: 'Hero', deploy: 'Deploy', repair: 'Repair', frenzy: 'Rally', reveal: 'Reveal' };
const POWER_TIP: Record<string, (p: Record<string, number>) => string> = {
  repair: (p) => `<b>Emergency Repair</b> · $${p.cost}<br>Restores ${p.heal * 100}% HP to your units and structures in the area<br><i>${p.cooldown}s cooldown</i>`,
  frenzy: (p) => `<b>Battle Cry</b> · $${p.cost}<br>Your units in the area fire ${p.rof * 100}% faster for ${p.duration}s<br><i>${p.cooldown}s cooldown</i>`,
  reveal: (p) => `<b>Informants</b> · $${p.cost}<br>Reveals any area for ${p.duration}s<br><i>${p.cooldown}s cooldown</i>`,
  storm: (p) => `<b>Sandstorm</b> · $${p.cost}<br>Dust for ${p.duration}s: enemies inside see ${Math.round((1 - p.vision) * 100)}% less and shoot ${Math.round((1 - p.range) * 100)}% shorter<br><i>${p.cooldown}s cooldown</i>`,
  flare: (p) => `<b>Illumination Flare</b> · $${p.cost}<br>Lights up a ${p.radius}m zone for ${p.duration}s, revealing fog and restoring full daylight vision at night<br><i>${p.cooldown}s cooldown</i>`,
};

export class Hud {
  root = document.getElementById('hud')!; private last = 0; private ended = false;
  private top!: HTMLElement; private sel!: HTMLElement; private chat!: HTMLElement; private queue!: HTMLElement; private hint!: HTMLElement; private perf!: HTMLElement; private roster!: HTMLElement; private qbar!: HTMLElement; private gbar!: HTMLElement; private stampEl!: HTMLElement; private stampTimer = 0;
  private upSep!: HTMLElement; private btns = new Map<string, HTMLButtonElement>(); private buildGrps: { el: HTMLElement; types: BuildingType[] }[] = []; private grp = new Map<string, HTMLElement[]>(); private tipEl!: HTMLElement; private graph!: HTMLCanvasElement; private hist: number[] = [];
  mmCanvas!: HTMLCanvasElement;

  constructor(private ctx: Ctx) {
    this.root.innerHTML = `
      <div id="top" class="panel"></div><button id="menuBtn" class="panel" title="Menu (Esc)"><i></i><i></i><i></i></button><div id="hint"></div><div id="stamp"><b></b><span></span></div>
      <div id="roster" class="panel"></div>
      <div id="goals" class="panel"></div><div id="ovw" class="panel"><button data-o="hq" title="Jump to HQ (H)">⌂ HQ <kbd>H</kbd></button><button data-o="idle" title="Next idle builder (I)">⚒ Idle <b>0</b> <kbd>I</kbd></button><button data-o="army" title="Select all combat units (Shift+A)">⚔ Army <b>0</b> <kbd>⇧A</kbd></button><button data-o="wounded" title="Select wounded units">✚ Wnd <b>0</b></button></div><div id="mm" class="panel"><canvas></canvas></div>
      <div id="qbar" class="panel"></div><div id="gbar" class="panel"></div>
      <div id="sel" class="panel"></div><div id="chat" class="panel"></div><div id="queue" class="panel"></div>
      <div id="prod" class="panel"></div><div id="tip"></div><div id="perf" class="panel"><div></div><canvas width="388" height="76"></canvas></div>`;
    const g = (id: string) => this.root.querySelector('#' + id) as HTMLElement;
    this.tipEl = g('tip'); this.top = g('top'); this.sel = g('sel'); this.chat = g('chat'); this.queue = g('queue'); this.hint = g('hint'); this.perf = g('perf'); this.roster = g('roster'); this.qbar = g('qbar'); this.gbar = g('gbar'); this.stampEl = g('stamp');
    this.sel.addEventListener('click', (e) => {
      const ul = +((e.target as HTMLElement).dataset?.unload ?? -1); if (ul >= 0) { ctx.client.send({ c: 'unload', pid: ctx.me, bid: ul }); return; }
      const rp = +((e.target as HTMLElement).dataset?.repeat ?? -1); if (rp >= 0) { ctx.client.send({ c: 'repeat', pid: ctx.me, bid: rp, v: !ctx.client.bById.get(rp)?.repeat }); return; }
      const pk = +((e.target as HTMLElement).dataset?.pack ?? -1); if (pk >= 0) { ctx.client.send({ c: 'pack', pid: ctx.me, bid: pk }); ctx.selB = null; return; }
      const s1 = (e.target as HTMLElement).closest('[data-u1]') as HTMLElement | null;
      if (s1) { const hb = +s1.dataset.hb!, u = ctx.client.unitById.get(+s1.dataset.u1!); if (!u) return;
        for (const v of e.shiftKey ? this.occupants(hb).filter((x) => x.kind === u.kind) : [u]) ctx.client.send({ c: 'unloadOne', pid: ctx.me, bid: hb, uid: v.id }); return; }
      const id = +((e.target as HTMLElement).dataset?.sell ?? -1); if (id < 0) return;
      const b = ctx.client.bById.get(id); if (!b) return;
      if (b.type === 'hq' && this.sellArm !== id) { this.sellArm = id; setTimeout(() => (this.sellArm = -1), 3000); return; }
      this.sellArm = -1; ctx.client.send({ c: 'sell', pid: ctx.me, bid: id }); ctx.selB = null;
    });
    g('menuBtn').onclick = () => ctx.menu(true);
    g('ovw').onclick = (e) => { const o = (e.target as HTMLElement).closest('button')?.dataset.o; if (o === 'hq') ctx.controls?.centerBase(); else if (o === 'idle') ctx.controls?.nextIdle(); else if (o === 'army') ctx.controls?.selectArmy(); else if (o === 'wounded') ctx.controls?.selectWounded(); };
    this.qbar.onclick = (e) => { const b = (e.target as HTMLElement).closest('button') as HTMLElement | null; if (b?.dataset.qb) ctx.controls?.cycleBuilding(b.dataset.qb as BuildingType, false); };
    this.qbar.ondblclick = (e) => { const b = (e.target as HTMLElement).closest('button') as HTMLElement | null; if (b?.dataset.qb) ctx.controls?.cycleBuilding(b.dataset.qb as BuildingType, true); };
    this.gbar.onclick = (e) => { const b = (e.target as HTMLElement).closest('button') as HTMLElement | null; if (b?.dataset.gn) ctx.controls?.recallGroup(+b.dataset.gn, false); };
    this.gbar.ondblclick = (e) => { const b = (e.target as HTMLElement).closest('button') as HTMLElement | null; if (b?.dataset.gn) ctx.controls?.recallGroup(+b.dataset.gn, true); };
    g('queue').onclick = (e) => { const s = (e.target as HTMLElement).closest('[data-bid]') as HTMLElement | null; if (s) ctx.client.send({ c: 'dequeue', pid: ctx.me, bid: +s.dataset.bid!, index: +s.dataset.i! }); const r = (e.target as HTMLElement).closest('[data-rb]') as HTMLElement | null; if (r) ctx.client.send({ c: 'cancelResearch', pid: ctx.me, bid: +r.dataset.rb! }); };
    this.mmCanvas = g('mm').querySelector('canvas')!; this.graph = this.perf.querySelector('canvas')!;
    const prod = g('prod'); let cur = 'power', host: HTMLElement = prod;
    const reg = (el: HTMLElement) => { const l = this.grp.get(cur) ?? []; l.push(el); this.grp.set(cur, l); }, btn = (id: string, name: string, key: string, icon: string, fn: (e: MouseEvent) => void, cd = false) => {
      const b = document.createElement('button');
      b.innerHTML = `${ICONS[icon]}<div class="n"><span class="ln">${name}</span><span class="sn">${SHORT[id] ?? name}</span></div><div class="c"></div>${key ? `<span class="k">${key}</span>` : ''}<span class="q"></span><span class="lk">${ICONS.lock}</span>${cd ? '<div class="cd"></div>' : ''}`;
      if (id.startsWith('up:')) b.classList.add('up');
      b.onclick = fn; b.oncontextmenu = (e) => { e.preventDefault(); const tb = this.trainBuilding(); if (tb?.research && id === 'up:' + tb.research.r) ctx.client.send({ c: 'cancelResearch', pid: ctx.me, bid: tb.id }); if (tb && ctx.cfg.units[id as UnitKind]) { const i = tb.queue.map((q) => q.kind).lastIndexOf(id as UnitKind); if (i >= 0) ctx.client.send({ c: 'dequeue', pid: ctx.me, bid: tb.id, index: i }); } }; b.onmouseenter = () => { this.tipBtn = b; this.tip(id, b); }; b.onmouseleave = () => { this.tipBtn = null; this.tipEl.style.display = 'none'; }; host.appendChild(b); this.btns.set(id, b); if (host === prod) reg(b);
    }, sep = () => { prod.insertAdjacentHTML('beforeend', '<div class="sep"></div>'); reg(prod.lastElementChild as HTMLElement); };
    prod.insertAdjacentHTML('beforeend', '<div class="dh">Select a <b>building</b> to train units there · select a <b>builder</b> to construct</div>'); this.grp.set('none', [prod.lastElementChild as HTMLElement]);
    cur = 'build';
    for (const bg of BUILD_GROUPS) {
      const wrap = document.createElement('div'); wrap.className = 'bgrp'; wrap.dataset.cat = bg.id;
      wrap.innerHTML = `<div class="bgrp-h">${bg.title}</div><div class="bgrid"></div>`;
      prod.appendChild(wrap); reg(wrap);
      this.buildGrps.push({ el: wrap, types: bg.types });
      host = wrap.querySelector('.bgrid') as HTMLElement;
      for (const t of bg.types) btn(t, nameOf(ctx, t), keyFor(ctx, t).toUpperCase(), t, () => ctx.startBuild(t));
    }
    host = prod; sep(); cur = 'train';
    for (const k of Object.keys(UNIT_NAMES) as UnitKind[]) btn(k, nameOf(ctx, k), KEYS[k].toUpperCase(), k, (e) => {
      const bid = this.trainBuilding()?.id;
      const count = e.shiftKey && !isHero(k) ? 5 : 1;
      for (let i = 0; i < count; i++) ctx.client.send({ c: 'queue', pid: ctx.me, kind: k, bid });
    }, isHero(k));
    sep(); this.upSep = prod.lastElementChild as HTMLElement;
    for (const [id, u] of Object.entries(ctx.cfg.upgrades)) btn('up:' + id, u.name, '', u.icon, () => ctx.client.send({ c: 'research', pid: ctx.me, id, bid: this.trainBuilding()?.id }), true);
    sep(); cur = 'unit';
    btn('hold', 'Hold Position', 'J', 'markD', () => ctx.client.send({ c: 'hold', ids: [...ctx.sel] }));
    btn('guard', 'Guard', 'G', 'bunker', () => (ctx.mode = 'guard'));
    btn('scatter', 'Scatter', 'V', 'jeep', () => ctx.client.send({ c: 'scatter', ids: [...ctx.sel] }));
    btn('deploy', 'Deploy', 'D', 'howitzer', () => ctx.client.send({ c: 'deploy', ids: [...ctx.sel] }));
    btn('unload', 'Evacuate', 'U', 'apc', () => { for (const id of ctx.sel) { const u = ctx.client.unitById.get(id); if (u?.owner === ctx.me && u.kind === 'apc') ctx.client.send({ c: 'unload', pid: ctx.me, bid: id }); } });
    for (const [k, name] of BOLTS) btn(k, name, '', k, () => ctx.client.send({ c: 'bolt', pid: ctx.me, ids: this.boltTargets(k), k }));
    btn('unpack', 'Unpack', '', 'pack', () => this.startUnpack()); sep();
    cur = 'power'; host = document.createElement('div'); host.className = 'bgrid'; prod.appendChild(host); reg(host);
    btn('barrage', 'Barrage', 'R', 'barrage', () => (ctx.mode = 'barrage'), true); btn('carpet', 'Carpet Bomb', 'T', 'carpet', () => (ctx.mode = 'carpet'), true);
    btn('markA', 'Ping Attack', 'Z', 'markA', () => (ctx.mode = 'markA')); btn('markD', 'Ping Defend', 'X', 'markD', () => (ctx.mode = 'markD'));
    for (const [id, name, icon] of [['repair', 'Emergency Repair', 'repair'], ['frenzy', 'Battle Cry', 'frenzy'], ['reveal', 'Informants', 'reveal']] as const) btn(id, name, '⇧F', icon, () => (ctx.mode = id), true);
    btn('storm', 'Sandstorm', '⇧G', 'storm', () => (ctx.mode = 'storm'), true);
    btn('flare', 'Illum. Flare', '⇧L', 'reveal', () => (ctx.mode = 'flare'), true);
  }

  private boltTargets(k: string) {
    const c = this.ctx, bit = BOLTS.find((b) => b[0] === k)![2];
    const v = c.client.units.filter((u) => c.sel.has(u.id) && this.boltable(u.kind) && u.owner === c.me && !(u.flags & bit)).sort((a, b) => c.cfg.units[b.kind].cost - c.cfg.units[a.kind].cost)[0];
    return v ? [v.id] : [];
  }
  private boltable(k: string) { return !classic(this.ctx) && factionOf(this.ctx)?.id === 'militia' && !isInf(k as 'squad') && k !== 'builder' && k !== 'truck' && k !== 'convoy'; }
  startUnpack() {
    const c = this.ctx, v = c.client.units.find((u) => c.sel.has(u.id) && u.owner === c.me && u.kind === 'convoy' && u.packed); if (!v) return;
    c.build.convoy = v.id; c.build.type = v.packed as BuildingType; c.mode = 'build'; c.build.ghost = null; c.build.anchor = null; c.build.dir = null;
  }

  private trainBuilding() { const c = this.ctx, b = c.selB !== null ? c.client.bById.get(c.selB) : undefined; return b && b.owner === c.me && b.state === 0 && b.construct >= 1 ? b : undefined; }

  private tip(id: string, b: HTMLElement) {
    const c = this.ctx, cfg = c.cfg, r = b.getBoundingClientRect(), t = this.tipEl; let h = '';
    const u = cfg.units[id as UnitKind] && unitDef(c, id as UnitKind), bd = cfg.buildings[id as 'barracks'], em = costMult(c);
    const role: Record<string, string> = { squad: 'Anti-infantry · captures & garrisons', rpg: 'Anti-armor rockets · weak vs infantry · garrisons', tank: 'Front-line armor', howitzer: 'Long-range artillery · needs a spotter', heli: 'Fast air strike · ignores terrain', builder: 'Constructs buildings', truck: 'Hauls money from depots', turret: 'Static cannon · anti-armor', bunker: 'Static MG nest · anti-infantry · garrisonable', rocketpit: 'Static rockets · anti-armor & anti-air', jeep: 'Fast scout · light MG · captures', aa: 'Mobile flak · anti-air only', sniper: 'Long-range marksman · anti-infantry', radar: 'Wide-area vision · spots enemies', dropzone: 'Armored logistics pad · +$6/s airdrop income & repairs nearby units', market: 'Trade income (+$4/s, upgradable to +$7/s) · fragile raid target', titan: 'Hero super-tank · repairs nearby vehicles', dragon: 'Hero siege tank · rapid fire, rallies nearby troops (+30% fire rate)', phantom: 'Hero commander · invisible while holding fire', apc: 'Fast troop carrier · 5 infantry · light MG, squads inside add firepower', ironside: 'Late heavy tank · breaches bases · slow', hunter: 'Long-range anti-armor missiles · fragile · weak vs infantry', vbied: 'Suicide vehicle · one-shot vs structures, garrisons and armor', medic: 'Unarmed · heals nearby infantry · walks to the wounded', flak: 'Anti-air battery · weak vs ground', emplacement: 'Long-range artillery · minimum range',
      uplink: 'Wide-area vision · painted targets stay visible through fog and stay painted twice as long', recoverybay: 'Repairs nearby units · strips enemy and lost wrecks in range for cash',
      farm: `Income grows +$1/s every minute it survives (up to +$${c.cfg.fx.farm.max}/s)`, speaker: 'Morale aura: heals nearby infantry and lifts Morale', cache: `Hidden from enemies until they come within ${c.cfg.fx.cache.radius}m · heals your units · springs a one-time ambush`,
      convoy: 'A packed-up building on wheels · select it and press Unpack to set it up anywhere' };
    if (u) h = `<b>${nameOf(c, id)}</b> · $${Math.round(u.cost)}<br><span class="role">${role[id] ?? ''}</span><br>${Math.round(u.hp)} HP · range ${Math.round(u.range)} · ${Math.round(u.buildTime)}s<br><i>Built at ${u.producedBy.map((p) => nameOf(c, p)).join(' / ')}</i>`;
    else if (BUILDABLE.includes(id as 'barracks')) h = `<b>${nameOf(c, id)}</b> · $${Math.round(bd.cost * (em?.buildCost ?? 1))}${bd.income ? ` · +$${bd.income}/s` : ''}${role[id] ? `<br><span class="role">${role[id]}</span>` : ''}<br>${Math.round(bd.buildTime * (em?.buildTime ?? 1))}s with one builder · more builders = faster<br><i>Place anywhere · your builder drives over and builds it</i>`;
    else if (id === 'barrage') h = `<b>Artillery Barrage</b> · $${cfg.powers.barrage.cost}<br>${cfg.powers.barrage.shells} shells over ${cfg.powers.barrage.duration}s<br><i>Devastating vs infantry · ${cfg.powers.barrage.cooldown}s cooldown</i>`;
    else if (id === 'carpet') h = `<b>Carpet Bombing</b> · $${cfg.powers.carpet.cost}<br>Bomber run, ${cfg.powers.carpet.bombs} bombs<br><i>Drag to set direction · ${cfg.powers.carpet.cooldown}s cooldown</i>`;
    else if (POWER_TIP[id]) h = POWER_TIP[id](cfg.powers[id as 'repair'] as unknown as Record<string, number>);
    else if (id.startsWith('up:')) { const u = cfg.upgrades[id.slice(3)]; h = `<b>${u.name}</b> · $${u.cost} · ${u.time}s<br>${u.desc}<br><i>Researched at ${nameOf(c, u.building)} · right-click cancels</i>`; }
    else if (BOLTS.some((b) => b[0] === id)) { const X = cfg.fx.bolts; h = `<b>${BOLTS.find((b) => b[0] === id)![1]}</b> · ${X[id as 'armor']} scrap<br>${id === 'armor' ? `+${X.armorHp * 100}% HP` : id === 'rockets' ? `+${X.rocketsDmg * 100}% damage` : `+${X.turboSpeed * 100}% speed`} for one selected vehicle<br><i>Infantry scavenge scrap from wrecks and rubble</i>`; }
    else if (id === 'unpack') h = `<b>Unpack</b><br>Place the packed building; the convoy drives there and sets it up in ${cfg.fx.pack.unpack}s`;
    else if (id === 'deploy') h = `<b>Deploy</b><br>${cfg.abilities.deploy.setup}s setup, then +${cfg.abilities.deploy.range * 100}% range<br><i>Cannot move while deployed · a move order packs up</i>`;
    else if (id === 'hold') h = `<b>Hold Position (J)</b><br>Units stay put and engage enemies in range without chasing<br><i>Ideal for snipers and dug-in infantry</i>`;
    else if (id === 'guard') h = `<b>Guard (G)</b><br>Patrol and defend a point or friendly unit/structure, returning after engaging nearby threats`;
    else if (id === 'scatter') h = `<b>Scatter (V)</b><br>Spread selected units radially outward to dodge incoming artillery and bombs`;
    else h = id === 'markA' ?'<b>Attack Ping</b><br>Calls your allies to attack here' : '<b>Defend Ping</b><br>Calls your allies to defend here';
    if ((b as HTMLElement).dataset.lock) h += `<br><b style="color:#ff9a8a">🔒 ${(b as HTMLElement).dataset.lock}</b>`;
    const z = parseFloat(getComputedStyle(this.root).zoom) || 1;
    t.innerHTML = h; t.style.display = 'block'; t.style.bottom = (innerHeight - r.top + 8) / z + 'px';
    t.style.left = Math.max(t.offsetWidth / 2 + 6, Math.min(innerWidth / z - t.offsetWidth / 2 - 6, (r.left + r.width / 2) / z)) + 'px';
  }

  occupants(id: number) {
    const c = this.ctx, cl = c.client, b = cl.bById.get(id);
    return cl.units.filter((u) => u.owner === c.me && u.garrison && (b?.type === 'tunnel' ? cl.bById.get(u.garrison)?.type === 'tunnel' : u.garrison === id));
  }
  private slotRow(id: number) {
    const c = this.ctx, cl = c.client, b = cl.bById.get(id), v = b ? null : cl.unitById.get(id), team = cl.players[c.me]?.team;
    if (b ? b.owner !== c.me && (b.owner >= 0 || b.gTeam >= 0 && b.gTeam !== team) || (b.type === 'tunnel' && b.owner !== c.me) : v?.owner !== c.me) return '';
    const occ = this.occupants(id), by = new Map<string, typeof occ>();
    for (const u of occ) { const l = by.get(u.kind); if (l) l.push(u); else by.set(u.kind, [u]); }
    return '<div class="slots">' + [...by].map(([k, l]) => {
      const first = l.reduce((a, x) => (x.hp / x.maxHp < a.hp / a.maxHp ? x : a)), hp = l.reduce((a, x) => a + x.hp, 0), mx = l.reduce((a, x) => a + x.maxHp, 0);
      return `<i data-u1="${first.id}" data-hb="${id}" title="${nameOf(c, k)} ×${l.length} · ${Math.round(hp / mx * 100)}% HP\nClick: evacuate one · Shift: all ${l.length}">${ICONS[k] ?? ''}<b style="width:${Math.round(hp / mx * 100)}%"></b><em>${l.length}</em></i>`;
    }).join('') + '</div>' + (occ.length ? `<button class="sell unload" data-unload="${id}">Evacuate all (U)</button>` : '');
  }
  private meter() {
    const c = this.ctx, me = c.client.players[c.me], fid = factionOf(c)?.id; if (!me || classic(c)) return '';
    if (fid === 'aegis') { const R = c.cfg.fx.requisition, v = Math.max(0, Math.round(R.base - R.penalty * me.reqLost)), t = Math.max(0, Math.ceil(me.reqT)); return `<div title="Requisition: paid every ${R.period}s, minus ${R.penalty * 100}% of the value of units lost since the last payout. Recovering a wreck refunds its penalty."><span class="lbl">Requisition</span><b>$${v}</b> <small>${t}s</small></div>`; }
    if (fid === 'dominion') { const M = c.cfg.fx.morale, m = Math.round(me.morale), perks = [m >= M.cheap ? 'cheap infantry' : '', m >= M.fervor ? '+fire rate' : ''].filter(Boolean).join(' · '); return `<div title="Morale: kills, crowds of infantry and Loudspeaker Towers raise it; losses lower it. ${M.cheap}: infantry ${Math.round((1 - M.cheapCost) * 100)}% cheaper · ${M.fervor}: +${M.rof * 100}% fire rate · 100: ${M.surge}s production surge"><span class="lbl">Morale</span><b>${me.surgeT > 0 ? `SURGE ${Math.ceil(me.surgeT)}s` : m}</b>${perks ? ` <small>${perks}</small>` : ''}</div>`; }
    if (fid === 'militia') return `<div title="Scrap: infantry scavenge it from wrecks and rubble. Spend it on vehicle bolt-ons."><span class="lbl">Scrap</span><b>${Math.floor(me.scrap)} ⚙</b></div>`;
    return '';
  }
  private statusLines(sel: { owner: number; kind: string; dug: boolean; cover: boolean; painted: boolean; flags: number; packed: string | null }[]) {
    const c = this.ctx, mine = sel.filter((u) => u.owner === c.me), out: string[] = [];
    const dug = mine.filter((u) => u.dug).length; if (dug) out.push(`<div style="color:#d9b46a">⛉ ${dug} dug in · −${Math.round((1 - c.cfg.fx.dig.dmg) * 100)}% damage taken</div>`);
    const cov = mine.filter((u) => u.cover).length; if (cov) out.push(`<div style="color:#8cd8ff">⛨ ${cov} in crater cover · −25% damage taken</div>`);
    const bolts = BOLTS.filter(([, , bit]) => mine.some((u) => u.flags & bit)).map(([, n]) => n); if (bolts.length) out.push(`<div style="color:#ffb35a">⚙ ${bolts.join(' · ')}</div>`);
    const pk = mine.find((u) => u.packed); if (pk) out.push(`<div style="color:#d9b46a">Packed ${nameOf(c, pk.packed!)} · Unpack to set it up</div>`);
    if (sel.some((u) => u.owner !== c.me && u.painted)) out.push('<div style="color:#ff6b5a">◎ Painted · +10% damage from US forces</div>');
    return out.join('');
  }
  private tipBtn: HTMLElement | null = null; private goalsOpen = true; private goalsAuto = true; private sellArm = -1;
  private goals() {
    const c = this.ctx, cl = c.client, el = this.root.querySelector('#goals') as HTMLElement, mine = cl.buildings.filter((b) => b.owner === c.me && b.construct >= 1);
    if (!objectivesOn()) { el.style.display = 'none'; return; }
    const me = cl.players[c.me], squads = cl.units.filter((u) => u.owner === c.me && isInf(u.kind)).length;
    const g: [string, boolean][] = [
      ['Select your Builder, build a Supply Center near a depot (8)', mine.some((b) => b.type === 'supplycenter')],
      ['Select the Supply Center and train a Truck (V) to haul money', cl.units.some((u) => u.owner === c.me && u.kind === 'truck')],
      [`Build a ${nameOf(c, 'barracks')} (5), select it and train infantry (1)`, squads >= 4],
      ['Right-click an oil rig with squads to capture it', cl.points.some((p) => p.kind !== 'supply' && p.owner >= 0 && cl.players[p.ownerPlayer]?.id === c.me)],
      ['Garrison a building with squads for cover and range', cl.units.some((u) => u.owner === c.me && u.garrison)],
      [`Build a ${nameOf(c, 'factory')} (6), then a ${nameOf(c, 'techlab')} (9) for artillery and barrages`, mine.some((b) => b.type === 'techlab')],
    ];

    const done = g.filter((x) => x[1]).length, next = g.findIndex((x) => !x[1]);
    if (done === g.length) { el.style.display = 'none'; return; }
    if (this.goalsAuto && done >= 1) { this.goalsAuto = false; this.goalsOpen = false; }
    el.style.display = 'block'; el.classList.toggle('min', !this.goalsOpen);
    setHtmlIfChanged(el, `<h4>Objectives ${done}/${g.length} <button class="x" title="${this.goalsOpen ? 'Collapse' : 'Expand'}">${this.goalsOpen ? '−' : '+'}</button></h4>` + (this.goalsOpen ? g.map(([t, d], i) => `<div class="${d ? 'ok' : i === next ? 'now' : ''}">${d ? '✔' : i === next ? '▶' : '○'} ${t}</div>`).join('') : ''));
    (el.querySelector('.x') as HTMLElement).onclick = () => { this.goalsOpen = !this.goalsOpen; this.goalsAuto = false; };
  }

  handleEvents(events: { t: string; owner?: number; v?: number; x?: number; z?: number }[]) {
    const me = this.ctx.me;
    for (const e of events) {
      if (e.t === 'surge' && e.owner === me) this.showStamp('MORALE SURGE', 'Production speed boosted', 'dominion');
      else if (e.t === 'recovered' && e.owner === me) this.showStamp('WRECK RECOVERED', 'Vehicle returned to service', 'aegis');
      else if (e.t === 'ambush' && e.owner === me) this.showStamp('AMBUSH SPRUNG', 'Hidden cell emerged', 'militia');
      else if (e.t === 'heroReady' && e.owner === me) this.showStamp('HERO DEPLOYED', 'Field commander on station', 'acc');
      else if (e.t === 'requisition' && e.owner === me && (e.v ?? 0) > 0) this.showStamp('REQUISITION APPROVED', `+$${e.v} combat funding`, 'aegis');
      else if (e.t === 'collapse') this.showStamp('STRUCTURE COLLAPSED', 'Rubble blocks the avenue', 'warn');
    }
  }

  showStamp(title: string, sub: string, tone = 'acc') {
    const el = this.stampEl;
    el.dataset.tone = tone;
    (el.children[0] as HTMLElement).textContent = title;
    (el.children[1] as HTMLElement).textContent = sub;
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
    clearTimeout(this.stampTimer);
    this.stampTimer = window.setTimeout(() => el.classList.remove('on'), 2800);
  }

  update(now: number, fps: number, extra: string, frameMs: number) {
    const c = this.ctx, cl = c.client, me = cl.players[c.me]; if (!me) return;
    setStyleIfChanged(this.hint, 'display', c.hint ? 'block' : 'none'); setTextIfChanged(this.hint, c.hint);
    this.hist.push(frameMs); if (this.hist.length > 194) this.hist.shift();
    if (now - this.last < 100) return; this.last = now;
    this.goals();
    if (this.tipBtn && !this.tipBtn.offsetParent) { this.tipBtn = null; this.tipEl.style.display = 'none'; }
    const fac = factionOf(c), dl = daylight(c.cfg.cycle, cl.time), mm = Math.floor(cl.time / 60), ss = Math.floor(cl.time % 60).toString().padStart(2, '0');
    setHtmlIfChanged(this.top, `<div class="fac" style="--c:${hex(me.color)}">${fac?.short ?? ''}</div><div class="cash"><span class="lbl">Funds</span><b>$${Math.floor(me.money).toLocaleString()}</b> <small>+${me.income.toFixed(1)}/s</small></div><div><span class="lbl">Units</span><b>${me.pop}</b></div>
      ${this.meter()}<div><span class="lbl">${dl > 0.5 ? 'Day' : 'Night'}</span><b class="clk">${mm}:${ss}</b>${cl.speed !== 1 ? ` <small>×${cl.speed}</small>` : ''}${cl.paused ? ' <b class="pz">PAUSED</b>' : ''}</div>`);
    const alive = cl.players.filter((p) => !p.defeated).length;
    const sorted = cl.players.slice().sort((a, b) => (a.id === c.me ? -1 : b.id === c.me ? 1 : (a.team === me.team ? 0 : 1) - (b.team === me.team ? 0 : 1) || a.team - b.team || a.id - b.id));
    setHtmlIfChanged(this.roster, `<div class="rh"><span>THEATER ROSTER</span><small>${alive}/${cl.players.length} ACTIVE · HOLD TAB</small></div>` +
      sorted.map((p) => {
        const pf = factionOf(c, p.id), role = p.id === c.me ? 'YOU' : p.team === me.team ? 'ALLY' : 'ENEMY';
        return `<div class="rr${p.defeated ? ' dead' : ''}${p.id === c.me ? ' me' : ''}" style="--c:${hex(p.color)}"><i></i><b>${esc(p.name)}</b><span class="rf">${pf?.name ?? ''}</span><span class="rt ${role.toLowerCase()}">${role} · T${p.team + 1}</span><span class="rs">${p.defeated ? 'DEFEATED' : 'ACTIVE'}</span></div>`;
      }).join(''));
    const qn: Record<string, number> = {};
    for (const b of cl.buildings) if (b.owner === c.me && (c.selB === null || b.id === c.selB)) for (const q of b.queue) qn[q.kind] = (qn[q.kind] ?? 0) + 1;
    const mineB = cl.buildings.filter((x) => x.owner === c.me && x.state === 0);
    const sel = cl.units.filter((u) => c.sel.has(u.id)), tb = this.trainBuilding(), em = costMult(c);
    const hz = sel.filter((u) => u.owner === c.me && u.kind === 'howitzer');
    const apcs = sel.filter((u) => u.owner === c.me && u.kind === 'apc');
    const bolters = sel.filter((u) => u.owner === c.me && this.boltable(u.kind)), convoys = sel.filter((u) => u.owner === c.me && u.kind === 'convoy');
    const combatSel = sel.filter((u) => u.owner === c.me && u.kind !== 'builder' && u.kind !== 'truck');
    const show = { build: sel.some((u) => u.kind === 'builder'), train: !!tb, unit: combatSel.length > 0 || hz.length > 0 || apcs.length > 0 || bolters.length > 0 || convoys.length > 0, power: true, none: false };
    show.none = !show.build && !show.train && !show.unit;
    for (const [g, els] of this.grp) for (const e of els) setStyleIfChanged(e, 'display', show[g as keyof typeof show] ? '' : 'none');
    const pal = paletteFor(c), skirm = !classic(c);
    for (const t of BUILDABLE) {
      const b = this.btns.get(t)!; if (!pal.includes(t)) { setStyleIfChanged(b, 'display', 'none'); continue; }
      setStyleIfChanged(b, 'display', '');
      const d = c.cfg.buildings[t], n = mineB.filter((x) => x.type === t).length, cost = Math.round(d.cost * (em?.buildCost ?? 1)), lock = buildLock(c, t);
      setTextIfChanged(b.querySelector('.c') as HTMLElement, `$${cost}`); setTextIfChanged(b.querySelector('.q') as HTMLElement, n ? `×${n}` : '');
      b.disabled = !!buildBlock(c, t) || me.defeated; b.classList.toggle('locked', !!lock); b.dataset.lock = lock;
      b.classList.toggle('active', c.mode === 'build' && c.build.type === t);
    }
    if (show.build) for (const bg of this.buildGrps) setStyleIfChanged(bg.el, 'display', bg.types.some((t) => pal.includes(t)) ? '' : 'none');
    for (const k of Object.keys(UNIT_NAMES) as UnitKind[]) {
      const b = this.btns.get(k)!, d = unitDef(c, k), ok = !!tb && d.producedBy.includes(tb.type as 'hq') && (UNIT_FACTION[k] ?? fac?.id) === fac?.id, hero = isHero(k);
      setStyleIfChanged(b, 'display', show.train && ok ? '' : 'none');
      const cost = unitPrice(c, k), hcd = hero ? me.heroCd ?? 0 : 0;
      setTextIfChanged(b.querySelector('.c') as HTMLElement, hcd > 0 ? `${Math.ceil(hcd)}s` : `$${cost}`); setTextIfChanged(b.querySelector('.q') as HTMLElement, qn[k] ? `×${qn[k]}` : hero ? '♛' : '');
      if (hero) setStyleIfChanged(b.querySelector('.cd') as HTMLElement, 'height', `${(hcd / c.cfg.hero.respawn) * 100}%`);
      const busy = hero && (cl.units.some((u) => u.owner === c.me && isHero(u.kind)) || cl.buildings.some((x) => x.owner === c.me && x.queue.some((q) => isHero(q.kind))));
      const req = UNIT_REQUIRES[k], ml = missionLock(c.client.mission?.allow, 'units', k), lock = !!ml || (!!req && !mineB.some((x) => x.type === req && x.construct >= 1));
      b.disabled = me.money < cost || me.defeated || lock || busy || hcd > 0; b.classList.toggle('locked', lock); b.dataset.lock = ml || (lock ? `Requires ${nameOf(c, req!)}` : busy ? 'Only one hero at a time' : hcd > 0 ? `Rebuild in ${Math.ceil(hcd)}s` : '');
    }
    const ups = new Set(me.ups ?? []), has = (t: BuildingType) => mineB.some((x) => x.type === t && x.construct >= 1);
    for (const [id, u] of Object.entries(c.cfg.upgrades)) {
      const b = this.btns.get('up:' + id)!, r = tb?.research, mineR = r?.r === id, busy = cl.buildings.some((x) => x.owner === c.me && x.research?.r === id);
      setStyleIfChanged(b, 'display', show.train && tb!.type === upgradeHost(u, fac?.id ?? '', !skirm) && (!u.faction || u.faction === fac?.id) ? '' : 'none'); if (b.style.display) continue;
      const lock = missionLock(c.client.mission?.allow, 'upgrades', id) || upgradeLock(c.cfg, id, fac?.id ?? '', ups, has, (t) => nameOf(c, t), !skirm), done = ups.has(id);
      setTextIfChanged(b.querySelector('.c') as HTMLElement, done ? '' : mineR ? `${Math.ceil(r!.t)}s` : `$${u.cost}`); setTextIfChanged(b.querySelector('.q') as HTMLElement, done ? '✔' : '');
      setStyleIfChanged(b.querySelector('.cd') as HTMLElement, 'height', mineR ? `${(1 - r!.t / u.time) * 100}%` : '0%');
      b.classList.toggle('active', mineR); b.classList.toggle('locked', !!lock && !done); b.dataset.lock = done ? '' : lock || (!mineR && (r || busy) ? 'Research in progress' : '');
      b.disabled = done || me.defeated || (!mineR && (!!lock || !!r || busy || me.money < u.cost));
    }
    this.upSep.style.display = Object.keys(c.cfg.upgrades).some((id) => !this.btns.get('up:' + id)!.style.display) ? '' : 'none';
    setStyleIfChanged(this.btns.get('hold')!, 'display', combatSel.length ? '' : 'none');
    setStyleIfChanged(this.btns.get('guard')!, 'display', combatSel.length ? '' : 'none'); this.btns.get('guard')!.classList.toggle('active', c.mode === 'guard');
    setStyleIfChanged(this.btns.get('scatter')!, 'display', combatSel.length ? '' : 'none');
    setStyleIfChanged(this.btns.get('unload')!, 'display', apcs.length ? '' : 'none'); this.btns.get('unload')!.disabled = !apcs.some((v) => this.occupants(v.id).length);
    const db = this.btns.get('deploy')!; setStyleIfChanged(db, 'display', hz.length ? '' : 'none'); const setting = hz.some((u) => u.deploy === 1), dl2 = setting ? 'Setting Up' : hz.length && hz.every((u) => u.deploy === 2) ? 'Pack Up' : 'Deploy';
    db.classList.toggle('active', hz.some((u) => u.deploy > 0)); setTextIfChanged(db.querySelector('.n .ln') as HTMLElement, dl2); setTextIfChanged(db.querySelector('.n .sn') as HTMLElement, dl2);
    for (const [k, , bit] of BOLTS) { const b = this.btns.get(k)!, cost = c.cfg.fx.bolts[k]; setStyleIfChanged(b, 'display', bolters.length ? '' : 'none'); setTextIfChanged(b.querySelector('.c') as HTMLElement, `${cost} ⚙`); const need = bolters.filter((u) => !(u.flags & bit)).length; setTextIfChanged(b.querySelector('.q') as HTMLElement, need ? '' : '✔'); b.disabled = !need || me.scrap < cost; }
    setStyleIfChanged(this.btns.get('unpack')!, 'display', convoys.length ? '' : 'none');
    const powerOn = (id: PowerKind) => { const f = POWER_FACTION[id]; return (!f || f === fac?.id) && (id !== 'storm' || skirm); };
    for (const id of POWERS) setStyleIfChanged(this.btns.get(id)!, 'display', powerOn(id) ? '' : 'none');
    const pws = POWERS.map((id) => [id, me.cd?.[id] ?? 0, c.cfg.powers[id].cooldown, Math.round(c.cfg.powers[id].cost * (em?.powerCost ?? 1))] as const);
    for (const [id, cd, tot, cost] of pws) { const b = this.btns.get(id)!, req = powerRequires(fac?.id ?? 'aegis', id, !skirm), ml = missionLock(c.client.mission?.allow, 'powers', id), lock = !!ml || !mineB.some((x) => x.type === req && x.construct >= 1); b.classList.toggle('locked', lock); b.dataset.lock = ml || (lock ? `Requires ${nameOf(c, req)}` : ''); setTextIfChanged(b.querySelector('.c') as HTMLElement, cd > 0 ? `${Math.ceil(cd)}s` : `$${cost}`); setStyleIfChanged(b.querySelector('.cd') as HTMLElement, 'height', `${(cd / tot) * 100}%`); b.classList.toggle('active', c.mode === id); b.disabled = cd > 0 || me.money < cost || lock; }

    if (sel.length) {
      const by: Record<string, { n: number; hp: number; mx: number }> = {};
      for (const u of sel) { const e = (by[u.kind] ??= { n: 0, hp: 0, mx: 0 }); e.n++; e.hp += u.hp; e.mx += u.maxHp; }
      setHtmlIfChanged(this.sel, `<h4>Selected · ${sel.length}</h4>` + Object.entries(by).map(([k, e]) => `<div class="su">${ICONS[k] ?? ''}<span>${e.n}× ${nameOf(c, k)}</span><em class="hp"><i style="width:${Math.round(e.hp / e.mx * 100)}%"></i></em></div>`).join('') +
        (sel.some((u) => u.garrison) ? '<div style="color:#7ec8ff">▣ Garrisoned — protected, +35% range</div>' : '') +
        this.statusLines(sel) +
        (sel.length === 1 && sel[0].rank ? `<div style="color:#ffd34d">${'★'.repeat(sel[0].rank)} ${['', 'Veteran', 'Elite', 'Heroic'][sel[0].rank]} · +${sel[0].rank * 12}% dmg</div>` : '') +
        (sel.length === 1 ? `<div style="opacity:.6;margin-top:3px">Altitude ${Math.round(sel[0].y)}m · range ${Math.round(unitDef(c, sel[0].kind, sel[0].owner).range)}</div>` : '') +
        (c.selB !== null && cl.bById.get(c.selB)?.capacity ? this.slotRow(c.selB) : apcs.slice(0, 2).map((v) => (apcs.length > 1 ? `<div class="mute">${nameOf(c, 'apc')} #${apcs.indexOf(v) + 1}</div>` : '') + this.slotRow(v.id)).join('')));
    } else if (c.selB !== null && cl.bById.get(c.selB)) {
      const b = cl.bById.get(c.selB)!;
      const be = b.owner >= 0 ? costMult(c, b.owner) : undefined, inc = (b.construct >= 1 ? b.income : (c.cfg.buildings[b.type as 'hq']?.income ?? (b.type === 'farm' ? c.cfg.fx.farm.base : 0))) * (be?.income ?? 1);
      const gun = c.cfg.buildings[b.type as 'hq']?.gun, prodB = b.owner === c.me && b.construct >= 1 && (b.type === 'tunnel' || Object.values(c.cfg.units).some((u) => u.producedBy.includes(b.type as 'hq')));
      setHtmlIfChanged(this.sel, `<h4>${nameOf(c, b.type, b.owner)}</h4><div class="su">${ICONS[b.type] ?? ''}<span>Integrity ${((b.hp ?? b.frac) * 100) | 0}%</span><em class="hp"><i style="width:${((b.hp ?? b.frac) * 100) | 0}%"></i></em></div>${b.construct < 1 ? `<div class="mute">Under construction ${(b.construct * 100) | 0}%</div>` : ''}${b.capacity ? `<div>${b.type === 'tunnel' ? 'In tunnels' : 'Garrison'} ${b.garrison}/${b.capacity}</div>${this.slotRow(b.id)}` : ''}${inc && b.owner >= 0 ? `<div class="inc">${b.construct >= 1 ? `+$${+inc.toFixed(1)}/s income` : `+$${+inc.toFixed(1)}/s when built`}</div>` : ''}${gun ? `<div class="mute">${gun.weapon} · dmg ${gun.dmg} · range ${gun.range}</div>` : ''}${prodB ? `<div class="mute">${b.rally ? `⚑ ${b.type === 'tunnel' ? 'Exit waypoint' : 'Rally point'} set` : `Right-click map to set ${b.type === 'tunnel' ? 'an exit waypoint' : 'a rally point'}`}</div>` : ''}${b.type === 'cache' && b.owner === c.me ? `<div class="mute">${b.charged ? '⚑ Ambush ready' : 'Ambush spent'} · hidden from enemies</div>` : ''}${b.type === 'farm' && b.owner === c.me && b.construct >= 1 ? `<div class="mute">Grows +$1/s per minute · max +$${c.cfg.fx.farm.max}/s</div>` : ''}<div class="mute">${b.owner >= 0 ? cl.players[b.owner].name : 'Neutral'}</div>${prodB && b.type !== 'tunnel' ? `<button class="sell" data-repeat="${b.id}">${b.repeat ? '⟳ Repeat production: ON' : '⟳ Repeat production: OFF'}</button>` : ''}${b.owner === c.me && skirm && fac?.id === 'militia' && b.construct >= 1 && PACKABLE.includes(b.type as BuildingType) ? `<button class="sell" data-pack="${b.id}">Pack up &amp; move</button>` : ''}${b.owner === c.me && b.state === 0 ? `<button class="sell" data-sell="${b.id}">${this.sellArm === b.id ? 'Click again to confirm' : `Sell +$${Math.round(sellValue(c.cfg, b.type as 'hq') * (b.construct >= 1 ? 1 : b.construct))}`}</button>` : ''}`);
    } else setHtmlIfChanged(this.sel, `<h4>No selection</h4><div style="opacity:.6">Drag to box-select · Ctrl+A all units</div>`);

    const ov = this.root.querySelector('#ovw') as HTMLElement, idle = cl.units.filter((u) => u.owner === c.me && u.kind === 'builder' && u.idle).length, army = cl.units.filter((u) => u.owner === c.me && !u.garrison && u.kind !== 'builder' && u.kind !== 'truck').length;
    const wounded = cl.units.filter((u) => u.owner === c.me && !u.garrison && u.hp < u.maxHp * 0.85).length;
    setTextIfChanged(ov.children[1].querySelector('b') as HTMLElement, String(idle)); ov.children[1].classList.toggle('hot', idle > 0);
    setTextIfChanged(ov.children[2].querySelector('b') as HTMLElement, String(army));
    setTextIfChanged(ov.children[3].querySelector('b') as HTMLElement, String(wounded)); ov.children[3].classList.toggle('hot', wounded > 0);

    const qbTypes: BuildingType[] = ['hq', 'barracks', 'factory', 'helipad', 'techlab'];
    const qbHtml = qbTypes.map((t) => {
      const own = cl.buildings.filter((b) => b.owner === c.me && b.type === t && b.construct >= 1 && b.state === 0);
      if (!own.length) return '';
      const busy = own.some((b) => b.queue.length > 0 || b.research);
      const act = !!tb && tb.type === t;
      return `<button data-qb="${t}" class="${act ? 'on' : ''}${busy ? ' busy' : ''}" title="${nameOf(c, t)} (${own.length}) · Click to cycle, double-click to center">${ICONS[t] ?? ''}<b>${own.length}</b></button>`;
    }).join('');
    this.qbar.style.display = qbHtml ? 'flex' : 'none';
    setHtmlIfChanged(this.qbar, qbHtml);

    const grps = c.controls?.getGroups() ?? [];
    this.gbar.style.display = grps.length ? 'flex' : 'none';
    setHtmlIfChanged(this.gbar, grps.map((g) => `<button data-gn="${g.n}" title="Group ${g.n} (${g.count} units) · Click to select, double-click to center"><kbd>${g.n}</kbd>${ICONS[g.kind] ?? ''}<b>${g.count}</b></button>`).join(''));
    const lines: { owner: number; text: string; n: number }[] = [];
    for (const l of cl.chat.slice(-20)) { const p = lines[lines.length - 1]; if (p && p.owner === l.owner && p.text === l.text) p.n++; else lines.push({ owner: l.owner, text: l.text, n: 1 }); }
    lines.splice(0, lines.length - 5);
    this.chat.style.display = lines.length ? 'block' : 'none';
    setHtmlIfChanged(this.chat, lines.map((l) => `<div><b style="color:${hex(cl.players[l.owner]?.color ?? 0xffffff)}">${esc(cl.players[l.owner]?.name)}:</b> ${esc(l.text)}${l.n > 1 ? ` <small>×${l.n}</small>` : ''}</div>`).join(''));
    const mine = cl.buildings.filter((b) => b.owner === c.me && b.queue.length && (!tb || b.id === tb.id)), res = cl.buildings.filter((b) => b.owner === c.me && b.research && (!tb || b.id === tb.id));
    this.queue.style.display = mine.length || res.length ? 'block' : 'none';
    setHtmlIfChanged(this.queue, '<h4>Production</h4>' + mine.map((b) => { const q = b.queue[0]; const f = 1 - q.t / unitDef(c, q.kind).buildTime; return `<div class="r"><span>${nameOf(c, q.kind)}</span><span>${Math.max(0, q.t).toFixed(0)}s</span></div><div class="bar"><i style="width:${Math.max(0, f) * 100}%"></i></div><div class="qi">${b.queue.map((x, i) => `<span data-bid="${b.id}" data-i="${i}" title="Click to cancel (${i ? 'full' : 'half'} refund)">${ICONS[x.kind] ?? ''}</span>`).join('')}</div>`; }).join('') +
      res.map((b) => { const r = b.research!, u = c.cfg.upgrades[r.r]; return `<div class="r" data-rb="${b.id}" title="Click to cancel (full refund)"><span>▲ ${u.name}</span><span>${Math.max(0, r.t).toFixed(0)}s</span></div><div class="bar"><i style="width:${Math.max(0, 1 - r.t / u.time) * 100}%"></i></div>`; }).join(''));

    this.perf.style.display = c.debug.showPerf ? 'block' : 'none';
    if (c.debug.showPerf) {
      (this.perf.firstElementChild as HTMLElement).innerHTML = extra;
      const g = this.graph.getContext('2d')!, w = 388, h = 76; g.clearRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.moveTo(0, h - 16.6 * 2); g.lineTo(w, h - 16.6 * 2); g.stroke();
      g.fillStyle = '#6cf29a'; this.hist.forEach((v, i) => { const bh = Math.min(h, v * 2); g.fillStyle = v > 22 ? '#ff6b5a' : v > 17 ? '#f0c040' : '#6cf29a'; g.fillRect(i * 2, h - bh, 1.6, bh); });
    }
    void fps;
    if (!this.ended && (cl.winner !== -2 || me.defeated)) { this.ended = true; this.endScreen(cl.winner === me.team); }
  }

  private wasPaused = false;
  setMenu(open: boolean) {
    const c = this.ctx, cl = c.client, el = document.getElementById('menu')!; if (c.menuOpen === open) return; c.menuOpen = open;
    if (!open) { el.classList.remove('on'); if (!this.wasPaused) cl.send({ c: 'pause', v: false }); return; }
    this.wasPaused = cl.paused; cl.send({ c: 'pause', v: true }); c.mode = null; c.build.ghost = null; c.carpet = null;
    const fac = factionOf(c), t = `${Math.floor(cl.time / 60)}:${Math.floor(cl.time % 60).toString().padStart(2, '0')}`;
    el.innerHTML = `<div class="pmenu"><div class="pcol"><div class="ph"><span class="tag">${fac?.short ?? ''}</span><div><h2>Operations Paused</h2><small>${cl.mapName} · ${fac?.name ?? ''} · ${t}</small></div></div>
      <button class="cta" data-a="resume"><span>RESUME</span></button>
      <div class="opts"><button class="ghost" data-a="save">SAVE GAME</button><button class="ghost" data-a="load">LOAD GAME</button></div>
      <div class="opts"><div><label>Graphics</label><div id="mq"></div></div><div><label>Sound</label><div id="mv"></div></div></div>
      <div class="opts"><button class="ghost" data-o="obj"></button></div>
      <button class="ghost danger" data-a="quit">ABANDON MISSION</button></div><div class="keys">${keysHtml(fac?.id ?? '-')}</div></div>`;
    const mq = el.querySelector('#mq')!;
    const dq = () => mq.replaceChildren(cselect((['low', 'medium', 'high', 'ultra'] as Quality[]).map((v) => ({ v, l: v[0].toUpperCase() + v.slice(1) })), c.stage.quality, (v) => { c.stage.setQuality(v as Quality); saveQuality(v as Quality); dq(); }));
    const mv = el.querySelector('#mv')!, dv = () => mv.replaceChildren(cselect([['0', 'Off'], ['0.35', 'Low'], ['0.7', 'Medium'], ['1', 'High']].map(([v, l]) => ({ v, l })), String(c.sfx.volume), (v) => { c.sfx.setVolume(+v); dv(); }));
    dq(); dv();
    const ob = el.querySelector<HTMLElement>('[data-o="obj"]')!, drawOb = () => (ob.textContent = `TUTORIAL OBJECTIVES: ${objectivesOn() ? 'ON' : 'OFF'}`);
    ob.onclick = () => { saveObjectives(!objectivesOn()); drawOb(); }; drawOb();
    el.querySelector('.pcol .opts:last-of-type')?.after(gfxPanel(() => c.stage.setQuality(c.stage.quality)));
    el.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => (b.onclick = () => (b.dataset.a === 'save' || b.dataset.a === 'load' ? openSlots(b.dataset.a) : b.dataset.a === 'quit' ? (b.classList.contains('arm') ? c.quit() : (b.classList.add('arm'), (b.textContent = 'CLICK AGAIN TO CONFIRM'))) : this.setMenu(false))));
    el.classList.add('on');
  }

  private endScreen(win: boolean) {
    const el = document.getElementById('screen')!, c = this.ctx, me = c.client.players[c.me], medals = c.spectate ? [] : endMatch(c.client, c.me, win);
    el.style.display = 'flex';
    el.innerHTML = `<div class="card end"><small class="lk">${c.client.mapName} · ${Math.floor(c.client.time / 60)}m ${Math.floor(c.client.time % 60)}s</small><h1 style="color:${win ? '#6cf29a' : '#ff6b5a'}">${win ? 'VICTORY' : 'DEFEAT'}</h1>
      ${endStats(c)}
      ${newMedalsHtml(medals)}
      <button id="again" class="cta"><span>PLAY AGAIN</span></button><button id="mmenu" class="ghost">MAIN MENU</button><button id="watch" class="ghost">KEEP WATCHING</button></div>`;
    (el.querySelector('#again') as HTMLElement).onclick = () => location.reload();
    (el.querySelector('#mmenu') as HTMLElement).onclick = () => backToMenu();
    (el.querySelector('#watch') as HTMLElement).onclick = () => (el.style.display = 'none');
  }
}
