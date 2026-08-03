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
 *
 * **The floors halve rather than step evenly, because path-cost scores are spread geometrically.**
 * Evenly-spaced floors (0.8/0.6/0.4/0.2) look reasonable and are not: on the seeded Paladin tree at
 * level 100 under `dps`, an empty build scores Might at 2.34 and *every other node in the tree*
 * under 0.64, so the whole tree except one node banded `negligible` and the gradient said nothing.
 * That is what a ratio scale does when the best node is several times the runner-up — which is the
 * normal case, not an edge case, since the cheapest rank of the best small is the best buy by
 * construction.
 *
 * Halving floors keep the top band exclusive (a node still has to be within 20% of the best to read
 * as excellent) while giving the rest of the tree somewhere to land: the same tree now spreads
 * across `fair`, `weak` and `negligible` instead of collapsing into one.
 */
const TIER_FLOORS: ReadonlyArray<readonly [ScoreTier, number]> = [
  [ScoreTier.EXCELLENT, 0.8],
  [ScoreTier.STRONG, 0.5],
  [ScoreTier.FAIR, 0.25],
  [ScoreTier.WEAK, 0.1],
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

/**
 * How brightly to paint a node: `0` for the faintest scored node, `1` for the strongest.
 *
 * **A continuous companion to {@link tierFor}, not a replacement.** Five bands are the right unit
 * for *words* — a tooltip says "strong on the stat scale" — and the wrong unit for *colour*, where
 * the eye reads a smooth ramp far better than it discriminates between two adjacent swatches.
 *
 * The curve is Path of Building's, from `PassiveTreeView.lua:881`:
 *
 * ```lua
 * local statCol = (stat / build.calcsTab.powerMax.singleStat * 1.5) ^ 0.5
 * ```
 *
 * Two things it does, both deliberate. The **square root** lifts the low end, so a tree where one
 * node scores several times the runner-up still shows structure below the winner instead of going
 * uniformly black — the same failure the halving tier floors above exist to soften, solved properly
 * rather than in five steps. The **× 1.5** saturates everything at or above ⅔ of the best, so the
 * genuine contenders read as equally bright rather than the single winner standing alone.
 *
 * Undefined on the same input {@link tierFor} refuses, so a caller cannot end up with a colour for a
 * node that has no band.
 */
const SATURATION_HEADROOM = 1.5;

export function intensityFor(score: number, bestScore: number): number | undefined {
  if (bestScore <= 0 || score <= 0) return undefined;

  return Math.min(Math.sqrt((score / bestScore) * SATURATION_HEADROOM), 1);
}
