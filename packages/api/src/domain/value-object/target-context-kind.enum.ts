/**
 * What a planner is being pointed at. Every planner takes the same `TargetContext`, so "what am I
 * fighting" is a value rather than a fork in the code.
 *
 * `stage_boss` and `boss_run` exist but cannot be derived with confidence yet — boss stat
 * derivation is unresolved (doc 12), so a context of either kind carries a stated uncertainty
 * instead of a fabricated number. `pvp` has no data source at all (doc 13) and no builder.
 */
export enum TargetContextKind {
  HUNT = 'hunt',
  STAGE_BOSS = 'stage_boss',
  BOSS_RUN = 'boss_run',
  PVP = 'pvp',
}
