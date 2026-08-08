import { describe, expect, it } from 'vitest';

import { formatInstant } from './date.util';

/**
 * The suite pins `TZ=America/Sao_Paulo` (see `vite.config.ts`). That is UTC-3, so every expectation
 * below differs from the UTC rendering of the same instant — which is the whole point: on a UTC
 * machine these would pass even if the formatter had never converted anything.
 */
describe('formatInstant', () => {
  it('should render an ISO instant in local time, not UTC', () => {
    expect(formatInstant('2026-01-03T08:15:00.000Z')).toBe('03/01/2026-05:15');
  });

  it('should roll back to the previous day when local time crosses midnight', () => {
    expect(formatInstant('2026-03-01T02:00:00.000Z')).toBe('28/02/2026-23:00');
  });

  it('should zero-pad a single-digit day, month, hour and minute', () => {
    // 09:05 UTC is 06:05 local — single digits in every position.
    expect(formatInstant('2026-02-05T09:05:00.000Z')).toBe('05/02/2026-06:05');
  });

  it('should render unknown for an unparseable instant', () => {
    expect(formatInstant('not-a-date')).toBe('unknown');
  });
});
