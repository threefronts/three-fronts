import type { Step, Unit } from '../entities';

const ENDS = new Set<Unit['order']['type']>(['move', 'attackMove', 'attack', 'build', 'recover', 'unload']);
const FINAL = new Set<Step['k']>(['garrison', 'board', 'deploy', 'harvest']);

const busy = (u: Unit) => !u.garrison && !u.ride && (ENDS.has(u.order.type) || (u.order.type === 'forceFire' && !!u.order.target) || u.plan.length > 0);

// true: the step waits its turn. false: the caller carries it out now, and whatever was planned is dropped
export function enqueue(u: Unit, queue: boolean, step: Step): boolean {
  if (!queue || !busy(u)) { clearPlan(u); return false; }
  if (u.plan.length && FINAL.has(u.plan[u.plan.length - 1].k)) u.plan.pop();
  u.plan.push(step); return true;
}

export const clearPlan = (u: Unit) => { if (u.plan.length) u.plan = []; };
