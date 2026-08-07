import type { Capture, CaptureKind } from '../types/capture.type';
import { formatHuntName } from './capture-format.util';

/**
 * Substring matching and set membership over the captures already in memory. None of it is
 * rule-shaped calculation — nothing here derives a number from a capture (non-negotiable 9); the
 * moment something does, it belongs in the API.
 */

export interface CaptureQuery {
  /** Matched case-insensitively against the capture's own name and the hunt it covers. */
  search: string;
  /** A capture matches if it is **any** of these. Empty means no kind filter at all. */
  kinds: CaptureKind[];
}

export const EMPTY_CAPTURE_QUERY: CaptureQuery = { search: '', kinds: [] };

/**
 * The hunt is matched through `formatHuntName`, so searching "boss" finds the standalone runs the
 * table labels `Boss run` — the user searches what the row says, not what the payload holds.
 */
function matchesSearch(capture: Capture, search: string): boolean {
  const needle = search.trim().toLowerCase();

  if (needle === '') return true;
  if ((capture.name ?? '').toLowerCase().includes(needle)) return true;

  return formatHuntName(capture).toLowerCase().includes(needle);
}

function matchesKind(capture: Capture, kinds: CaptureKind[]): boolean {
  return kinds.length === 0 || kinds.includes(capture.kind);
}

/** Filtered, never reordered: the API's own newest-first order is what the list means. */
export function selectCaptures(captures: Capture[], query: CaptureQuery): Capture[] {
  return captures.filter(
    (capture) => matchesSearch(capture, query.search) && matchesKind(capture, query.kinds),
  );
}
