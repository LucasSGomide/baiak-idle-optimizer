/**
 * One date format for everything the app prints: `DD/MM/YYYY-HH:MM`, in the **viewer's** timezone.
 *
 * The API serves UTC and stores UTC; this is a display choice and nothing more (non-negotiable 9).
 * It replaces two identical `toISOString().slice(0, 16)` helpers that rendered UTC with a literal
 * `UTC` suffix — readable if you think in game-clock time, and a small tax every other time.
 *
 * Known trade-off, accepted deliberately: `docs/knowledge-base/stat-weights.md` records capture
 * times in UTC, so cross-referencing a screen against the knowledge base now needs an offset.
 */

const UNKNOWN = 'unknown';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * An ISO instant as `DD/MM/YYYY-HH:MM` in local time. An unparseable input renders `unknown`
 * rather than throwing — a missing timestamp must not take a panel down with it.
 */
export function formatInstant(instant: string): string {
  const date = new Date(instant);

  if (Number.isNaN(date.getTime())) {
    return UNKNOWN;
  }

  const day = pad(date.getDate());
  const month = pad(date.getMonth() + 1);
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());

  return `${day}/${month}/${date.getFullYear()}-${hours}:${minutes}`;
}
