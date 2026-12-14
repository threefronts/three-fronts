import { UNIT_NAMES } from '../../sim/names';
import { BUILDABLE, BUILD_GROUPS, canBuildWith, isHero, isLabor, POWERS, POWER_FACTION, UNIT_REQUIRES, upgradeHost, upgradeLock, type BuildingType, type PowerKind, type UnitKind } from '../../sim/config';
import { powerRequires, unitAllowed } from '../../sim/factions';
import { seats } from '../input/rules';
import { missionLock } from '../../campaign/allow';
import { classic, costMult, factionOf, nameOf, paletteFor, unitDef, unitPrice, type Ctx } from '../ctx';
import { KEYS, keyFor } from '../keys';
import { ICONS } from '../icons';
import { setStyleIfChanged, setTextIfChanged } from './dom';
import { BOLTS, boltable, buildBlock, buildLock, occupants, trainBuilding } from './rules';
import type { Tooltip } from './tooltip';

const SHORT: Record<string, string> = { hold: 'Hold', guard: 'Guard', scatter: 'Scatter', uplink: 'Uplink', recoverybay: 'Bay', farm: 'Farm', speaker: 'Speaker', cache: 'Cache', storm: 'Storm', armor: 'Armor', rockets: 'Rockets', turbo: 'Turbo', unpack: 'Unpack', factory: 'Factory', squad: 'Rifle', tank: 'Tank', howitzer: 'Gun', heli: 'Gunship', supplycenter: 'Supply', techlab: 'Tech', turret: 'Turret', bunker: 'Bunker', rocketpit: 'Rockets', rpg: 'AT', apc: 'APC', medic: 'Medic', unload: 'Unload', builder: 'Builder', truck: 'Truck', carpet: 'Carpet', markA: 'Attack', markD: 'Defend', jeep: 'Jeep', aa: 'AA', sniper: 'Sniper', ironside: 'Heavy', hunter: 'ATGM', vbied: 'Bomb', radar: 'Radar', dropzone: 'Drop', flak: 'Flak', emplacement: 'Artillery', market: 'Market', titan: 'Hero', dragon: 'Hero', phantom: 'Hero', deploy: 'Deploy', repair: 'Repair', frenzy: 'Rally', reveal: 'Reveal' };

export class CommandCard {
  private btns = new Map<string, HTMLButtonElement>();
  private buildGrps: { el: HTMLElement; types: BuildingType[] }[] = [];
  private grp = new Map<string, HTMLElement[]>();
  private upSep!: HTMLElement;
  private tipBtn: HTMLElement | null = null;
  private cur = 'power';
  private host: HTMLElement;

