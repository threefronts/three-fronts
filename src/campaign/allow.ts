import type { Ctx } from '../ui/ctx';

export type AllowKind = 'units' | 'buildings' | 'upgrades' | 'powers';
export interface Allow { units?: string[]; buildings?: string[]; upgrades?: string[]; powers?: string[] }
export const missionLock = (c: Ctx, k: AllowKind, id: string) => { const l = c.client.mission?.allow?.[k]; return l && !l.includes(id) ? 'Not available in this mission' : ''; };
