import type { Balance } from './config';

export function daylight(cy: Balance['cycle'], time: number) {
  if (!cy.enabled) return 1;
  const p = time / cy.dayLength + cy.start;
  return Math.min(1, Math.max(0, 0.5 + 0.7 * Math.sin(2 * Math.PI * p)));
}

export const visionMult = (cy: Balance['cycle'], time: number) => cy.nightVision + (1 - cy.nightVision) * daylight(cy, time);
