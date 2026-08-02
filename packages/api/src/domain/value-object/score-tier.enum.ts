/**
 * The colour band a scored node falls in, decided **server-side**.
 *
 * The screen maps tier → class and nothing else. Normalising scores or walking prerequisite costs in
 * the client is arithmetic over a rule, which non-negotiable 9 keeps out of `packages/web` and
 * `planner-calculation.architecture.test.ts` fails the build for.
 *
 * A node the filter scores nothing carries **no tier at all** rather than {@link NEGLIGIBLE}. Dark
 * green means "bad pick"; unrated is a different claim and renders uncoloured.
 *
 * Shared `enumName` (gotcha #2): `ScoreTier`.
 */
export enum ScoreTier {
  EXCELLENT = 'excellent',
  STRONG = 'strong',
  FAIR = 'fair',
  WEAK = 'weak',
  NEGLIGIBLE = 'negligible',
}

/**
 * Lower bound of each tier as a share of the best score on the same scale, best band first.
 *
 * Banding on the ratio rather than on rank position keeps the tier **monotonic in the score** — two
 * nodes cannot swap bands because of where they landed in a sort — and keeps a tree where one node
 * dominates from painting a quintile of also-rans as excellent.
 */
const TIER_FLOORS: ReadonlyArray<readonly [ScoreTier, number]> = [
  [ScoreTier.EXCELLENT, 0.8],
  [ScoreTier.STRONG, 0.6],
  [ScoreTier.FAIR, 0.4],
  [ScoreTier.WEAK, 0.2],
  [ScoreTier.NEGLIGIBLE, 0],
];

/**
 * The band `score` falls in against the best score on its own scale.
 *
 * Undefined when there is nothing to compare against — no scored node, or a best score of zero.
 * A caller that gets undefined renders the node uncoloured, which is the honest answer.
 */
export function tierFor(score: number, bestScore: number): ScoreTier | undefined {
  if (bestScore <= 0 || score <= 0) return undefined;

  const ratio = score / bestScore;

  return TIER_FLOORS.find(([, floor]) => ratio >= floor)?.[0];
}
