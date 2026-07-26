/**
 * The seven damage elements. Domain twin of the `Element` Postgres enum — values must stay
 * identical (gotcha #3 keeps the declarations separate). The flattening service expands
 * `absorb_all` / `dmg_all` talent effects across exactly this set.
 */
export enum Element {
  PHYSICAL = 'physical',
  ENERGY = 'energy',
  EARTH = 'earth',
  FIRE = 'fire',
  ICE = 'ice',
  HOLY = 'holy',
  DEATH = 'death',
}
