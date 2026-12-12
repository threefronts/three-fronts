import type { UnitKind } from '../sim/config';
import { BUILD_KEYS, KEYS, UNIT_NAMES, costMult, factionOf, nameOf, unitDef, type Ctx } from './ctx';
import { daylight } from '../sim/daycycle';
import { ICONS } from './icons';
import { cselect } from './select';
import { SPEEDS, gameSettings, saveGameSettings, saveQuality, type DayMode } from './settings';
import type { Quality } from '../render/stage';
import { BUILDABLE, BUILD_REQUIRES, DEFENSES, FACTION_ONLY, POWER_REQUIRES, UNIT_REQUIRES, isInf, sellValue, type BuildingType } from '../sim/config';

// innerHTML rebuilds every 100 ms; skip identical writes to avoid layout/style churn.
const put = (el: HTMLElement, h: string) => { if ((el as { _h?: string })._h !== h) { el.innerHTML = h; (el as { _h?: string })._h = h; } };
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
export const buildLock = (c: Ctx, t: BuildingType) => {
  const miss = (BUILD_REQUIRES[t] ?? []).filter((r) => !c.client.buildings.some((x) => x.owner === c.me && x.state === 0 && x.type === r && x.construct >= 1));
  return miss.length ? `Requires ${miss.map((r) => nameOf(c, r)).join(' + ')}` : '';
};
export const buildBlock = (c: Ctx, t: BuildingType) => {
  const cost = Math.round(c.cfg.buildings[t].cost * (costMult(c)?.buildCost ?? 1));
  return buildLock(c, t) || ((c.client.players[c.me]?.money ?? 0) < cost ? `Need $${cost}` : '');
};
const SHORT: Record<string, string> = { factory: 'Factory', squad: 'Rifle', tank: 'Tank', howitzer: 'Gun', heli: 'Gunship', supplycenter: 'Supply', techlab: 'Tech', turret: 'Turret', bunker: 'Bunker', rocketpit: 'Rockets', rpg: 'AT', builder: 'Builder', truck: 'Truck', carpet: 'Carpet', markA: 'Attack', markD: 'Defend', jeep: 'Jeep', aa: 'AA', sniper: 'Sniper', radar: 'Radar', dropzone: 'Drop', flak: 'Flak', emplacement: 'Artillery' };

export class Hud {
  root = document.getElementById('hud')!; private last = 0; private ended = false;
  private top!: HTMLElement; private sel!: HTMLElement; private chat!: HTMLElement; private queue!: HTMLElement; private hint!: HTMLElement; private perf!: HTMLElement;
  private btns = new Map<string, HTMLButtonElement>(); private grp = new Map<string, HTMLElement[]>(); private tipEl!: HTMLElement; private graph!: HTMLCanvasElement; private hist: number[] = [];
  mmCanvas!: HTMLCanvasElement;

