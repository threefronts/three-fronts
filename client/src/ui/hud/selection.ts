import { PACKABLE, sellValue, type BuildingType } from '../../sim/config';
import { classic, costMult, factionOf, nameOf, unitDef, type Ctx } from '../ctx';
import { ICONS } from '../icons';
import { setHtmlIfChanged } from './dom';
import { BOLTS, occupants } from './rules';
import { seats } from '../input/rules';

const groupsOf = (c: Ctx, sel: { id: number }[]) => [...c.groups].filter(([, ids]) => sel.some((u) => ids.includes(u.id))).map(([n]) => n).sort((a, b) => a - b).join(' · ');

export class SelectionPanel {
  private sellArm = -1;

  constructor(private ctx: Ctx, private el: HTMLElement) {
    el.addEventListener('click', (e) => {
      const ul = +((e.target as HTMLElement).dataset?.unload ?? -1); if (ul >= 0) { ctx.client.send({ c: 'unload', pid: ctx.me, bid: ul }); return; }
      const rp = +((e.target as HTMLElement).dataset?.repeat ?? -1); if (rp >= 0) { ctx.client.send({ c: 'repeat', pid: ctx.me, bid: rp, v: !ctx.client.bById.get(rp)?.repeat }); return; }
      const pk = +((e.target as HTMLElement).dataset?.pack ?? -1); if (pk >= 0) { ctx.client.send({ c: 'pack', pid: ctx.me, bid: pk }); ctx.selB = null; return; }
      const s1 = (e.target as HTMLElement).closest('[data-u1]') as HTMLElement | null;
      if (s1) { const hb = +s1.dataset.hb!, u = ctx.client.unitById.get(+s1.dataset.u1!); if (!u) return;
        for (const v of e.shiftKey ? occupants(ctx, hb).filter((x) => x.kind === u.kind) : [u]) ctx.client.send({ c: 'unloadOne', pid: ctx.me, bid: hb, uid: v.id }); return; }
      const id = +((e.target as HTMLElement).dataset?.sell ?? -1); if (id < 0) return;
      const b = ctx.client.bById.get(id); if (!b) return;
      if (b.type === 'hq' && this.sellArm !== id) { this.sellArm = id; setTimeout(() => (this.sellArm = -1), 3000); return; }
      this.sellArm = -1; ctx.client.send({ c: 'sell', pid: ctx.me, bid: id }); ctx.selB = null;
    });
  }

