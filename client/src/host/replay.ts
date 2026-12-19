import type { World } from '../sim/world';
import { applyCmd, type SimCmd } from './commands';
import type { Cmd } from './protocol';
import { saveWorld, type SaveData } from './save';

// A replay is the match's starting point plus every sim command stamped with the tick it ran before.
// Saves are logged too: saving refreshes path fields on the live world, so playback must save at the same tick.
export type Entry = { t: number; c: SimCmd | { c: 'save' } };
export interface ReplayLog { v: 1; start: { init: Extract<Cmd, { c: 'init' }>; uid: number } | { save: SaveData }; cmds: Entry[] }

// ponytail: saveWorld drops fields it cannot refresh within its wall-clock budget, so a very slow save can still diverge
export function feed(w: World, cmds: Entry[], i: number) {
  while (i < cmds.length && cmds[i].t <= w.tickN) { const e = cmds[i++]; if (e.c.c === 'save') saveWorld(w); else applyCmd(w, e.c); }
  return i;
}
