import type { SnapshotStat, SnapshotStatSource } from '../types/character.type';

/** Human labels for the stat vector's `source` — the panel groups by these. */
const STAT_SOURCE_LABEL: Record<SnapshotStatSource, string> = {
  talent: 'Talent',
  rarity_attr: 'Rarity attribute',
  imbuement: 'Imbuement',
  item_base: 'Item base',
};

/** The order sources are shown in: what the build chose first, what the gear adds last. */
const STAT_SOURCE_ORDER: SnapshotStatSource[] = ['talent', 'rarity_attr', 'imbuement', 'item_base'];

export function statSourceLabel(source: SnapshotStatSource): string {
  return STAT_SOURCE_LABEL[source] ?? source;
}

/**
 * Groups the flattened stat vector by source so a total stays explainable — an entry is always
 * shown under where it came from, never summed into an opaque number.
 */
export function groupStatsBySource(
  stats: SnapshotStat[],
): { source: SnapshotStatSource; stats: SnapshotStat[] }[] {
  return STAT_SOURCE_ORDER.map((source) => ({
    source,
    stats: stats.filter((stat) => stat.source === source),
  })).filter((group) => group.stats.length > 0);
}

/**
 * `capturedAt` in UTC, to the minute. Deliberately not locale-formatted: a snapshot timestamp is
 * compared against the game's clock and against other snapshots, not read as local wall time.
 */
export function formatCapturedAt(capturedAt: string): string {
  const date = new Date(capturedAt);

  if (Number.isNaN(date.getTime())) {
    return 'unknown';
  }

  return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

/**
 * An imbuement's `msRemaining` as hunt time left. It decays only while hunting, so this is
 * remaining hunt time, never a wall-clock countdown.
 */
export function formatHuntTime(msRemaining: number): string {
  if (msRemaining <= 0) {
    return 'expired';
  }

  const totalMinutes = Math.floor(msRemaining / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (totalMinutes === 0) {
    return '< 1m left';
  }

  return hours === 0 ? `${String(minutes)}m left` : `${String(hours)}h ${String(minutes)}m left`;
}

/** `critChance` / `rarity_attr` → `Crit chance` / `Rarity attr`, for keys the API passes through. */
export function humanizeKey(key: string): string {
  const spaced = key
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .trim();

  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
