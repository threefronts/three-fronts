import type { Balance } from './config';

export function daylight(cy: Balance['cycle'], time: number) {
  if (!cy.enabled) return 1;
  const p = time / cy.dayLength + cy.start;
  return Math.min(1, Math.max(0, 0.5 + 0.7 * Math.sin(2 * Math.PI * p)));
}

export const visionMult = (cy: Balance['cycle'], time: number) => cy.nightVision + (1 - cy.nightVision) * daylight(cy, time);

export type DayMode = 'cycle' | 'day' | 'night';
const NOON = 0.25, MIDNIGHT = 0.75, PARKED_SUN_DAY_LENGTH = 1e9;
export const dayNightCycle = (base: Balance['cycle'], mode: DayMode): Balance['cycle'] =>
  mode === 'cycle' ? { ...base, enabled: true } : { ...base, enabled: true, dayLength: PARKED_SUN_DAY_LENGTH, start: mode === 'day' ? NOON : MIDNIGHT };
