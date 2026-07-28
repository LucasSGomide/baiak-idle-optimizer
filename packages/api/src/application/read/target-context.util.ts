import type { Element } from '../../domain/value-object/element.enum';
import type { MonsterStatsType } from '../../domain/value-object/monster-profile.vo';
import type { ElementProfileType } from '../../domain/value-object/target-context.vo';
import type { MonsterReadModel } from '../dao/target-reference.dao';

/**
 * Read model → the domain's per-monster shape. Both context builders need it and neither may import
 * the other (gotcha #4), so it lives here rather than on either use case.
 */

export function toResistanceProfile(resists: MonsterReadModel['resists']): ElementProfileType {
  return Object.fromEntries(resists.map((resist) => [resist.element, resist.value])) as Record<
    Element,
    number
  >;
}

/**
 * `monster_resist` already holds the merged result of the client's `BASE`/`OVERRIDE` tables with
 * `OVERRIDE` winning — settled empirically (earth landed for 1.7M damage across 2,115 hits on a
 * monster `BASE` records as immune), and `resist_conflict` keeps what the merge discarded. Reading
 * the merged row is what honours that: a `BASE` immunity is never absolute here.
 */
export function toMonsterStats(monster: MonsterReadModel): MonsterStatsType {
  return {
    hp: monster.hp,
    exp: monster.exp,
    dmgMin: monster.dmgMin ?? undefined,
    dmgMax: monster.dmgMax ?? undefined,
    abilities: monster.abilities,
    resistances: toResistanceProfile(monster.resists),
  };
}
