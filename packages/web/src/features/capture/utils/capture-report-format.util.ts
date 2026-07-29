import { formatDecimal } from '@/shared/lib/number.util';

import type { ReportSegmentName } from '../types/capture-report.type';

/**
 * A `null` ratio from the API means **unknown**, not zero — a segment with no hits has no crit
 * rate, it does not have a 0% one. Everything nullable renders as an em dash so the two can never
 * be read as the same thing.
 *
 * Percentages keep `toFixed(2)` rather than `formatDecimal`: they sit in table columns where a
 * fixed width reads better than a dropped trailing zero. Everything unbounded is capped at two.
 */
export const UNKNOWN = '—';

export function formatPercent(value: number | null): string {
  return value === null ? UNKNOWN : `${(value * 100).toFixed(2)}%`;
}

export function formatCount(value: number): string {
  return formatDecimal(value);
}

export function formatPerHour(value: number | null): string {
  return value === null ? UNKNOWN : `${Math.round(value).toLocaleString('en-US')}/h`;
}

/** Time spent *in waves*, which is what every per-hour rate is computed against. */
export function formatWaveTime(durationMs: number): string {
  const totalMinutes = Math.floor(durationMs / 60_000);

  if (totalMinutes === 0) {
    return '< 1m of waves';
  }

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const span = hours === 0 ? `${String(minutes)}m` : `${String(hours)}h ${String(minutes)}m`;

  return `${span} of waves`;
}

const SEGMENT_LABEL: Record<ReportSegmentName, string> = {
  boss: 'Boss waves',
  trash: 'Trash waves',
  all: 'Whole capture',
};

export function segmentLabel(segment: ReportSegmentName): string {
  return SEGMENT_LABEL[segment] ?? segment;
}
