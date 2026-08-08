import { describe, expect, it } from 'vitest';

import { formatDropPercent } from './boss-format.util';

describe('formatDropPercent', () => {
  it('prints the API’s field as a percentage, without dividing anything', () => {
    // 100000 / 1000 and 250 / 1000, both already done by the API (non-negotiable 9).
    expect(formatDropPercent(100)).toBe('100%');
    expect(formatDropPercent(0.25)).toBe('0.25%');
  });

  it('keeps the rarest tail of the table off zero', () => {
    // Two fraction digits would round a chance of 6 down to a flat `0%`.
    expect(formatDropPercent(0.006)).toBe('0.006%');
  });
});
