/**
 * How well a missile id's ability is known. Domain twin of the `MissileConfidence` Postgres enum —
 * values must stay identical (gotcha #3), shared `enumName` `'MissileConfidence'` (gotcha #2).
 *
 * The map is **five ids from one ~3-minute capture**, so a row is a measurement and not an
 * authority. `MEASURED` means a capture paired the id to its ability by equal counts at a median
 * offset of a few milliseconds. `UNCONFIRMED` is for a row written from anything weaker: it is
 * still a row, and it is still refused as an answer, because a wrong label silently mislabels
 * damage and that is worse than the null it replaces.
 */
export enum MissileConfidence {
  MEASURED = 'measured',
  UNCONFIRMED = 'unconfirmed',
}
