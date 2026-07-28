/**
 * What a planner is optimising for. Shared by every planner so "optimize for" is a parameter, not a
 * fork in the code — a gear planner ranking for `dps` and one ranking for `ehp` are the same code
 * path with a different objective.
 *
 * Nothing consumes this yet; it is on the contract from the start so a planner added later does not
 * have to change the shape to use it.
 */
export enum PlannerObjective {
  DPS = 'dps',
  SUSTAIN = 'sustain',
  EHP = 'ehp',
  XP_PER_HOUR = 'xp_per_hour',
  GOLD_PER_HOUR = 'gold_per_hour',
}
