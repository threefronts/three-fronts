import { DEFENSES, type BuildingType, type UnitKind } from '../sim/config';
import { classic, factionOf, paletteFor, type Ctx } from './ctx';

export const KEYS: Record<UnitKind, string> = { squad: '1', tank: '2', howitzer: '3', heli: '4', builder: 'b', truck: 'v', rpg: 'g', jeep: 'j', aa: 'k', sniper: 'o', titan: '⇧h', dragon: '⇧h', phantom: '⇧h', apc: '⇧j', medic: '⇧m', ironside: '⇧i', hunter: '⇧x', vbied: '⇧b', convoy: '', worker: 'b', chinook: '⇧c' };
export const BUILD_KEYS: Record<string, BuildingType> = { '5': 'barracks', '6': 'factory', '7': 'helipad', '8': 'supplycenter', '9': 'techlab', '0': 'turret', n: 'tunnel', c: 'radar', m: 'dropzone', y: 'market', f: 'flak', l: 'emplacement' };
export const KEYBINDS: [string, string, string?][] = [
  ['LMB', 'select · drag to box · double-click same type'], ['Shift+LMB', 'add / remove from selection'], ['RMB', 'move · attack · garrison · board · capture'], ['Shift+RMB', 'attack-move there'], ['RMB', 'rally point (building selected)'],
  ['A', 'attack-move'], ['S', 'stop'], ['D', 'deploy / pack up howitzers'], ['Ctrl+A · Shift+A', 'all units · combat army'], ['Tab', 'theater roster (hold)'], ['H / Space', 'jump to HQ'], ['I', 'next idle builder'],
  ['W A S D / Arrows', 'pan camera (Shift: fast)'], ['Wheel · MMB', 'zoom · drag to pan'], ['Q / E', 'rotate camera'],
  ['1-4 · G J K O · B V', 'train units'], ['Shift+H', 'train hero (HQ)'], ['5-0', 'construct base buildings'], ['C M F L Y', 'radar · drop · AA · artillery · market'], ['C · Y', 'uplink tower · recovery bay', 'aegis'], ['Y · N', 'commune farm · loudspeaker tower', 'dominion'], ['C', 'hidden cache', 'militia'], ['N · U', 'tunnel · unload tunnels', 'militia'], ['Shift+J · Shift+M', 'troop carrier (factory) · medic (barracks)'], ['U', 'evacuate garrison / carrier (moving carrier: on arrival)'],
  ['R · T · Shift+F', 'barrage · carpet bomb · faction power'], ['Shift+G', 'sandstorm', 'militia'], ['RMB wreck', 'builders recover it (USA) · infantry scavenge scrap (MEC)'], ['RMB rubble', 'builders raise a rubble fort', 'dominion'], ['Z / X', 'ping attack / defend'], ['Ctrl+1-9', 'set control group'], ['Alt+1-9', 'recall group (twice: center)'],
  ['Backspace', 'jump to latest alert'], ['.', 'next idle combat unit'], ['Ctrl+LMB', 'select every unit of that type'],
  ['P', 'pause'], ['F5 / F9', 'quicksave / quickload'], ['Esc', 'cancel · pause menu'], ['F2', 'debug panel'],
];
export const keysHtml = (fac?: string, tag = 'div') => KEYBINDS.filter(([, , f]) => !f || !fac || f === fac).map(([k, t]) => `<${tag}>${k.split(' ').map((x) => (x === '·' || x === '/' ? x : `<kbd>${x}</kbd>`)).join(' ')} ${t}</${tag}>`).join('');
const FACTION_BUILD_KEYS: Record<string, Record<string, BuildingType>> = { aegis: { c: 'uplink', y: 'recoverybay' }, dominion: { y: 'farm', n: 'speaker' }, militia: { c: 'cache' } };
export function buildFor(c: Ctx, key: string): BuildingType | null {
  const f = factionOf(c), t0 = (!classic(c) && FACTION_BUILD_KEYS[f?.id ?? '']?.[key]) || BUILD_KEYS[key]; if (!t0) return null;
  const t = DEFENSES.includes(t0) && f ? f.defense : t0;
  return paletteFor(c).includes(t) ? t : null;
}
export function keyFor(c: Ctx, t: BuildingType) {
  if (DEFENSES.includes(t)) return '0';
  const fk = classic(c) ? undefined : FACTION_BUILD_KEYS[factionOf(c)?.id ?? ''];
  return Object.keys(fk ?? {}).find((k) => fk![k] === t) ?? Object.keys(BUILD_KEYS).find((k) => BUILD_KEYS[k] === t && !fk?.[k]) ?? '';
}
