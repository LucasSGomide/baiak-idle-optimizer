/**
 * Whether a character was measured on both sides of a diff, or only one.
 *
 * A read-side classification rather than a domain value object: nothing in the domain has a
 * "presence", it only exists once two captures are compared. The shared `enumName` is
 * `'CharacterPresence'` (gotcha #2).
 */
export enum CharacterPresence {
  BOTH = 'both',
  ADDED = 'added',
  REMOVED = 'removed',
}