  private slotRow(id: number) {
    const c = this.ctx, cl = c.client, b = cl.bById.get(id), v = b ? null : cl.unitById.get(id), team = cl.players[c.me]?.team;
    if (b ? b.owner !== c.me && (b.owner >= 0 || b.gTeam >= 0 && b.gTeam !== team) || (b.type === 'tunnel' && b.owner !== c.me) : v?.owner !== c.me) return '';
    const occ = occupants(c, id), by = new Map<string, typeof occ>();
    for (const u of occ) { const l = by.get(u.kind); if (l) l.push(u); else by.set(u.kind, [u]); }
    return '<div class="slots">' + [...by].map(([k, l]) => {
      const first = l.reduce((a, x) => (x.hp / x.maxHp < a.hp / a.maxHp ? x : a)), hp = l.reduce((a, x) => a + x.hp, 0), mx = l.reduce((a, x) => a + x.maxHp, 0);
      return `<i data-u1="${first.id}" data-hb="${id}" title="${nameOf(c, k)} ×${l.length} · ${Math.round(hp / mx * 100)}% HP\nClick: evacuate one · Shift: all ${l.length}">${ICONS[k] ?? ''}<b style="width:${Math.round(hp / mx * 100)}%"></b><em>${l.length}</em></i>`;
    }).join('') + '</div>' + (occ.length ? `<button class="sell unload" data-unload="${id}">Evacuate all (U)</button>` : '');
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

  update() {
    const c = this.ctx, cl = c.client, sel = cl.units.filter((u) => c.sel.has(u.id)), apcs = sel.filter((u) => u.owner === c.me && seats(c, u) > 0), fac = factionOf(c), skirm = !classic(c);
    if (sel.length) {
      const by: Record<string, { n: number; hp: number; mx: number }> = {};
      for (const u of sel) { const e = (by[u.kind] ??= { n: 0, hp: 0, mx: 0 }); e.n++; e.hp += u.hp; e.mx += u.maxHp; }
      const grp = groupsOf(c, sel);
      setHtmlIfChanged(this.el, `<h4>Selected · ${sel.length}</h4>` + Object.entries(by).map(([k, e]) => `<div class="su">${ICONS[k] ?? ''}<span>${e.n}× ${nameOf(c, k)}</span><em class="hp"><i style="width:${Math.round(e.hp / e.mx * 100)}%"></i></em></div>`).join('') +
        (grp ? `<div class="mute">Control group ${grp}</div>` : '') +
        (sel.some((u) => u.garrison) ? '<div style="color:#7ec8ff">▣ Garrisoned — protected, +35% range</div>' : '') +
        this.statusLines(sel) +
        (sel.length === 1 && sel[0].rank ? `<div style="color:#ffd34d">${'★'.repeat(sel[0].rank)} ${['', 'Veteran', 'Elite', 'Heroic'][sel[0].rank]} · +${sel[0].rank * 12}% dmg</div>` : '') +
        (sel.length === 1 ? `<div style="opacity:.6;margin-top:3px">Altitude ${Math.round(sel[0].y)}m · range ${Math.round(unitDef(c, sel[0].kind, sel[0].owner).range)}</div>` : '') +
        (c.selB !== null && cl.bById.get(c.selB)?.capacity ? this.slotRow(c.selB) : apcs.slice(0, 2).map((v) => (apcs.length > 1 ? `<div class="mute">${nameOf(c, v.kind)} #${apcs.indexOf(v) + 1}</div>` : '') + this.slotRow(v.id)).join('')));
    } else if (c.selB !== null && cl.bById.get(c.selB)) {
      const b = cl.bById.get(c.selB)!;
      const be = b.owner >= 0 ? costMult(c, b.owner) : undefined, inc = (b.construct >= 1 ? b.income : (c.cfg.buildings[b.type as 'hq']?.income ?? (b.type === 'farm' ? c.cfg.fx.farm.base : 0))) * (be?.income ?? 1);
      const gun = c.cfg.buildings[b.type as 'hq']?.gun, prodB = b.owner === c.me && b.construct >= 1 && (b.type === 'tunnel' || Object.values(c.cfg.units).some((u) => u.producedBy.includes(b.type as 'hq')));
      setHtmlIfChanged(this.el, `<h4>${nameOf(c, b.type, b.owner)}</h4><div class="su">${ICONS[b.type] ?? ''}<span>Integrity ${((b.hp ?? b.frac) * 100) | 0}%</span><em class="hp"><i style="width:${((b.hp ?? b.frac) * 100) | 0}%"></i></em></div>${b.construct < 1 ? `<div class="mute">Under construction ${(b.construct * 100) | 0}%</div>` : ''}${b.capacity ? `<div>${b.type === 'tunnel' ? 'In tunnels' : 'Garrison'} ${b.garrison}/${b.capacity}</div>${this.slotRow(b.id)}` : ''}${inc && b.owner >= 0 ? `<div class="inc">${b.construct >= 1 ? `+$${+inc.toFixed(1)}/s income` : `+$${+inc.toFixed(1)}/s when built`}</div>` : ''}${gun ? `<div class="mute">${gun.weapon} · dmg ${gun.dmg} · range ${gun.range}</div>` : ''}${prodB ? `<div class="mute">${b.rally ? `⚑ ${b.type === 'tunnel' ? 'Exit waypoint' : 'Rally point'} set` : `Right-click map to set ${b.type === 'tunnel' ? 'an exit waypoint' : 'a rally point'}`}</div>` : ''}${b.type === 'cache' && b.owner === c.me ? `<div class="mute">${b.charged ? '⚑ Ambush ready' : 'Ambush spent'} · hidden from enemies</div>` : ''}${b.type === 'farm' && b.owner === c.me && b.construct >= 1 ? `<div class="mute">Grows +$1/s per minute · max +$${c.cfg.fx.farm.max}/s</div>` : ''}<div class="mute">${b.owner >= 0 ? cl.players[b.owner].name : 'Neutral'}</div>${prodB && b.type !== 'tunnel' ? `<button class="sell" data-repeat="${b.id}">${b.repeat ? '⟳ Repeat production: ON' : '⟳ Repeat production: OFF'}</button>` : ''}${b.owner === c.me && skirm && fac?.id === 'militia' && b.construct >= 1 && PACKABLE.includes(b.type as BuildingType) ? `<button class="sell" data-pack="${b.id}">Pack up &amp; move</button>` : ''}${b.owner === c.me && b.state === 0 ? `<button class="sell" data-sell="${b.id}">${this.sellArm === b.id ? 'Click again to confirm' : `Sell +$${Math.round(sellValue(c.cfg, b.type as 'hq') * (b.construct >= 1 ? 1 : b.construct))}`}</button>` : ''}`);
    } else setHtmlIfChanged(this.el, `<h4>No selection</h4><div style="opacity:.6">Drag to box-select · Ctrl+A all units</div>`);
  }
}
