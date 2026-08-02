/**
 * Encoding for the target `<select>`. Presentation only — the discrimination between a hunt and a
 * monster is the API's, and this just carries it through one string-valued form control.
 */

export const NO_TARGET = 'none';

export type ScoreTarget =
  { kind: 'none' } | { kind: 'hunt'; huntId: number } | { kind: 'monster'; monsterId: number };

export function encodeScoreTarget(target: ScoreTarget): string {
  if (target.kind === 'none') return NO_TARGET;
  if (target.kind === 'hunt') return `hunt:${target.huntId}`;

  return `monster:${target.monsterId}`;
}

/** An unparseable value falls back to no target, which is the safe reading rather than a guess. */
export function decodeScoreTarget(value: string): ScoreTarget {
  const [kind, rawId] = value.split(':');
  const id = Number(rawId);

  if (kind === 'hunt' && Number.isFinite(id)) return { kind: 'hunt', huntId: id };
  if (kind === 'monster' && Number.isFinite(id)) return { kind: 'monster', monsterId: id };

  return { kind: 'none' };
}

/** The request fields a target implies. Both absent means "no target", which the API expects. */
export function toScoreTargetRequest(target: ScoreTarget): {
  huntId?: number;
  monsterId?: number;
} {
  if (target.kind === 'hunt') return { huntId: target.huntId };
  if (target.kind === 'monster') return { monsterId: target.monsterId };

  return {};
}
