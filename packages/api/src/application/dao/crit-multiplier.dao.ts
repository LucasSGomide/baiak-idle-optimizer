import type { Element } from '../../domain/value-object/element.enum';
import type { Vocation } from '../../domain/value-object/vocation.enum';

/**
 * Roadmap 38 gap B, made re-runnable.
 *
 * `critChance`'s calibrated weight is *derived*, not measured as damage: a crit rate measured as a
 * binomial proportion, multiplied by the paladin's crit multiplier. That multiplier was read off
 * the recorded hits once, by hand, and came back at 2.46× for the paladin against 1.54× for the
 * druid with nothing in the snapshot to account for the spread. A number that load-bearing has to
 * be reproducible from the repo.
 *
 * So this recomputes it: mean `amount` on `dealt` events carrying `crit` against the same group's
 * mean without it. The by-foe read exists because the answer turned out to depend on the foe — see
 * `docs/knowledge-base/stat-weights.md`, *Crit damage multiplier*.
 */

export const CRIT_MULTIPLIER_DAO = Symbol('CritMultiplierDao');

export interface CritMultiplierRowReadModel {
  characterId: number;
  characterName: string;
  vocation: Vocation;
  /** Null for kinds the game reports without one; a `dealt` event effectively always carries one. */
  element: Element | null;
  /** Present only on the by-foe read, where it is the display name `combat_event` recorded. */
  foeName?: string | null;
  critHits: number;
  nonCritHits: number;
  /** Mean over the hits that carried an `amount`. Null when none did — absent is not zero. */
  critMean: number | null;
  nonCritMean: number | null;
  /**
   * `critMean / nonCritMean`, and **null rather than a division by zero** when either side is
   * missing. A pair with no crits is a real answer — the knight has 22 crits in 25,000 hits — and
   * reporting it as `0` or `Infinity` would put a fabricated number into a weight derivation.
   */
  multiplier: number | null;
}

export interface CritMultiplierDao {
  /**
   * Grouped by character and element. **An empty id list means every capture**, because the
   * multiplier is a corpus-wide measurement rather than a per-run one; pass ids to narrow it to one
   * experiment's runs.
   */
  listCritMultipliers(captureIds: number[]): Promise<CritMultiplierRowReadModel[]>;

  /**
   * The same measure split by `foe_name`. A crit multiplier that comes from a stat is constant
   * across targets; one that varies by target is not a multiplier at all, and this is the read that
   * tells them apart.
   */
  listCritMultipliersByFoe(captureIds: number[]): Promise<CritMultiplierRowReadModel[]>;
}
