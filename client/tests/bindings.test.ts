import { beforeEach, describe, expect, it } from 'vitest';
import { FACTIONS } from '../src/sim/factions';
import { DEFAULT_BALANCE as CFG, UNIT_FACTION, type UnitKind } from '../src/sim/config';
import { ACTION_IDS, actionFor, bound, buildKey, comboOf, keyOf, rebind, resetKeys, trainKey } from '../src/ui/bindings';

beforeEach(() => resetKeys());
const press = (key: string, o = {}) => comboOf({ key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...o });

describe('key bindings', () => {
  it('defaults never collide within one menu', () => {
    const uniq = (ks: string[]) => expect(new Set(ks).size, ks.join(' ')).toBe(ks.length);
    uniq(ACTION_IDS.map(keyOf));
    for (const f of FACTIONS) {
      uniq(f.palette.map(buildKey));
      for (const b of ['barracks', 'factory', 'helipad', 'supplycenter'] as const) uniq((Object.keys(CFG.units) as UnitKind[]).filter((k) => trainKey(k) && CFG.units[k].producedBy.includes(b) && (UNIT_FACTION[k] ?? f.id) === f.id).map(trainKey));
    }
  });

  it('a taken key swaps within its context and leaves other contexts alone', () => {
    expect(rebind('do:retreat', 'g')).toEqual(['do:guard']);
    expect(actionFor('g')).toBe('retreat'); expect(keyOf('guard')).toBe('f'); expect(trainKey('heli')).toBe('g');
    expect(rebind('train:squad', 't')).toEqual(['train:rpg']); expect(trainKey('tank')).toBe('t');
  });

  it('pan keys may double as unit orders but not as other commands', () => {
    expect(rebind('do:retreat', 'w')).toEqual([]); expect(bound('pan:up')).toBe('w');
    expect(rebind('pan:up', 'i')).toEqual(['do:idle']);
  });

  it('reserved keys are refused', () => {
    for (const k of ['1', ' ', 'Tab', 'Escape', 'F5', 'ArrowUp', 'Shift']) expect(press(k)).toBeNull();
    expect(press('a', { ctrlKey: true })).toBeNull(); expect(press('ö')).toBe('ö'); expect(press('F', { shiftKey: true })).toBe('shift+f');
    expect(rebind('train:squad', 'shift+r')).toEqual([]); expect(trainKey('squad')).toBe('r');
  });
});
