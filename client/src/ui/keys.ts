import { DEFAULT_BALANCE as CFG, DEFENSES, type BuildingType, type UnitKind } from '../sim/config';
import { classic, factionOf, paletteFor, type Ctx } from './ctx';

export const KEYS: Record<UnitKind, string> = { squad: 'r', rpg: 't', sniper: 'n', medic: 'm', tank: 't', howitzer: 'y', jeep: 'j', aa: 'k', apc: 'c', ironside: 'v', hunter: 'n', vbied: 'b', heli: 'g', chinook: 'c', bomber: '', builder: 'b', worker: 'b', truck: 'v', titan: '⇧h', dragon: '⇧h', phantom: '⇧h', convoy: '' };
export const BUILD_KEYS: Record<string, BuildingType> = { b: 'barracks', f: 'factory', l: 'helipad', u: 'supplycenter', t: 'techlab', c: 'turret', n: 'tunnel', r: 'radar', o: 'dropzone', m: 'market', k: 'flak', y: 'emplacement' };
export const KEYBINDS: [string, string, string?][] = [
  ['LMB', 'select · drag to box · double-click same type'], ['Shift+LMB', 'add / remove from selection'], ['RMB', 'move · attack · garrison · board · capture'], ['Shift+RMB', 'attack-move there'], ['RMB', 'rally point (building selected)'],
  ['A', 'attack-move'], ['S', 'stop'], ['D', 'deploy / pack up howitzers · Javelin lock-on · RPG tandem warhead'], ['Ctrl+A · Shift+A', 'all units · combat army'], ['Tab', 'theater roster (hold)'], ['H / Space', 'jump to HQ'], ['I', 'next idle builder'],
  ['W A S D / Arrows', 'pan camera (Shift: fast)'], ['Wheel · MMB', 'zoom · drag to pan'], ['Q / E', 'rotate camera'],
  ['Letters', 'train units (building selected) · construct (builder selected) · see buttons'], ['Shift+H', 'train hero (HQ)'], ['R · M', 'uplink tower · recovery bay (builder)', 'aegis'], ['M · N', 'commune farm · loudspeaker tower (builder)', 'dominion'], ['R', 'hidden cache (builder)', 'militia'], ['N · U', 'tunnel · unload tunnels', 'militia'], ['U', 'evacuate garrison / carrier (moving carrier: on arrival)'],
  ['R · T · Shift+F', 'barrage · carpet bomb · faction power (once picked)'], ['Shift+P', "General's Promotion"], ['Shift+G', 'sandstorm', 'militia'], ['RMB wreck', 'builders recover it (USA) · infantry scavenge scrap (MEC)'], ['RMB rubble', 'builders raise a rubble fort', 'dominion'], ['Z / X', 'ping attack / defend'], ['Ctrl+1-9', 'set control group'], ['1-9', 'recall group (twice: center)'],
  ['Backspace', 'jump to latest alert'], ['.', 'next idle combat unit'], ['Ctrl+LMB', 'select every unit of that type'],
  ['P', 'pause'], ['F5 / F9', 'quicksave / quickload'], ['Esc', 'cancel · pause menu'], ['F2', 'debug panel'],
];
export const keysHtml = (fac?: string, tag = 'div') => KEYBINDS.filter(([, , f]) => !f || !fac || f === fac).map(([k, t]) => `<${tag}>${k.split(' ').map((x) => (x === '·' || x === '/' ? x : `<kbd>${x}</kbd>`)).join(' ')} ${t}</${tag}>`).join('');
const pct = (x: number) => `${Math.round(x * 100)}%`, M = CFG.fx.morale, L = CFG.abilities.lock;
export const CONCEPTS: [string, string, string?][] = [
  ['Firing on the move', `Infantry hit ${pct(1 - CFG.combat.moveAccuracy)} less often while moving. Tank cannons scatter widely on the move, so stop to shoot at long range`],
  ['High ground', `Firing downhill adds up to ${pct(CFG.terrain.heightRangeBonus)} range; firing uphill costs range`],
  ['Running over', 'Moving vehicles crush enemy infantry under their tracks and wheels. Your own and allied infantry step aside'],
  ['Garrisons', `Infantry in buildings get ${pct(CFG.garrison.rangeBonus - 1)} more range. Wrecked buildings collapse and hurt everyone inside`],
  ['Veterancy', `Kills earn ranks: each rank adds ${pct(CFG.vet.dmg)} damage, ${pct(CFG.vet.hp)} HP and ${pct(CFG.vet.rof)} fire rate`],
  ['Night', `Vision drops to ${pct(CFG.cycle.nightVision)} at night. Flares bring back daylight vision`],
  ['Deploy', `Howitzers set up in ${CFG.abilities.deploy.setup}s for ${pct(CFG.abilities.deploy.range)} more range and cannot move until packed up`],
  ['Stabilized cannons', 'USA tank cannons keep their accuracy on the move', 'aegis'],
  ['Javelin lock-on', `Javelin Teams brace, then lock a target for ${L.time}s. The missile arcs over cover and always hits: +${pct(L.dmg - 1)} damage, +${pct(L.range)} range, thermal sight at night. Moving, smoke or losing sight breaks the lock`, 'aegis'],
  ['Requisition', 'A payout every minute that shrinks with your losses', 'aegis'],
  ['Recovery', 'Builders tow wrecked vehicles back into service for a fraction of their cost', 'aegis'],
  ['Painting', `Infantry and Humvees mark what they shoot: +${pct(CFG.fx.paint.dmg)} damage from all your units`, 'aegis'],
  ['Morale', `Rises with kills and crowds. At ${M.cheap}: infantry ${pct(1 - M.cheapCost)} cheaper. At ${M.fervor}: +${pct(M.rof)} fire rate. At 100: a ${M.surge}s production surge`, 'dominion'],
  ['Horde', `Infantry near ${CFG.abilities.horde.min}+ others fire ${pct(CFG.abilities.horde.rof)} faster`, 'dominion'],
  ['Digging in', `Infantry that stay still for ${CFG.fx.dig.time}s take ${pct(1 - CFG.fx.dig.dmg)} less damage`, 'dominion'],
  ['Rubble forts', 'Builders raise forts on the rubble of destroyed buildings', 'dominion'],
  ['Scrap', 'Infantry scavenge Scrap from wrecks and rubble. Spend it on vehicle bolt-ons: armor, rockets, turbo', 'militia'],
  ['Tandem warhead', `RPG Teams spend ${CFG.fx.tandem.cost} Scrap to load one warhead: the next rocket at a vehicle does ×${CFG.fx.tandem.dmg} damage. It is spent when fired, so wait for a sure shot`, 'militia'],
  ['Pack up', 'Production buildings pack into a convoy and unpack anywhere', 'militia'],
  ['Hidden caches', `Invisible until enemies come within ${CFG.fx.cache.radius}m. They heal your units and spring one ambush`, 'militia'],
];
export const manualHtml = (fac?: string) => `${keysHtml(fac)}<h4>Concepts</h4>${CONCEPTS.filter(([, , f]) => !f || !fac || f === fac).map(([k, t]) => `<div><b>${k}</b> ${t}</div>`).join('')}`;
const FACTION_BUILD_KEYS: Record<string, Record<string, BuildingType>> = { aegis: { r: 'uplink', m: 'recoverybay' }, dominion: { m: 'farm', n: 'speaker' }, militia: { r: 'cache' } };
export function buildFor(c: Ctx, key: string): BuildingType | null {
  const f = factionOf(c), t0 = (!classic(c) && FACTION_BUILD_KEYS[f?.id ?? '']?.[key]) || BUILD_KEYS[key]; if (!t0) return null;
  const t = DEFENSES.includes(t0) && f ? f.defense : t0;
  return paletteFor(c).includes(t) ? t : null;
}
export function keyFor(c: Ctx, t: BuildingType) {
  if (DEFENSES.includes(t)) return 'c';
  const fk = classic(c) ? undefined : FACTION_BUILD_KEYS[factionOf(c)?.id ?? ''];
  return Object.keys(fk ?? {}).find((k) => fk![k] === t) ?? Object.keys(BUILD_KEYS).find((k) => BUILD_KEYS[k] === t && !fk?.[k]) ?? '';
}