  constructor(private ctx: Ctx) {
    this.root.innerHTML = `
      <div id="top" class="panel"></div><button id="menuBtn" class="panel" title="Menu (Esc)"><i></i><i></i><i></i></button><div id="hint"></div>
      <div id="goals" class="panel"></div><div id="ovw" class="panel"><button data-o="hq" title="Jump to HQ (H)">⌂ HQ <kbd>H</kbd></button><button data-o="idle" title="Next idle builder (I)">⚒ Idle <b>0</b> <kbd>I</kbd></button><button data-o="army" title="Select all combat units">⚔ Army <b>0</b></button></div><div id="mm" class="panel"><canvas></canvas></div>
      <div id="sel" class="panel"></div><div id="chat" class="panel"></div><div id="queue" class="panel"></div>
      <div id="prod" class="panel"></div><div id="tip"></div><div id="perf" class="panel"><div></div><canvas width="388" height="76"></canvas></div>`;
    const g = (id: string) => this.root.querySelector('#' + id) as HTMLElement;
    this.tipEl = g('tip'); this.top = g('top'); this.sel = g('sel'); this.chat = g('chat'); this.queue = g('queue'); this.hint = g('hint'); this.perf = g('perf');
    this.sel.addEventListener('click', (e) => {
      const ul = +((e.target as HTMLElement).dataset?.unload ?? -1); if (ul >= 0) { ctx.client.send({ c: 'unload', pid: ctx.me, bid: ul }); return; }
      const id = +((e.target as HTMLElement).dataset?.sell ?? -1); if (id < 0) return;
      const b = ctx.client.bById.get(id); if (!b) return;
      if (b.type === 'hq' && this.sellArm !== id) { this.sellArm = id; setTimeout(() => (this.sellArm = -1), 3000); return; }
      this.sellArm = -1; ctx.client.send({ c: 'sell', pid: ctx.me, bid: id }); ctx.selB = null;
    });
    g('menuBtn').onclick = () => ctx.menu(true);
    g('ovw').onclick = (e) => { const o = (e.target as HTMLElement).closest('button')?.dataset.o; if (o === 'hq') ctx.controls?.centerBase(); else if (o === 'idle') ctx.controls?.nextIdle(); else if (o === 'army') ctx.controls?.selectArmy(); };
    g('queue').onclick = (e) => { const s = (e.target as HTMLElement).closest('[data-bid]') as HTMLElement | null; if (s) ctx.client.send({ c: 'dequeue', pid: ctx.me, bid: +s.dataset.bid!, index: +s.dataset.i! }); };
    this.mmCanvas = g('mm').querySelector('canvas')!; this.graph = this.perf.querySelector('canvas')!;
    const prod = g('prod'); let cur = 'power';
    const reg = (el: HTMLElement) => { const l = this.grp.get(cur) ?? []; l.push(el); this.grp.set(cur, l); }, btn = (id: string, name: string, key: string, icon: string, fn: () => void, cd = false) => {
      const b = document.createElement('button');
      b.innerHTML = `${ICONS[icon]}<div class="n"><span class="ln">${name}</span><span class="sn">${SHORT[icon] ?? name}</span></div><div class="c"></div><span class="k">${key}</span><span class="q"></span>${cd ? '<div class="cd"></div>' : ''}`;
      b.onclick = fn; b.oncontextmenu = (e) => { e.preventDefault(); const tb = this.trainBuilding(); if (tb && ctx.cfg.units[id as UnitKind]) { const i = tb.queue.map((q) => q.kind).lastIndexOf(id as UnitKind); if (i >= 0) ctx.client.send({ c: 'dequeue', pid: ctx.me, bid: tb.id, index: i }); } }; b.onmouseenter = () => { this.tipBtn = b; this.tip(id, b); }; b.onmouseleave = () => { this.tipBtn = null; this.tipEl.style.display = 'none'; }; prod.appendChild(b); this.btns.set(id, b); reg(b);
    }, sep = () => { prod.insertAdjacentHTML('beforeend', '<div class="sep"></div>'); reg(prod.lastElementChild as HTMLElement); };
    prod.insertAdjacentHTML('beforeend', '<div class="dh">Select a <b>building</b> to train units there · select a <b>builder</b> to construct</div>'); this.grp.set('none', [prod.lastElementChild as HTMLElement]);
    cur = 'build'; for (const t of BUILDABLE) btn(t, nameOf(ctx, t), DEFENSES.includes(t) ? '0' : Object.keys(BUILD_KEYS).find((k) => BUILD_KEYS[k] === t)!, t, () => ctx.startBuild(t));
    sep(); cur = 'train';
    for (const k of Object.keys(UNIT_NAMES) as UnitKind[]) btn(k, nameOf(ctx, k), KEYS[k].toUpperCase(), k, () => ctx.client.send({ c: 'queue', pid: ctx.me, kind: k, bid: this.trainBuilding()?.id }));
    sep(); cur = 'power';
    btn('barrage', 'Barrage', 'R', 'barrage', () => (ctx.mode = 'barrage'), true); btn('carpet', 'Carpet Bomb', 'T', 'carpet', () => (ctx.mode = 'carpet'), true);
    sep();
    btn('markA', 'Ping Attack', 'Z', 'markA', () => (ctx.mode = 'markA')); btn('markD', 'Ping Defend', 'X', 'markD', () => (ctx.mode = 'markD'));
  }

