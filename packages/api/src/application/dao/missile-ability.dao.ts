import type { CombatSourceKind } from '../../domain/value-object/combat-source-kind.enum';
import type { MissileConfidence } from '../../domain/value-object/missile-confidence.enum';

/**
 * The read side of the measured `missileId → ability` map.
 *
 * A DAO rather than a repository because it is reference data with no invariants and no write path
 * outside its seeder — the loader hydrates it to attribute hits, which is exactly the case
 * architecture-api.md sanctions a write use case reading a DAO for.
 */

export const MISSILE_ABILITY_DAO = Symbol('MissileAbilityDao');

export interface MissileAbilityReadModel {
  /** The stored row's id — what `combat_event.ability_id` points at once a hit is attributed. */
  id: number;
  missileId: number;
  sourceKind: CombatSourceKind;
  /** The spell's words as `fx.cd` reports them. Null for a basic attack, which has none. */
  ability: string | null;
  confidence: MissileConfidence;
}

export interface MissileAbilityDao {
  /**
   * Every pairing, `unconfirmed` rows included. The caller decides what to do with a weak one —
   * filtering here would make "no row" and "a row nobody trusts" indistinguishable at the call
   * site, which is the distinction `confidence` exists to keep.
   */
  listAll(): Promise<MissileAbilityReadModel[]>;
}
