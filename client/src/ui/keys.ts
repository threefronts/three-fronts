import { DEFAULT_BALANCE as CFG, type BuildingType } from '../sim/config';
import { buildKey, keyOf, panKey, spelled, type Action } from './bindings';
import { paletteFor, type Ctx } from './ctx';
import { FACTIONS } from '../sim/factions';
import { ICONS } from './icons';

type Bind = [string, string, string?];
const B = (t: BuildingType) => spelled(buildKey(t));
const keyGroups = (): [string, Bind[]][] => {
  const K = (a: Action) => spelled(keyOf(a)), pan = (['up', 'left', 'down', 'right'] as const).map((d) => spelled(panKey(d))).join(' ');
  return [
    ['Select', [['LMB', 'select · drag to box · double-click same type'], ['Shift+LMB', 'add / remove from selection'], ['Ctrl+LMB', 'select every unit of that type'], [`Ctrl+A · ${K('army')}`, 'all units · combat army'], ['Ctrl+1-9', 'set control group'], ['1-9', 'recall group (twice: center)'], [K('idle'), 'next idle builder'], [K('idleArmy'), 'next idle combat unit']]],
    ['Orders', [['RMB', 'move · attack · garrison · board · capture'], ['Shift+RMB', 'do it after the current orders'], [K('attackMove'), 'attack-move (Shift: queue it)'], [K('stop'), 'stop'], [K('retreat'), 'retreat to the nearest HQ, helipad or repair bay'], [K('deploy'), 'deploy / pack up howitzers · Javelin Lock On · RPG tandem warhead (Shift: deploy after the current orders)'], [K('unload'), 'evacuate garrison / carrier (moving carrier: on arrival)'], ['RMB wreck', 'builders recover it (USA) · infantry scavenge scrap (MEC)'], ['RMB rubble', 'builders raise a rubble fort', 'dominion'], [`${K('markA')} / ${K('markD')}`, 'ping attack / defend']]],
    ['Camera', [[`${pan} / Arrows`, 'pan (Shift: fast)'], ['Wheel · MMB', 'zoom · drag to pan'], [`${K('rotL')} / ${K('rotR')}`, 'rotate'], [`${K('hq')} / Space`, 'jump to HQ'], ['Backspace', 'jump to latest alert'], ['Tab', 'theater roster (hold)']]],
    ['Build & train', [['Letters', 'train units (building selected) · construct (builder selected) · see buttons'], ['RMB', 'rally point (building selected)'], [K('hero'), 'train hero (HQ)'], [`${B('uplink')} · ${B('recoverybay')}`, 'uplink tower · recovery bay (builder)', 'aegis'], [`${B('farm')} · ${B('speaker')}`, 'commune farm · loudspeaker tower (builder)', 'dominion'], [B('cache'), 'hidden cache (builder)', 'militia'], [`${B('tunnel')} · ${K('unload')}`, 'tunnel · unload tunnels', 'militia']]],
    ['Powers', [[`${K('barrage')} · ${K('carpet')} · ${K('power')}`, 'barrage · carpet bomb · faction power (once picked)'], [K('promote'), "General's Promotion"], [K('storm'), 'sandstorm', 'militia']]],
    ['System', [[K('pause'), 'pause'], ['Esc', 'cancel · pause menu'], ['F5 / F9', 'quicksave / quickload'], ['F2', 'debug panel']]],
  ];
};
const MOUSE: Record<string, string> = { LMB: 'l', RMB: 'r', MMB: 'm', Wheel: 'w' }, CAPS: Record<string, string> = { Letters: 'A–Z', Arrows: '↑ ↓ ← →' };
// a drawn mouse with the used button (or the wheel) filled in
const mouse = (b: string) => `<svg class="mouse" viewBox="0 0 16 22" width="15" height="21"><rect class="mb" x="1" y="1" width="14" height="20" rx="7"/><path class="ml" d="M8 1v8M1.3 9h13.4"/>${
  b === 'l' ? '<path class="mf" d="M7.4 1.6A6.4 6.4 0 0 0 1.6 8v.4h5.8z"/>' : b === 'r' ? '<path class="mf" d="M8.6 1.6A6.4 6.4 0 0 1 14.4 8v.4H8.6z"/>' : '<rect class="mf" x="6.5" y="3" width="3" height="5" rx="1.5"/>'}${b === 'w' ? '<path class="mf" d="M8 11.5l2 2.2H6zM8 18.5l2-2.2H6z"/>' : ''}</svg>`;
