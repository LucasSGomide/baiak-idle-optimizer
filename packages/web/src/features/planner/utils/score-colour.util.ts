import type { NodeScore } from '../types/talent-planner.type';

/**
 * Tier → class. **A lookup, not a calculation.**
 *
 * The API decides which band a node falls in and this maps that band to a colour. Normalising
 * scores, bucketing them, or walking prerequisite costs to work out a band would be arithmetic over
 * a rule — non-negotiable 9, and `planner-calculation.architecture.test.ts` fails the build for it.
 *
 * Two ramps because there are two scales with no measured conversion between them: green for
 * additive stats, blue for `special_*` effects. A node with **no** tier on either scale is unrated
 * and gets no fill at all — dark green means "bad pick", and unrated is a different claim.
 */

/**
 * The two ramps run **light to dark across the whole scale**, not across four neighbouring shades.
 *
 * `emerald-600 … emerald-950` were five steps of one dark green: on a dark background the bottom
 * three were indistinguishable from each other and from an uncoloured node, so a tree where most
 * nodes band low read as a tree with no gradient at all. Starting at `-300` and ending at `-950`
 * spends the full lightness range, which is the only axis available once hue is spoken for.
 *
 * Text colour flips with the fill rather than being white throughout — white on `emerald-300` is
 * the unreadable half of the old problem.
 */
const STAT_TIER_CLASS: Readonly<Record<string, string>> = {
  excellent: 'bg-score-stat-excellent text-score-stat-excellent-foreground',
  strong: 'bg-score-stat-strong text-score-stat-strong-foreground',
  fair: 'bg-score-stat-fair text-score-stat-fair-foreground',
  weak: 'bg-score-stat-weak text-score-stat-weak-foreground',
  negligible: 'bg-score-stat-negligible text-score-stat-negligible-foreground',
};

const SPECIAL_TIER_CLASS: Readonly<Record<string, string>> = {
  excellent: 'bg-score-special-excellent text-score-special-excellent-foreground',
  strong: 'bg-score-special-strong text-score-special-strong-foreground',
  fair: 'bg-score-special-fair text-score-special-fair-foreground',
  weak: 'bg-score-special-weak text-score-special-weak-foreground',
  negligible: 'bg-score-special-negligible text-score-special-negligible-foreground',
};

/** No fill: the node is unrated, or nothing has been scored yet. */
const UNCOLOURED = 'bg-card';

/**
 * The fill for a node.
 *
 * A node carrying both a stat tier and a special tier takes the **stat** colour — the additive scale
 * is the one nearly every node is on, and switching a mixed node to blue would suggest the special
 * dominates, which is a comparison nothing supports.
 */
export function nodeFillClass(score: NodeScore | undefined): string {
  if (score === undefined) return UNCOLOURED;

  if (score.statTier !== null) return STAT_TIER_CLASS[score.statTier] ?? UNCOLOURED;
  if (score.specialTier !== null) return SPECIAL_TIER_CLASS[score.specialTier] ?? UNCOLOURED;

  return UNCOLOURED;
}

/** Which scale coloured the node, for a test and for the tooltip. `none` means unrated. */
export function nodeScaleOf(score: NodeScore | undefined): 'stat' | 'special' | 'none' {
  if (score === undefined) return 'none';
  if (score.statTier !== null) return 'stat';
  if (score.specialTier !== null) return 'special';

  return 'none';
}

const UNRATED_REASON_TEXT: Readonly<Record<string, string>> = {
  undocumented: 'Unrated: the mechanism is undocumented',
  not_modelled: 'Unrated: nothing models what it acts on',
  not_collected: 'Unrated: the signal it depends on is not recorded anywhere',
  not_asked_for: 'Unrated: this filter does not ask for it',
};

/** Plain words for why a special carries no score. Undefined when it carries one. */
export function unratedReasonText(score: NodeScore | undefined): string | undefined {
  if (score === undefined || score.specialUnratedReason === null) return undefined;

  return UNRATED_REASON_TEXT[score.specialUnratedReason];
}
