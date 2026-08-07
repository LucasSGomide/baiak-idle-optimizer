import { describe, expect, it } from 'vitest';

import { aCapture } from '../mocks/capture.mock';
import { EMPTY_CAPTURE_QUERY, selectCaptures, type CaptureQuery } from './capture-filter.util';

function query(overrides: Partial<CaptureQuery> = {}): CaptureQuery {
  return { ...EMPTY_CAPTURE_QUERY, ...overrides };
}

const captures = [
  aCapture({ id: 1, name: 'respec A — full magic', huntName: 'Troll Cave' }),
  aCapture({ id: 2, name: null, huntName: 'Glooth Bandits' }),
  aCapture({ id: 3, name: 'Ferumbras attempt', kind: 'boss_run', huntName: null }),
];

describe('selectCaptures', () => {
  it('keeps every capture under an empty query', () => {
    expect(selectCaptures(captures, EMPTY_CAPTURE_QUERY)).toHaveLength(3);
  });

  it('matches the capture name case-insensitively', () => {
    const matched = selectCaptures(captures, query({ search: 'RESPEC' }));

    expect(matched.map((capture) => capture.id)).toEqual([1]);
  });

  it('matches the hunt name case-insensitively', () => {
    const matched = selectCaptures(captures, query({ search: 'glooth' }));

    expect(matched.map((capture) => capture.id)).toEqual([2]);
  });

  it('matches what the row says a boss run is, not the null the payload holds', () => {
    const matched = selectCaptures(captures, query({ search: 'boss run' }));

    expect(matched.map((capture) => capture.id)).toEqual([3]);
  });

  it('ignores surrounding whitespace rather than matching nothing', () => {
    expect(selectCaptures(captures, query({ search: '   ' }))).toHaveLength(3);
    expect(selectCaptures(captures, query({ search: '  glooth  ' }))).toHaveLength(1);
  });

  it('keeps only the selected kinds, and every capture when none is selected', () => {
    expect(selectCaptures(captures, query({ kinds: ['boss_run'] })).map((c) => c.id)).toEqual([3]);
    expect(selectCaptures(captures, query({ kinds: ['hunt'] })).map((c) => c.id)).toEqual([1, 2]);
    expect(selectCaptures(captures, query({ kinds: [] }))).toHaveLength(3);
  });

  it('treats several kinds as "any of these"', () => {
    const matched = selectCaptures(captures, query({ kinds: ['hunt', 'boss_run'] }));

    expect(matched).toHaveLength(3);
  });

  it('requires a capture to satisfy both the search and the kind', () => {
    // "Ferumbras attempt" matches the text but is a boss run, so the hunt filter excludes it.
    expect(selectCaptures(captures, query({ search: 'ferumbras', kinds: ['hunt'] }))).toEqual([]);
    expect(
      selectCaptures(captures, query({ search: 'ferumbras', kinds: ['boss_run'] })).map(
        (c) => c.id,
      ),
    ).toEqual([3]);
  });

  it('preserves the order the API returned rather than reordering', () => {
    const matched = selectCaptures(captures, query({ kinds: ['hunt'] }));

    expect(matched.map((capture) => capture.id)).toEqual([1, 2]);
  });
});
