import { describe, expect, it } from 'vitest';
import { Rng } from './rng';

describe('Rng.shuffle', () => {
  // recorded from the unoptimised Array.sort it replaces, so existing cities stay as they were
  it.each([['++++', '0123'], ['-----', '3210'], ['+-+-+', '0321'], ['-+-+', '1302']])('comparisons %s give %s', (signs, order) => {
    const rng = new Rng(1);
    let draws = 0;
    rng.next = () => (signs[draws++] === '-' ? 0 : 0.9);
    expect(rng.shuffle([0, 1, 2, 3]).join('')).toBe(order);
    expect(draws).toBe(signs.length);
  });
});
