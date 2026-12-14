import { BUILDABLE, type UnitKind } from '../../sim/config';
import { costMult, nameOf, unitDef, type Ctx } from '../ctx';
import { BOLTS } from './rules';

const POWER_TIP: Record<string, (p: Record<string, number>) => string> = {
  repair: (p) => `<b>Emergency Repair</b> · $${p.cost}<br>Restores ${p.heal * 100}% HP to your units and structures in the area<br><i>${p.cooldown}s cooldown</i>`,
  frenzy: (p) => `<b>Battle Cry</b> · $${p.cost}<br>Your units in the area fire ${p.rof * 100}% faster for ${p.duration}s<br><i>${p.cooldown}s cooldown</i>`,
  reveal: (p) => `<b>Informants</b> · $${p.cost}<br>Reveals any area for ${p.duration}s<br><i>${p.cooldown}s cooldown</i>`,
  storm: (p) => `<b>Sandstorm</b> · $${p.cost}<br>Dust for ${p.duration}s: enemies inside see ${Math.round((1 - p.vision) * 100)}% less and shoot ${Math.round((1 - p.range) * 100)}% shorter<br><i>${p.cooldown}s cooldown</i>`,
  flare: (p) => `<b>Illumination Flare</b> · $${p.cost}<br>Lights up a ${p.radius}m zone for ${p.duration}s, revealing fog and restoring full daylight vision at night<br><i>${p.cooldown}s cooldown</i>`,
};

export class Tooltip {
  constructor(private ctx: Ctx, private el: HTMLElement, private root: HTMLElement) {}

  hide() { this.el.style.display = 'none'; }

  show(id: string, b: HTMLElement) {
    const c = this.ctx, cfg = c.cfg, r = b.getBoundingClientRect(), t = this.el; let h = '';
    const u = cfg.units[id as UnitKind] && unitDef(c, id as UnitKind), bd = cfg.buildings[id as 'barracks'], em = costMult(c);
    const role: Record<string, string> = { squad: 'Anti-infantry · captures & garrisons', rpg: 'Anti-armor rockets · weak vs infantry · garrisons', tank: 'Front-line armor', howitzer: 'Long-range artillery · needs a spotter', heli: 'Fast air strike · ignores terrain', worker: 'Cheap laborer · builds (tunnels!) and hauls small supply loads · right-click a depot', chinook: 'Unarmed transport · 8 infantry · lands to load (D) · targetable as ground when landed', builder: 'Constructs buildings', truck: 'Hauls money from depots', turret: 'Static cannon · anti-armor', bunker: 'Static MG nest · anti-infantry · garrisonable', rocketpit: 'Static rockets · anti-armor & anti-air', jeep: 'Fast scout · light MG · captures', aa: 'Mobile flak · anti-air only', sniper: 'Long-range marksman · anti-infantry', radar: 'Wide-area vision · spots enemies', dropzone: 'Armored logistics pad · +$6/s airdrop income & repairs nearby units', market: 'Trade income (+$4/s, upgradable to +$7/s) · fragile raid target', titan: 'Hero super-tank · repairs nearby vehicles', dragon: 'Hero siege tank · rapid fire, rallies nearby troops (+30% fire rate)', phantom: 'Hero commander · invisible while holding fire', apc: 'Fast troop carrier · 5 infantry · light MG, squads inside add firepower', ironside: 'Late heavy tank · breaches bases · slow', hunter: 'Long-range anti-armor missiles · fragile · weak vs infantry', vbied: 'Suicide vehicle · one-shot vs structures, garrisons and armor', medic: 'Unarmed · heals nearby infantry · walks to the wounded', flak: 'Anti-air battery · weak vs ground', emplacement: 'Long-range artillery · minimum range',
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
    if (b.dataset.lock) h += `<br><b style="color:#ff9a8a">🔒 ${b.dataset.lock}</b>`;
    const z = parseFloat(getComputedStyle(this.root).zoom) || 1;
    t.innerHTML = h; t.style.display = 'block'; t.style.bottom = (innerHeight - r.top + 8) / z + 'px';
    t.style.left = Math.max(t.offsetWidth / 2 + 6, Math.min(innerWidth / z - t.offsetWidth / 2 - 6, (r.left + r.width / 2) / z)) + 'px';
  }
}
