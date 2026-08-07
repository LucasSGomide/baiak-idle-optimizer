/**
 * What produced a hit. Domain twin of the `CombatSourceKind` Postgres enum — values must stay
 * identical (gotcha #3 keeps the declarations separate), and the shared `enumName` is
 * `'CombatSourceKind'` (gotcha #2).
 *
 * `combatlog` carries no source at all, so this is only ever known through
 * `fx.projectile.missileId`: known for things that fly, unknown for melee. A hit that cannot be
 * attributed carries no kind rather than being guessed into one, exactly as `character_id` already
 * is.
 *
 * `WEAPON_ELEMENT` is explorations/07's fourth damage source — a proc that rides a swing rather
 * than being one. It has no measured missile id yet, and it is the one this must never misfile as
 * `BASIC`: the druid's rod procs per swing, the knight's axe procs per hit, and only the first
 * marks a basic attack.
 */
export enum CombatSourceKind {
  BASIC = 'basic',
  SPELL = 'spell',
  WEAPON_ELEMENT = 'weapon_element',
}
