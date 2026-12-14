import { listed } from '../sim/config';
export type AllowKind = 'units' | 'buildings' | 'upgrades' | 'powers';
export interface Allow { units?: string[]; buildings?: string[]; upgrades?: string[]; powers?: string[] }
export const missionLock = (allow: Allow | undefined, k: AllowKind, id: string) => { const l = allow?.[k]; return l && !listed(l, id) ? 'Not available in this mission' : ''; };
