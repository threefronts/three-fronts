import type { Line } from './story/lines';
import { GAME_LINES } from './story/voice';
import { LINES, SIDE_LINES } from './story/lines';

export * from './story/ids';
export * from './story/speakers';
export * from './story/lines';
export * from './story/voice';
export * from './story/cutscenes';
export * from './story/arc';
export * from './story/difficulty';
export * from './story/specs';
export * from './story/sideMissions';

export const ALL_LINES: Line[] = [...LINES, ...SIDE_LINES, ...GAME_LINES];