  constructor(private ctx: Ctx, private prod: HTMLElement, private tooltip: Tooltip) {
    this.host = prod;
    prod.insertAdjacentHTML('beforeend', '<div class="dh">Select a <b>building</b> to train units there · select a <b>builder</b> to construct</div>'); this.grp.set('none', [prod.lastElementChild as HTMLElement]);
    this.cur = 'build';
    for (const bg of BUILD_GROUPS) {
      const wrap = document.createElement('div'); wrap.className = 'bgrp'; wrap.dataset.cat = bg.id;
      wrap.innerHTML = `<div class="bgrp-h">${bg.title}</div><div class="bgrid"></div>`;
      prod.appendChild(wrap); this.reg(wrap);
      this.buildGrps.push({ el: wrap, types: bg.types });
      this.host = wrap.querySelector('.bgrid') as HTMLElement;
      for (const t of bg.types) this.btn(t, nameOf(ctx, t), keyFor(ctx, t).toUpperCase(), t, () => ctx.startBuild(t));
    }
    this.host = prod; this.sep(); this.cur = 'train';
    for (const k of Object.keys(UNIT_NAMES) as UnitKind[]) this.btn(k, nameOf(ctx, k), KEYS[k].toUpperCase(), k, (e) => {
      const bid = trainBuilding(ctx)?.id;
      const count = e.shiftKey && !isHero(k) ? 5 : 1;
      for (let i = 0; i < count; i++) ctx.client.send({ c: 'queue', pid: ctx.me, kind: k, bid });
    }, isHero(k));
    this.sep(); this.upSep = prod.lastElementChild as HTMLElement;
    for (const [id, u] of Object.entries(ctx.cfg.upgrades)) this.btn('up:' + id, u.name, '', u.icon, () => ctx.client.send({ c: 'research', pid: ctx.me, id, bid: trainBuilding(ctx)?.id }), true);
    this.sep(); this.cur = 'unit';
    this.btn('hold', 'Hold Position', 'J', 'markD', () => ctx.client.send({ c: 'hold', ids: [...ctx.sel] }));
    this.btn('guard', 'Guard', 'G', 'bunker', () => (ctx.mode = 'guard'));
    this.btn('scatter', 'Scatter', 'V', 'jeep', () => ctx.client.send({ c: 'scatter', ids: [...ctx.sel] }));
    this.btn('deploy', 'Deploy', 'D', 'howitzer', () => ctx.client.send({ c: 'deploy', ids: [...ctx.sel] }));
    this.btn('unload', 'Evacuate', 'U', 'apc', () => { for (const id of ctx.sel) { const u = ctx.client.unitById.get(id); if (u?.owner === ctx.me && seats(ctx, u)) ctx.client.send({ c: 'unload', pid: ctx.me, bid: id }); } });
    for (const [k, name] of BOLTS) this.btn(k, name, '', k, () => ctx.client.send({ c: 'bolt', pid: ctx.me, ids: this.boltTargets(k), k }));
    this.btn('unpack', 'Unpack', '', 'pack', () => this.startUnpack()); this.sep();
    this.cur = 'power'; this.host = document.createElement('div'); this.host.className = 'bgrid'; prod.appendChild(this.host); this.reg(this.host);
    this.btn('barrage', 'Barrage', 'R', 'barrage', () => (ctx.mode = 'barrage'), true); this.btn('carpet', 'Carpet Bomb', 'T', 'carpet', () => (ctx.mode = 'carpet'), true);
    this.btn('markA', 'Ping Attack', 'Z', 'markA', () => (ctx.mode = 'markA')); this.btn('markD', 'Ping Defend', 'X', 'markD', () => (ctx.mode = 'markD'));
    for (const [id, name, icon] of [['repair', 'Emergency Repair', 'repair'], ['frenzy', 'Battle Cry', 'frenzy'], ['reveal', 'Informants', 'reveal']] as const) this.btn(id, name, '⇧F', icon, () => (ctx.mode = id), true);
    this.btn('storm', 'Sandstorm', '⇧G', 'storm', () => (ctx.mode = 'storm'), true);
    this.btn('flare', 'Illum. Flare', '⇧L', 'reveal', () => (ctx.mode = 'flare'), true);
  }

  private reg(el: HTMLElement) { const l = this.grp.get(this.cur) ?? []; l.push(el); this.grp.set(this.cur, l); }

  private sep() { this.prod.insertAdjacentHTML('beforeend', '<div class="sep"></div>'); this.reg(this.prod.lastElementChild as HTMLElement); }

  private btn(id: string, name: string, key: string, icon: string, fn: (e: MouseEvent) => void, cd = false) {
    const ctx = this.ctx, b = document.createElement('button');
    b.innerHTML = `${ICONS[icon]}<div class="n"><span class="ln">${name}</span><span class="sn">${SHORT[id] ?? name}</span></div><div class="c"></div>${key ? `<span class="k">${key}</span>` : ''}<span class="q"></span><span class="lk">${ICONS.lock}</span>${cd ? '<div class="cd"></div>' : ''}`;
    if (id.startsWith('up:')) b.classList.add('up');
    b.onclick = fn;
    b.oncontextmenu = (e) => { e.preventDefault(); const tb = trainBuilding(ctx); if (tb?.research && id === 'up:' + tb.research.r) ctx.client.send({ c: 'cancelResearch', pid: ctx.me, bid: tb.id }); if (tb && ctx.cfg.units[id as UnitKind]) { const i = tb.queue.map((q) => q.kind).lastIndexOf(id as UnitKind); if (i >= 0) ctx.client.send({ c: 'dequeue', pid: ctx.me, bid: tb.id, index: i }); } };
    b.onmouseenter = () => { this.tipBtn = b; this.tooltip.show(id, b); };
    b.onmouseleave = () => { this.tipBtn = null; this.tooltip.hide(); };
    this.host.appendChild(b); this.btns.set(id, b); if (this.host === this.prod) this.reg(b);
  }

  private boltTargets(k: string) {
    const c = this.ctx, bit = BOLTS.find((b) => b[0] === k)![2];
    const v = c.client.units.filter((u) => c.sel.has(u.id) && boltable(c, u.kind) && u.owner === c.me && !(u.flags & bit)).sort((a, b) => c.cfg.units[b.kind].cost - c.cfg.units[a.kind].cost)[0];
    return v ? [v.id] : [];
  }

  startUnpack() {
    const c = this.ctx, v = c.client.units.find((u) => c.sel.has(u.id) && u.owner === c.me && u.kind === 'convoy' && u.packed); if (!v) return;
    c.build.convoy = v.id; c.build.type = v.packed as BuildingType; c.mode = 'build'; c.build.ghost = null; c.build.anchor = null; c.build.dir = null;
  }

