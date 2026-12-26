import { BUILDABLE, NODES, TREE, type NodeId, type PowerKind, type UnitKind } from '../../sim/config';
import { costMult, factionOf, nameOf, unitDef, type Ctx } from '../ctx';
import { keyOf, spelled } from '../bindings';
import { BOLTS } from './rules';
import { isJavelin, mineOf } from '../input/rules';

export class Tooltip {
  constructor(private ctx: Ctx, private el: HTMLElement, private root: HTMLElement) {}

  hide() { this.el.style.display = 'none'; }

  show(id: string, b: HTMLElement) {
    const c = this.ctx, cfg = c.cfg, r = b.getBoundingClientRect(), t = this.el; let h = '';
    const u = cfg.units[id as UnitKind] && unitDef(c, id as UnitKind), bd = cfg.buildings[id as 'barracks'], em = costMult(c);
    const role: Record<string, string> = { squad: 'Anti-infantry · captures & garrisons', rpg: 'Anti-armor rockets · weak vs infantry · garrisons', tank: 'Front-line armor', howitzer: 'Long-range artillery · needs a spotter', heli: 'Fast air strike · ignores terrain', worker: 'Cheap laborer · builds (tunnels!) and hauls small supply loads · right-click a depot', chinook: `Unarmed transport · 8 infantry · lands to load (${spelled(keyOf('deploy'))}) · targetable as ground when landed`, builder: 'Constructs buildings', truck: 'Hauls money from depots', turret: 'Static cannon · anti-armor', bunker: 'Static MG nest · anti-infantry · garrisonable', rocketpit: 'Static rockets · anti-armor & anti-air', jeep: 'Fast scout · light MG · captures', aa: 'Mobile flak · anti-air only', sniper: 'Long-range marksman · anti-infantry', radar: 'Wide-area vision · spots enemies', dropzone: 'Armored logistics pad · +$6/s airdrop income & repairs nearby units', market: 'Trade income (+$4/s, upgradable to +$7/s) · fragile raid target', titan: 'Hero super-tank · repairs nearby vehicles', dragon: 'Hero siege tank · rapid fire, rallies nearby troops (+30% fire rate)', phantom: 'Hero commander · invisible while holding fire', apc: 'Fast troop carrier · 4 infantry · light MG · passengers fire from inside', ironside: 'Late heavy tank · breaches bases · slow', hunter: 'Long-range anti-armor missiles · fragile · weak vs infantry', vbied: 'Suicide vehicle · one-shot vs structures, garrisons and armor', medic: 'Unarmed · heals nearby infantry · walks to the wounded', flak: 'Anti-air battery · weak vs ground', emplacement: 'Long-range artillery · minimum range',
      uplink: 'Wide-area vision · painted targets stay visible through fog and stay painted twice as long', recoverybay: 'Repairs nearby units · strips enemy and lost wrecks in range for cash',
      farm: `Income grows +$1/s every minute it survives (up to +$${c.cfg.fx.farm.max}/s)`, speaker: 'Morale aura: heals nearby infantry and lifts Morale', cache: `Hidden from enemies until they come within ${c.cfg.fx.cache.radius}m · heals your units · springs a one-time ambush` };
    if (u) h = `<b>${nameOf(c, id)}</b> · $${Math.round(u.cost)}<br><span class="role">${role[id] ?? ''}</span><br>${Math.round(u.hp)} HP · range ${Math.round(u.range)} · ${Math.round(u.buildTime)}s<br><i>Built at ${u.producedBy.map((p) => nameOf(c, p)).join(' / ')}</i>`;
    else if (BUILDABLE.includes(id as 'barracks')) h = `<b>${nameOf(c, id)}</b> · $${Math.round(bd.cost * (em?.buildCost ?? 1))}${bd.income ? ` · +$${bd.income}/s` : ''}${role[id] ? `<br><span class="role">${role[id]}</span>` : ''}<br>${Math.round(bd.buildTime * (em?.buildTime ?? 1))}s with one builder · more builders = faster<br><i>Place anywhere · your builder drives over and builds it</i>`;
    else if (NODES[id as NodeId]) { const n = NODES[id as NodeId], P = cfg.powers[id as PowerKind], tier = TREE[factionOf(c)?.id ?? '']?.find(([k]) => k === id)?.[1]; h = `<b>${n.name}</b>${n.passive ? ' · passive' : ''}<br>${n.desc}<br><i>${tier ? `Tier ${tier} · needs General rank ${cfg.general.tiers[tier - 1]}` : 'Always available'}${P ? ` · ${P.cooldown}s cooldown` : ''}</i>`; }
    else if (id.startsWith('up:')) { const u = cfg.upgrades[id.slice(3)]; h = `<b>${u.name}</b> · $${u.cost} · ${u.time}s<br>${u.desc}<br><i>Researched at ${nameOf(c, u.building)} · right-click cancels</i>`; }
    else if (BOLTS.some((b) => b[0] === id)) { const X = cfg.fx.bolts; h = `<b>${BOLTS.find((b) => b[0] === id)![1]}</b> · ${X[id as 'armor']} scrap<br>${id === 'armor' ? `+${X.armorHp * 100}% HP` : id === 'rockets' ? `+${X.rocketsDmg * 100}% damage` : `+${X.turboSpeed * 100}% speed`} for one selected vehicle<br><i>Infantry scavenge scrap from wrecks and rubble</i>`; }
    else if (id === 'tandem') h = `<b>Tandem Warhead (${spelled(keyOf('deploy'))})</b> · ${cfg.fx.tandem.cost} scrap each<br>Loads a scrap-built warhead into each selected RPG Team. Its next rocket at a vehicle does ×${cfg.fx.tandem.dmg} damage<br><i>Spent when fired, hit or miss · infantry scavenge scrap from wrecks and rubble</i>`;
    else if (id === 'deploy' && mineOf(c).length && mineOf(c).every((u) => isJavelin(c, u))) { const L = cfg.abilities.lock; h = `<b>Lock On (${spelled(keyOf('deploy'))})</b><br>Brace for ${cfg.abilities.deploy.setup}s, then lock each target for ${L.time}s before firing<br>Locked missiles fly a top-attack arc over cover and always hit · +${Math.round((L.dmg - 1) * 100)}% damage · +${L.range * 100}% range · thermal sight ignores night<br><i>Cannot move while locked on · a move order stands down · smoke or losing sight breaks the lock</i>`; }
    else if (id === 'deploy') h = `<b>Deploy</b><br>${cfg.abilities.deploy.setup}s setup, then +${cfg.abilities.deploy.range * 100}% range<br><i>Cannot move while deployed · a move order packs up</i>`;
    else if (id === 'hold') h = `<b>Hold Position (${spelled(keyOf('hold'))})</b><br>Units stay put and engage enemies in range without chasing<br><i>Ideal for snipers and dug-in infantry</i>`;
    else if (id === 'guard') h = `<b>Guard (${spelled(keyOf('guard'))})</b><br>Patrol and defend a point or friendly unit/structure, returning after engaging nearby threats`;
    else if (id === 'scatter') h = `<b>Scatter (${spelled(keyOf('scatter'))})</b><br>Spread selected units radially outward to dodge incoming artillery and bombs`;
    else if (id === 'retreat') h = `<b>Retreat (${spelled(keyOf('retreat'))})</b><br>Selected units break off and fall back to the nearest HQ, helipad or repair bay to heal<br><i>They shoot at what they pass but do not stop</i>`;
    else h = id === 'markA' ?'<b>Attack Ping</b><br>Calls your allies to attack here' : '<b>Defend Ping</b><br>Calls your allies to defend here';
    if (b.dataset.lock) h += `<br><b style="color:#ff9a8a">🔒 ${b.dataset.lock}</b>`;
    const z = parseFloat(getComputedStyle(this.root).zoom) || 1;
    t.innerHTML = h; t.style.display = 'block'; t.style.bottom = (innerHeight - r.top + 8) / z + 'px';
    t.style.left = Math.max(t.offsetWidth / 2 + 6, Math.min(innerWidth / z - t.offsetWidth / 2 - 6, (r.left + r.width / 2) / z)) + 'px';
  }
}
