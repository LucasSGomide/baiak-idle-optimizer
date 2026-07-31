/**
 * Why a pair of captures cannot be read as one experiment. The shared `enumName` for DTOs is
 * `'ComparabilityReason'` (gotcha #2).
 *
 * Each value is a *distinct* failure on purpose. Folding
 * {@link ComparabilityReason.SHARED_START_SNAPSHOT} into
 * {@link ComparabilityReason.NO_NODE_DIFFERS} would have been the natural simplification, and it is
 * exactly the one that hides the failure that has now happened twice: captures 5 and 6, then 7
 * through 10, all recorded a respec the snapshots never saw. "No node differs" reads as *the
 * operator ran the same build twice*; "both captures link one snapshot" reads as *the recording
 * missed the change*, which is a different mistake with a different fix.
 */
export enum ComparabilityReason {
  DIFFERENT_HUNT = 'differentHunt',
  DIFFERENT_ROSTER = 'differentRoster',
  DIFFERENT_GAME_SNAPSHOT = 'differentGameSnapshot',
  MISSING_START_SNAPSHOT = 'missingStartSnapshot',
  SHARED_START_SNAPSHOT = 'sharedStartSnapshot',
  NO_NODE_DIFFERS = 'noNodeDiffers',
  MULTIPLE_NODES_DIFFER = 'multipleNodesDiffer',
}

/**
 * Facts a caller should weigh but that do not disqualify a pair on their own. The shared `enumName`
 * for DTOs is `'ComparabilityWarning'` (gotcha #2).
 */
export enum ComparabilityWarning {
  /**
   * A party member was a different level on the two sides. Agreed 2026-07-31 to warn rather than
   * refuse: this party gained three levels in three hours, so equality would reject sound pairs
   * recorded twenty minutes apart. The verdict carries the observed gap so the caller can judge it.
   */
  LEVEL_DIFFERS = 'levelDiffers',
  /** One or both captures went heterogeneous, so a rate rests on part of the run. */
  SEGMENT_TRUNCATED = 'segmentTruncated',
}