  update() {
    const c = this.ctx, cl = c.client, me = cl.players[c.me]!, fac = factionOf(c);
    if (this.tipBtn && !this.tipBtn.offsetParent) { this.tipBtn = null; this.tooltip.hide(); }
    const qn: Record<string, number> = {};
    for (const b of cl.buildings) if (b.owner === c.me && (c.selB === null || b.id === c.selB)) for (const q of b.queue) qn[q.kind] = (qn[q.kind] ?? 0) + 1;
    const mineB = cl.buildings.filter((x) => x.owner === c.me && x.state === 0);
    const sel = cl.units.filter((u) => c.sel.has(u.id)), tb = trainBuilding(c), em = costMult(c);
    const hz = sel.filter((u) => u.owner === c.me && (u.kind === 'howitzer' || u.kind === 'chinook')), lifts = hz.filter((u) => u.kind === 'chinook');
    const apcs = sel.filter((u) => u.owner === c.me && seats(c, u) > 0);
    const bolters = sel.filter((u) => u.owner === c.me && boltable(c, u.kind)), convoys = sel.filter((u) => u.owner === c.me && u.kind === 'convoy');
    const combatSel = sel.filter((u) => u.owner === c.me && !isLabor(u.kind));
    const show = { build: sel.some((u) => canBuildWith(u.kind)), train: !!tb, unit: combatSel.length > 0 || hz.length > 0 || apcs.length > 0 || bolters.length > 0 || convoys.length > 0, power: true, none: false };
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
      const b = this.btns.get(k)!, d = unitDef(c, k), ok = !!tb && d.producedBy.includes(tb.type as 'hq') && !!fac && unitAllowed(fac.id, k), hero = isHero(k);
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
    setStyleIfChanged(this.btns.get('unload')!, 'display', apcs.length ? '' : 'none'); this.btns.get('unload')!.disabled = !apcs.some((v) => occupants(c, v.id).length);
    const db = this.btns.get('deploy')!; setStyleIfChanged(db, 'display', hz.length ? '' : 'none'); const setting = hz.some((u) => u.deploy === 1), dl2 = lifts.length === hz.length ? (setting ? 'Landing' : lifts.every((u) => u.deploy === 2) ? 'Take Off' : 'Land') : setting ? 'Setting Up' : hz.length && hz.every((u) => u.deploy === 2) ? 'Pack Up' : 'Deploy';
    db.classList.toggle('active', hz.some((u) => u.deploy > 0)); setTextIfChanged(db.querySelector('.n .ln') as HTMLElement, dl2); setTextIfChanged(db.querySelector('.n .sn') as HTMLElement, dl2);
    for (const [k, , bit] of BOLTS) { const b = this.btns.get(k)!, cost = c.cfg.fx.bolts[k]; setStyleIfChanged(b, 'display', bolters.length ? '' : 'none'); setTextIfChanged(b.querySelector('.c') as HTMLElement, `${cost} ⚙`); const need = bolters.filter((u) => !(u.flags & bit)).length; setTextIfChanged(b.querySelector('.q') as HTMLElement, need ? '' : '✔'); b.disabled = !need || me.scrap < cost; }
    setStyleIfChanged(this.btns.get('unpack')!, 'display', convoys.length ? '' : 'none');
    const powerOn = (id: PowerKind) => { const f = POWER_FACTION[id]; return (!f || f === fac?.id) && (id !== 'storm' || skirm); };
    for (const id of POWERS) setStyleIfChanged(this.btns.get(id)!, 'display', powerOn(id) ? '' : 'none');
    const pws = POWERS.map((id) => [id, me.cd?.[id] ?? 0, c.cfg.powers[id].cooldown, Math.round(c.cfg.powers[id].cost * (em?.powerCost ?? 1))] as const);
    for (const [id, cd, tot, cost] of pws) { const b = this.btns.get(id)!, req = powerRequires(fac?.id ?? 'aegis', id, !skirm), ml = missionLock(c.client.mission?.allow, 'powers', id), lock = !!ml || !mineB.some((x) => x.type === req && x.construct >= 1); b.classList.toggle('locked', lock); b.dataset.lock = ml || (lock ? `Requires ${nameOf(c, req)}` : ''); setTextIfChanged(b.querySelector('.c') as HTMLElement, cd > 0 ? `${Math.ceil(cd)}s` : `$${cost}`); setStyleIfChanged(b.querySelector('.cd') as HTMLElement, 'height', `${(cd / tot) * 100}%`); b.classList.toggle('active', c.mode === id); b.disabled = cd > 0 || me.money < cost || lock; }
  }
}