  private trainBuilding() { const c = this.ctx, b = c.selB !== null ? c.client.bById.get(c.selB) : undefined; return b && b.owner === c.me && b.state === 0 && b.construct >= 1 ? b : undefined; }

  private tip(id: string, b: HTMLElement) {
    const c = this.ctx, cfg = c.cfg, r = b.getBoundingClientRect(), t = this.tipEl; let h = '';
    const u = cfg.units[id as UnitKind] && unitDef(c, id as UnitKind), bd = cfg.buildings[id as 'barracks'], em = costMult(c);
    const role: Record<string, string> = { squad: 'Anti-infantry · captures & garrisons', rpg: 'Anti-armor rockets · weak vs infantry', tank: 'Front-line armor', howitzer: 'Long-range artillery · needs a spotter', heli: 'Fast air strike · ignores terrain', builder: 'Constructs buildings', truck: 'Hauls money from depots', turret: 'Static cannon · anti-armor', bunker: 'Static MG nest · anti-infantry · garrisonable', rocketpit: 'Static rockets · anti-armor & anti-air', jeep: 'Fast scout · light MG · captures', aa: 'Mobile flak · anti-air only', sniper: 'Long-range marksman · anti-infantry', radar: 'Wide-area vision · spots enemies', dropzone: 'Passive income · drops cash', flak: 'Anti-air battery · weak vs ground', emplacement: 'Long-range artillery · minimum range' };
    if (u) h = `<b>${nameOf(c, id)}</b> · $${Math.round(u.cost)}<br><span class="role">${role[id] ?? ''}</span><br>${Math.round(u.hp)} HP · range ${Math.round(u.range)} · ${Math.round(u.buildTime)}s<br><i>Built at ${u.producedBy.map((p) => nameOf(c, p)).join(' / ')}</i>`;
    else if (BUILDABLE.includes(id as 'barracks')) h = `<b>${nameOf(c, id)}</b> · $${Math.round(bd.cost * (em?.buildCost ?? 1))}${bd.income ? ` · +$${bd.income}/s` : ''}${role[id] ? `<br><span class="role">${role[id]}</span>` : ''}<br>${Math.round(bd.buildTime * (em?.buildTime ?? 1))}s with one builder · more builders = faster<br><i>Place anywhere · your builder drives over and builds it</i>`;
    else if (id === 'barrage') h = `<b>Artillery Barrage</b> · $${cfg.powers.barrage.cost}<br>${cfg.powers.barrage.shells} shells over ${cfg.powers.barrage.duration}s<br><i>Devastating vs infantry · ${cfg.powers.barrage.cooldown}s cooldown</i>`;
    else if (id === 'carpet') h = `<b>Carpet Bombing</b> · $${cfg.powers.carpet.cost}<br>Bomber run, ${cfg.powers.carpet.bombs} bombs<br><i>Drag to set direction · ${cfg.powers.carpet.cooldown}s cooldown</i>`;
    else h = id === 'markA' ? '<b>Attack Ping</b><br>Calls your allies to attack here' : '<b>Defend Ping</b><br>Calls your allies to defend here';
    if ((b as HTMLElement).dataset.lock) h += `<br><b style="color:#ff9a8a">🔒 ${(b as HTMLElement).dataset.lock}</b>`;
    t.innerHTML = h; t.style.display = 'block'; t.style.left = r.left + r.width / 2 + 'px'; t.style.bottom = innerHeight - r.top + 8 + 'px';
  }

