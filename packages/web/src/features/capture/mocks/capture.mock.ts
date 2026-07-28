import type { Capture } from '../types/capture.type';

/**
 * Builders for the `GET /captures` shapes. Typed as the generated contract, so a change to the API
 * breaks the fixtures at compile time rather than leaving tests passing against a stale shape.
 */
export function aCapture(overrides: Partial<Capture> = {}): Capture {
  return {
    id: 1,
    huntName: 'Troll Cave',
    startedAt: '2026-01-01T12:00:00.000Z',
    endedAt: '2026-01-01T13:58:00.000Z',
    isHeterogeneous: false,
    reason: null,
    heterogeneousAt: null,
    partyLevelRange: { min: 118, max: 120 },
    ...overrides,
  };
}

/** A capture the party levelled up during — the flagged shape the list has to warn about. */
export function aFlaggedCapture(overrides: Partial<Capture> = {}): Capture {
  return aCapture({
    id: 2,
    isHeterogeneous: true,
    reason: 'levelup',
    heterogeneousAt: '2026-01-01T12:22:00.000Z',
    ...overrides,
  });
}
