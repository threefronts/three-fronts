import { DEFENSES, type BuildingType, type UnitKind } from '../sim/config';
import { classic, factionOf, paletteFor, type Ctx } from './ctx';

export const KEYS: Record<UnitKind, string> = { squad: 'r', rpg: 't', sniper: 'n', medic: 'm', tank: 't', howitzer: 'y', jeep: 'j', aa: 'k', apc: 'c', ironside: 'v', hunter: 'n', vbied: 'b', heli: 'g', chinook: 'c', bomber: '', builder: 'b', worker: 'b', truck: 'v', titan: '⇧h', dragon: '⇧h', phantom: '⇧h', convoy: '' };
export const BUILD_KEYS: Record<string, BuildingType> = { b: 'barracks', f: 'factory', l: 'helipad', u: 'supplycenter', t: 'techlab', c: 'turret', n: 'tunnel', r: 'radar', o: 'dropzone', m: 'market', k: 'flak', y: 'emplacement' };
export const KEYBINDS: [string, string, string?][] = [
  ['LMB', 'select · drag to box · double-click same type'], ['Shift+LMB', 'add / remove from selection'], ['RMB', 'move · attack · garrison · board · capture'], ['Shift+RMB', 'attack-move there'], ['RMB', 'rally point (building selected)'],
  ['A', 'attack-move'], ['S', 'stop'], ['D', 'deploy / pack up howitzers'], ['Ctrl+A · Shift+A', 'all units · combat army'], ['Tab', 'theater roster (hold)'], ['H / Space', 'jump to HQ'], ['I', 'next idle builder'],
  ['W A S D / Arrows', 'pan camera (Shift: fast)'], ['Wheel · MMB', 'zoom · drag to pan'], ['Q / E', 'rotate camera'],
  ['Letters', 'train units (building selected) · construct (builder selected) · see buttons'], ['Shift+H', 'train hero (HQ)'], ['R · M', 'uplink tower · recovery bay (builder)', 'aegis'], ['M · N', 'commune farm · loudspeaker tower (builder)', 'dominion'], ['R', 'hidden cache (builder)', 'militia'], ['N · U', 'tunnel · unload tunnels', 'militia'], ['U', 'evacuate garrison / carrier (moving carrier: on arrival)'],
  ['R · T · Shift+F', 'barrage · carpet bomb · faction power (once picked)'], ['Shift+P', "General's Promotion"], ['Shift+G', 'sandstorm', 'militia'], ['RMB wreck', 'builders recover it (USA) · infantry scavenge scrap (MEC)'], ['RMB rubble', 'builders raise a rubble fort', 'dominion'], ['Z / X', 'ping attack / defend'], ['Ctrl+1-9', 'set control group'], ['1-9', 'recall group (twice: center)'],
  ['Backspace', 'jump to latest alert'], ['.', 'next idle combat unit'], ['Ctrl+LMB', 'select every unit of that type'],
  ['P', 'pause'], ['F5 / F9', 'quicksave / quickload'], ['Esc', 'cancel · pause menu'], ['F2', 'debug panel'],
];
export const keysHtml = (fac?: string, tag = 'div') => KEYBINDS.filter(([, , f]) => !f || !fac || f === fac).map(([k, t]) => `<${tag}>${k.split(' ').map((x) => (x === '·' || x === '/' ? x : `<kbd>${x}</kbd>`)).join(' ')} ${t}</${tag}>`).join('');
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
