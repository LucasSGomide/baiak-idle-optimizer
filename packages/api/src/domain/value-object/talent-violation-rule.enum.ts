/**
 * Why an allocation is illegal. The set is closed, and it is an enum rather than a message string
 * because a caller has to *repair* from it: a later roadmap item hands externally-proposed
 * allocations to these rules and needs to branch on what broke, not parse prose.
 *
 * The shared `enumName` for DTOs is `'TalentViolationRule'` (gotcha #2).
 */
export enum TalentViolationRule {
  /** A game key the vocation's tree does not contain. Never silently dropped. */
  UNKNOWN_NODE = 'unknown_node',
  /** A rank above the node's `max`. Never silently clamped. */
  RANK_EXCEEDS_MAX = 'rank_exceeds_max',
  /** No rank held in any of the node's ANY-of prerequisites. */
  MISSING_PREREQUISITE = 'missing_prerequisite',
  /** The allocation costs more than the level's point budget. */
  OVER_BUDGET = 'over_budget',
}
