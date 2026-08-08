/**
 * Why a boss run may not be pooled into an arm of an A/B experiment.
 *
 * The list is fixed **before** the runs are recorded, on purpose. `stat-weights.md`
 * §*Disqualifying runs* is explicit that at 3–4 runs a side the analysis window must be settled
 * before anyone looks at the data: dropping the first 30 seconds of the Tactics set flipped its
 * result from −0.9% to +3.4%, and both readings were null. A reason invented after seeing the
 * numbers is indistinguishable from picking the arm you wanted.
 *
 * Not exposed over HTTP — no DTO carries it, so gotcha #2 does not apply. It is read off the
 * `boss:qualify` report and written into the run log by hand.
 */
export enum BossRunDisqualification {
  /** Shorter than {@link BOSS_SEGMENT_FLOOR_SECONDS}. Truncated segments are low, not just noisy. */
  SHORT_SEGMENT = 'short_segment',
  /** The capture never closed and nothing interrupted it, so nothing bounds its window at all. */
  UNBOUNDED_SEGMENT = 'unbounded_segment',
  /** The knight's share of party damage taken fell below {@link BOSS_TANKING_SHARE_FLOOR}. */
  LOW_TANKING_SHARE = 'low_tanking_share',
  /** Nobody took damage in the window, so there is no share to judge the pull by. */
  UNKNOWN_TANKING_SHARE = 'unknown_tanking_share',
}