  private tipBtn: HTMLElement | null = null; private goalsOpen = true; private goalsAuto = true; private sellArm = -1;
  private goals() {
    const c = this.ctx, cl = c.client, el = this.root.querySelector('#goals') as HTMLElement, mine = cl.buildings.filter((b) => b.owner === c.me && b.construct >= 1);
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
    el.innerHTML = `<h4>Objectives ${done}/${g.length} <button class="x" title="${this.goalsOpen ? 'Collapse' : 'Expand'}">${this.goalsOpen ? '−' : '+'}</button></h4>` + (this.goalsOpen ? g.map(([t, d], i) => `<div class="${d ? 'ok' : i === next ? 'now' : ''}">${d ? '✔' : i === next ? '▶' : '○'} ${t}</div>`).join('') : '');
    (el.querySelector('.x') as HTMLElement).onclick = () => { this.goalsOpen = !this.goalsOpen; this.goalsAuto = false; };
  }

  update(now: number, fps: number, extra: string, frameMs: number) {
    const c = this.ctx, cl = c.client, me = cl.players[c.me]; if (!me) return;
    this.hint.style.display = c.hint ? 'block' : 'none'; this.hint.textContent = c.hint;
    this.hist.push(frameMs); if (this.hist.length > 194) this.hist.shift();
    if (now - this.last < 100) return; this.last = now;
    this.goals();
    if (this.tipBtn && !this.tipBtn.offsetParent) { this.tipBtn = null; this.tipEl.style.display = 'none'; }
    const fac = factionOf(c), dl = daylight(c.cfg.cycle, cl.time), mm = Math.floor(cl.time / 60), ss = Math.floor(cl.time % 60).toString().padStart(2, '0');
    put(this.top, `<div class="fac" style="--c:${hex(me.color)}">${fac?.short ?? ''}</div><div class="cash"><span class="lbl">Funds</span><b>$${Math.floor(me.money).toLocaleString()}</b> <small>+${me.income.toFixed(1)}/s</small></div><div><span class="lbl">Units</span><b>${me.pop}</b></div>
      <div><span class="lbl">${dl > 0.5 ? 'Day' : 'Night'}</span><b class="clk">${mm}:${ss}</b>${cl.speed !== 1 ? ` <small>×${cl.speed}</small>` : ''}${cl.paused ? ' <b class="pz">PAUSED</b>' : ''}</div>
      ${cl.players.filter((p) => p.id !== c.me).map((p) => `<div class="pl${p.defeated ? ' dead' : ''}" style="--c:${hex(p.color)}"><i></i>${p.name} <small>${factionOf(c, p.id)?.short ?? ''} · ${p.team === me.team ? 'ally' : 'enemy'}</small></div>`).join('')}`);
    const qn: Record<string, number> = {};
    for (const b of cl.buildings) if (b.owner === c.me && (c.selB === null || b.id === c.selB)) for (const q of b.queue) qn[q.kind] = (qn[q.kind] ?? 0) + 1;
    const mineB = cl.buildings.filter((x) => x.owner === c.me && x.state === 0);
    const sel = cl.units.filter((u) => c.sel.has(u.id)), tb = this.trainBuilding(), em = costMult(c);
    const show = { build: sel.some((u) => u.kind === 'builder'), train: !!tb, power: true, none: false };
    show.none = !show.build && !show.train;
    for (const [g, els] of this.grp) for (const e of els) e.style.display = show[g as keyof typeof show] ? '' : 'none';
    const myDef = fac?.defense;
    for (const t of BUILDABLE) {
      const b = this.btns.get(t)!; if (DEFENSES.includes(t) && t !== myDef || (FACTION_ONLY[t] ?? fac?.id) !== fac?.id) { b.style.display = 'none'; continue; }
      const d = c.cfg.buildings[t], n = mineB.filter((x) => x.type === t).length, cost = Math.round(d.cost * (em?.buildCost ?? 1)), lock = buildLock(c, t);
      (b.querySelector('.c') as HTMLElement).textContent = `$${cost}`; (b.querySelector('.q') as HTMLElement).textContent = n ? `×${n}` : '';
      b.disabled = !!buildBlock(c, t) || me.defeated; b.classList.toggle('locked', !!lock); b.dataset.lock = lock;
      b.classList.toggle('active', c.mode === 'build' && c.buildType === t);
    }
    for (const k of Object.keys(UNIT_NAMES) as UnitKind[]) {
      const b = this.btns.get(k)!, d = unitDef(c, k), ok = !!tb && d.producedBy.includes(tb.type as 'hq');
      b.style.display = show.train && ok ? '' : 'none';
      (b.querySelector('.c') as HTMLElement).textContent = `$${d.cost}`; (b.querySelector('.q') as HTMLElement).textContent = qn[k] ? `⏳${qn[k]}` : '';
      const req = UNIT_REQUIRES[k], lock = !!req && !mineB.some((x) => x.type === req && x.construct >= 1);
      b.disabled = me.money < d.cost || me.defeated || lock; b.classList.toggle('locked', lock); b.dataset.lock = lock ? `Requires ${nameOf(c, req!)}` : '';
    }
    const pws: [string, number, number, number][] = [['barrage', me.cdB, c.cfg.powers.barrage.cooldown, c.cfg.powers.barrage.cost], ['carpet', me.cdC, c.cfg.powers.carpet.cooldown, c.cfg.powers.carpet.cost]];
    for (const [id, cd, tot, cost] of pws) { const b = this.btns.get(id)!, req = POWER_REQUIRES[id as 'barrage'], lock = !mineB.some((x) => x.type === req && x.construct >= 1); b.classList.toggle('locked', lock); b.dataset.lock = lock ? `Requires ${nameOf(c, req)}` : ''; (b.querySelector('.c') as HTMLElement).textContent = cd > 0 ? `${Math.ceil(cd)}s` : `$${cost}`; (b.querySelector('.cd') as HTMLElement).style.height = `${(cd / tot) * 100}%`; b.classList.toggle('active', c.mode === id); b.disabled = cd > 0 || me.money < cost || lock; }

    if (sel.length) {
      const by: Record<string, { n: number; hp: number; mx: number }> = {};
      for (const u of sel) { const e = (by[u.kind] ??= { n: 0, hp: 0, mx: 0 }); e.n++; e.hp += u.hp; e.mx += u.maxHp; }
      put(this.sel, `<h4>Selected · ${sel.length}</h4>` + Object.entries(by).map(([k, e]) => `<div class="su">${ICONS[k] ?? ''}<span>${e.n}× ${nameOf(c, k)}</span><em class="hp"><i style="width:${Math.round(e.hp / e.mx * 100)}%"></i></em></div>`).join('') +
        (sel.some((u) => u.garrison) ? '<div style="color:#7ec8ff">▣ Garrisoned — protected, +35% range</div>' : '') +
        (sel.length === 1 && sel[0].rank ? `<div style="color:#ffd34d">${'★'.repeat(sel[0].rank)} ${['', 'Veteran', 'Elite', 'Heroic'][sel[0].rank]} · +${sel[0].rank * 12}% dmg</div>` : '') +
        (sel.length === 1 ? `<div style="opacity:.6;margin-top:3px">Altitude ${sel[0].y.toFixed(1)}m · range ${unitDef(c, sel[0].kind, sel[0].owner).range}</div>` : ''));
    } else if (c.selB !== null && cl.bById.get(c.selB)) {
      const b = cl.bById.get(c.selB)!;
      const gun = c.cfg.buildings[b.type as 'hq']?.gun, prodB = b.owner === c.me && b.construct >= 1 && Object.values(c.cfg.units).some((u) => u.producedBy.includes(b.type as 'hq'));
      put(this.sel, `<h4>${nameOf(c, b.type, b.owner)}</h4><div class="su">${ICONS[b.type] ?? ''}<span>Integrity</span><em class="hp"><i style="width:${(b.frac * 100) | 0}%"></i></em></div>${b.capacity ? `<div>${b.type === 'tunnel' ? 'In tunnels' : 'Garrison'} ${b.garrison}/${b.capacity}</div>` : ''}${b.type === 'tunnel' && b.owner === c.me && b.garrison ? `<button class="sell unload" data-unload="${b.id}">Unload all here (U)</button>` : ''}${gun ? `<div class="mute">${gun.weapon} · dmg ${gun.dmg} · range ${gun.range}</div>` : ''}${prodB ? `<div class="mute">${b.rally ? '⚑ Rally point set' : 'Right-click map to set a rally point'}</div>` : ''}<div class="mute">${b.owner >= 0 ? cl.players[b.owner].name : 'Neutral'}</div>${b.owner === c.me && b.state === 0 ? `<button class="sell" data-sell="${b.id}">${this.sellArm === b.id ? 'Click again to confirm' : `Sell +$${Math.round(sellValue(c.cfg, b.type as 'hq') * (b.construct >= 1 ? 1 : b.construct))}`}</button>` : ''}`);
    } else put(this.sel, `<h4>No selection</h4><div style="opacity:.6">Drag to box-select · Ctrl+A all units</div>`);

    const ov = this.root.querySelector('#ovw') as HTMLElement, idle = cl.units.filter((u) => u.owner === c.me && u.kind === 'builder' && u.idle).length, army = cl.units.filter((u) => u.owner === c.me && !u.garrison && u.kind !== 'builder' && u.kind !== 'truck').length;
    (ov.children[1].querySelector('b') as HTMLElement).textContent = String(idle); ov.children[1].classList.toggle('hot', idle > 0); (ov.children[2].querySelector('b') as HTMLElement).textContent = String(army);
    const lines = cl.chat.slice(-5);
    this.chat.style.display = lines.length ? 'block' : 'none';
    put(this.chat, lines.map((l) => `<div><b style="color:${hex(cl.players[l.owner]?.color ?? 0xffffff)}">${cl.players[l.owner]?.name ?? ''}:</b> ${l.text}</div>`).join(''));
    const mine = cl.buildings.filter((b) => b.owner === c.me && b.queue.length && (!tb || b.id === tb.id));
    this.queue.style.display = mine.length ? 'block' : 'none';
    put(this.queue, '<h4>Production</h4>' + mine.map((b) => { const q = b.queue[0]; const f = 1 - q.t / unitDef(c, q.kind).buildTime; return `<div class="r"><span>${nameOf(c, q.kind)}</span><span>${Math.max(0, q.t).toFixed(0)}s</span></div><div class="bar"><i style="width:${Math.max(0, f) * 100}%"></i></div><div class="qi">${b.queue.map((x, i) => `<span data-bid="${b.id}" data-i="${i}" title="Click to cancel (${i ? 'full' : 'half'} refund)">${ICONS[x.kind] ?? ''}</span>`).join('')}</div>`; }).join(''));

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
    this.wasPaused = cl.paused; cl.send({ c: 'pause', v: true }); c.mode = null; c.ghost = null; c.carpet = null;
    const fac = factionOf(c), t = `${Math.floor(cl.time / 60)}:${Math.floor(cl.time % 60).toString().padStart(2, '0')}`;
    el.innerHTML = `<div class="pmenu"><div class="ph"><span class="tag">${fac?.short ?? ''}</span><div><h2>Operations Paused</h2><small>${cl.mapName} · ${fac?.name ?? ''} · ${t}</small></div></div>
      <button class="cta" data-a="resume"><span>RESUME</span></button>
      <div class="opts"><div><label>Graphics</label><div id="mq"></div></div><div><label>Game speed</label><div id="ms"></div></div><div><label>Day / night</label><div id="md"></div></div><div><label>Sound</label><div id="mv"></div></div></div>
      <div class="keys"><div><kbd>LMB</kbd> select / box</div><div><kbd>RMB</kbd> move · attack · garrison</div><div><kbd>A</kbd> attack-move</div><div><kbd>S</kbd> stop</div><div><kbd>Q</kbd>/<kbd>E</kbd> rotate camera</div><div><kbd>Space</kbd> jump to HQ</div><div><kbd>1-4</kbd> <kbd>G</kbd> <kbd>J</kbd> <kbd>K</kbd> <kbd>O</kbd> train</div><div><kbd>5-0</kbd> <kbd>C</kbd> <kbd>M</kbd> <kbd>F</kbd> <kbd>L</kbd> construct</div><div><kbd>R</kbd> barrage · <kbd>T</kbd> carpet</div><div><kbd>Z</kbd>/<kbd>X</kbd> ping allies</div>${fac?.id === 'militia' ? '<div><kbd>N</kbd> tunnel</div><div><kbd>U</kbd> unload tunnels</div>' : ''}<div><kbd>RMB</kbd> on building: rally</div><div><kbd>Esc</kbd> menu</div></div>
      <button class="ghost danger" data-a="quit">ABANDON MISSION</button></div>`;
    const mq = el.querySelector('#mq')!, ms = el.querySelector('#ms')!;
    const dq = () => mq.replaceChildren(cselect((['low', 'medium', 'high', 'ultra'] as Quality[]).map((v) => ({ v, l: v[0].toUpperCase() + v.slice(1) })), c.stage.quality, (v) => { c.stage.setQuality(v as Quality); saveQuality(v as Quality); dq(); }));
    let sp = cl.speed; const ds = () => ms.replaceChildren(cselect(SPEEDS.map((v) => ({ v: String(v), l: `×${v}` })), String(sp), (v) => { sp = +v; cl.send({ c: 'speed', v: sp }); saveGameSettings({ speed: sp }); ds(); }));
    const md = el.querySelector('#md')!, dd = () => md.replaceChildren(cselect([['cycle', 'Day / night cycle'], ['day', 'Always day'], ['night', 'Always night']].map(([v, l]) => ({ v, l })), gameSettings().daynight, (v) => { c.setDayNight(v as DayMode); dd(); }));
    const mv = el.querySelector('#mv')!, dv = () => mv.replaceChildren(cselect([['0', 'Off'], ['0.35', 'Low'], ['0.7', 'Medium'], ['1', 'High']].map(([v, l]) => ({ v, l })), String(c.sfx.volume), (v) => { c.sfx.setVolume(+v); dv(); }));
    dq(); ds(); dd(); dv();
    el.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => (b.onclick = () => (b.dataset.a === 'quit' ? (b.classList.contains('arm') ? c.quit() : (b.classList.add('arm'), (b.textContent = 'CLICK AGAIN TO CONFIRM'))) : this.setMenu(false))));
    el.classList.add('on');
  }

  private endScreen(win: boolean) {
    const el = document.getElementById('screen')!, c = this.ctx, me = c.client.players[c.me];
    el.style.display = 'flex';
    el.innerHTML = `<div class="card end"><h1 style="color:${win ? '#6cf29a' : '#ff6b5a'}">${win ? 'VICTORY' : 'DEFEAT'}</h1><p>${Math.floor(c.client.time / 60)}m ${Math.floor(c.client.time % 60)}s</p>
      <div class="stats"><div><b>$${Math.round(me.spent)}</b><small>Spent</small></div><div><b>${me.kills}</b><small>Kills</small></div><div><b>${me.lost}</b><small>Losses</small></div></div>
      <button id="again" class="cta"><span>PLAY AGAIN</span></button><button id="watch" class="ghost">KEEP WATCHING</button></div>`;
    (el.querySelector('#again') as HTMLElement).onclick = () => location.reload();
    (el.querySelector('#watch') as HTMLElement).onclick = () => (el.style.display = 'none');
  }
}
