/**
 * Whether a node can actually be bought right now, decided **independently of what it is worth**.
 *
 * The two are separate on purpose. Maxing every DPS-relevant Paladin small costs 2,350 points
 * against about 300 at level 300, so the cheap smalls never run out and a tree ranked purely by
 * colour would keep pointing at things the budget cannot reach. Affordability is shown rather than
 * inferred.
 *
 * The Postgres side has no column for this — it is derived per request from the level and the held
 * allocation — but the shared `enumName` (gotcha #2) is `NodeAffordability`.
 */
export enum NodeAffordability {
  /** Prerequisites met and the next rank fits the points left. */
  AFFORDABLE = 'affordable',
  /** Prerequisites unmet, but the whole path to it still fits the points left. */
  LOCKED = 'locked',
  /** The path costs more than the points left, whether or not the prerequisites are met. */
  UNAFFORDABLE = 'unaffordable',
  /** Already at max rank — there is no next point to price. */
  MAXED = 'maxed',
}
