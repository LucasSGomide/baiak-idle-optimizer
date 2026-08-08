import { describe, expect, it } from 'vitest';

import { formatCaptureDuration } from './capture-format.util';

/**
 * `formatCaptureDuration` parses the same ISO instants the display formatter does, but for
 * arithmetic rather than for rendering. Roadmap 54 moved display to local time; a duration is a
 * difference between two instants and cannot care about timezone. These pin that it was not routed
 * through `formatInstant` along the way.
 */
describe('formatCaptureDuration', () => {
  it('should render a multi-hour window as hours and minutes', () => {
    expect(
      formatCaptureDuration({
        startedAt: '2026-01-01T10:00:00.000Z',
        endedAt: '2026-01-01T11:58:00.000Z',
      }),
    ).toBe('1h 58m');
  });

  it('should be unchanged by the window straddling a local-midnight boundary', () => {
    // 23:30 → 00:30 local under TZ=America/Sao_Paulo. An hour is an hour either way.
    expect(
      formatCaptureDuration({
        startedAt: '2026-01-02T02:30:00.000Z',
        endedAt: '2026-01-02T03:30:00.000Z',
      }),
    ).toBe('1h 0m');
  });

  it('should say a capture never closed rather than showing a dash', () => {
    expect(formatCaptureDuration({ startedAt: '2026-01-01T10:00:00.000Z', endedAt: null })).toBe(
      'never closed',
    );
  });

  it('should render a sub-minute window as < 1m', () => {
    expect(
      formatCaptureDuration({
        startedAt: '2026-01-01T10:00:00.000Z',
        endedAt: '2026-01-01T10:00:30.000Z',
      }),
    ).toBe('< 1m');
  });
});
