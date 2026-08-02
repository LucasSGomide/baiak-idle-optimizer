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

const STAT_TIER_CLASS: Readonly<Record<string, string>> = {
  excellent: 'bg-emerald-600 text-white',
  strong: 'bg-emerald-700 text-white',
  fair: 'bg-emerald-800 text-white',
  weak: 'bg-emerald-900 text-white',
  negligible: 'bg-emerald-950 text-white',
};

const SPECIAL_TIER_CLASS: Readonly<Record<string, string>> = {
  excellent: 'bg-sky-600 text-white',
  strong: 'bg-sky-700 text-white',
  fair: 'bg-sky-800 text-white',
  weak: 'bg-sky-900 text-white',
  negligible: 'bg-sky-950 text-white',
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