const part = (x: string) => (MOUSE[x] ? mouse(MOUSE[x]) : `<kbd>${CAPS[x] ?? x}</kbd>`);
// each key or combo (with its "on wreck" target) stays on one line; rows wrap only between alternatives
const keyHtml = (k: string) => k.split(' ').reduce<string[]>((out, x) => {
  if (x === '·' || x === '/') out.push(`<i>${x}</i>`);
  else if (/^[a-z]+$/.test(x)) out[out.length - 1] = out[out.length - 1].replace(/<\/span>$/, `<span class="on">on ${x}</span></span>`);
  else out.push(`<span class="kg">${x.split('+').map(part).join('<i>+</i>')}</span>`);
  return out;
}, []).join('');
const forFac = (fac?: string) => ([, , f]: Bind | [string, string, string?]) => !f || !fac || f === fac;
const keysHtml = (fac?: string) => keyGroups().map(([g, rows]) => `<div><h5>${g}</h5>${rows.filter(forFac(fac)).map(([k, t]) => `<div class="kr"><span class="k">${keyHtml(k)}</span><span>${t}</span></div>`).join('')}</div>`).join('');
const n = (x: number | string) => `<em>${x}</em>`, pct = (x: number) => n(`${Math.round(x * 100)}%`), M = CFG.fx.morale, L = CFG.abilities.lock;
export const CONCEPTS: [string, string, string?][] = [
  ['Firing on the move', `Infantry hit ${pct(1 - CFG.combat.moveAccuracy)} less often while moving. Tank cannons scatter widely on the move, so stop to shoot at long range`],
  ['High ground', `Firing downhill adds up to ${pct(CFG.terrain.heightRangeBonus)} range; firing uphill costs range`],
  ['Running over', 'Moving vehicles crush enemy infantry under their tracks and wheels. Your own and allied infantry step aside'],
  ['Garrisons', `Infantry in buildings get ${pct(CFG.garrison.rangeBonus - 1)} more range. Wrecked buildings collapse and hurt everyone inside`],
  ['Veterancy', `Kills earn ranks: each rank adds ${pct(CFG.vet.dmg)} damage, ${pct(CFG.vet.hp)} HP and ${pct(CFG.vet.rof)} fire rate`],
  ['Night', `Vision drops to ${pct(CFG.cycle.nightVision)} at night. Flares bring back daylight vision`],
  ['Deploy', `Howitzers set up in ${n(`${CFG.abilities.deploy.setup}s`)} for ${pct(CFG.abilities.deploy.range)} more range and cannot move until packed up`],
  ['Stabilized cannons', 'USA tank cannons keep their accuracy on the move', 'aegis'],
  ['Javelin lock-on', `Order Javelin Teams to lock an enemy vehicle: they close to rocket range and lock for ${n(`${L.time}s`)}. The missile arcs over cover and always hits: +${pct(L.dmg - 1)} damage, thermal sight at night. Any other order stands them down`, 'aegis'],
  ['Requisition', 'A payout every minute that shrinks with your losses', 'aegis'],
  ['Recovery', 'Builders tow wrecked vehicles back into service for a fraction of their cost', 'aegis'],
  ['Painting', `Infantry and Humvees mark what they shoot: +${pct(CFG.fx.paint.dmg)} damage from all your units`, 'aegis'],
  ['Morale', `Rises with kills and crowds. At ${n(M.cheap)}: infantry ${pct(1 - M.cheapCost)} cheaper. At ${n(M.fervor)}: +${pct(M.rof)} fire rate. At ${n(100)}: a ${n(`${M.surge}s`)} production surge`, 'dominion'],
  ['Horde', `Infantry near ${n(`${CFG.abilities.horde.min}+`)} others fire ${pct(CFG.abilities.horde.rof)} faster`, 'dominion'],
  ['Digging in', `Infantry that stay still for ${n(`${CFG.fx.dig.time}s`)} take ${pct(1 - CFG.fx.dig.dmg)} less damage`, 'dominion'],
  ['Rubble forts', 'Builders raise forts on the rubble of destroyed buildings', 'dominion'],
  ['Scrap', 'Infantry scavenge Scrap from wrecks and rubble. Spend it on vehicle bolt-ons: armor, rockets, turbo', 'militia'],
  ['Tandem warhead', `RPG Teams spend ${n(CFG.fx.tandem.cost)} Scrap to load one warhead: the next rocket at a vehicle does ${n(`×${CFG.fx.tandem.dmg}`)} damage. It is spent when fired, so wait for a sure shot`, 'militia'],
  ['Hidden caches', `Invisible until enemies come within ${n(`${CFG.fx.cache.radius}m`)}. They heal your units and spring one ambush`, 'militia'],
];
const CONCEPT_ICON: Record<string, string> = {
  'Firing on the move': 'tank', 'High ground': 'highground', 'Running over': 'tread', Garrisons: 'bunker', Veterancy: 'rank', Night: 'night', Deploy: 'howitzer',
  'Stabilized cannons': 'tank', 'Javelin lock-on': 'lock', Requisition: 'supplycenter', Recovery: 'recoverybay', Painting: 'reveal',
  Morale: 'frenzy', Horde: 'squad', 'Digging in': 'emplacement', 'Rubble forts': 'builder',
  Scrap: 'armor', 'Tandem warhead': 'rpg', 'Hidden caches': 'cache',
};
const card = ([k, t, f]: [string, string, string?]) => `<div class="fc${f ? ` f-${f}` : ''}">${ICONS[CONCEPT_ICON[k]] ?? ''}<div><b>${k}</b><p>${t}</p></div></div>`;
// Controls · Concepts · faction tabs without script: radio inputs ahead of the sections they show. In a match (fac set) it opens on that faction.
export const manualHtml = (fac?: string) => {
  const own = fac ? FACTIONS.find((f) => f.id === fac) : undefined, open = own ? 'f' : 'k';
  const tab = (id: string, label: string) => `<label for="fm-${id}">${label}</label>`;
  const factions = (own ? [own] : FACTIONS).map((f) => `<div class="fh f-${f.id}">${f.name}</div>${CONCEPTS.filter(([, , x]) => x === f.id).map(card).join('')}`).join('');
  return `<div class="fm">${['k', 'c', 'f'].map((id) => `<input type="radio" name="fm" id="fm-${id}" hidden${id === open ? ' checked' : ''}>`).join('')}
    <nav>${tab('k', 'Controls')}${tab('c', 'Concepts')}${tab('f', own ? own.name : 'Factions')}</nav>
    <section class="fm-k">${keysHtml(fac)}</section><section class="fm-c">${CONCEPTS.filter(([, , f]) => !f).map(card).join('')}</section><section class="fm-f">${factions}</section></div>`;
};
export const buildFor = (c: Ctx, key: string): BuildingType | null => paletteFor(c).find((t) => buildKey(t) === key) ?? null;
