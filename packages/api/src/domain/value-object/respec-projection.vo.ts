import { DAMAGE_MODEL, UNVERIFIED_STAT_KEYS } from './objective-weighting.vo';
import { StatSource } from './stat-source.enum';
import type { StatEntryType, TalentEffectType } from './stat-vector.vo';
import type { TalentAllocation } from './talent-allocation.vo';
import type { TalentTree } from './talent-tree.vo';

export type RespecProjectionPropsType = {
  /** What the build being torn down costs — the points a respec hands back. */
  pointsFreed: number;
  /** What the proposed build costs. */
  proposedCost: number;
  /** One point per level. */
  budget: number;
  /** Points still unplaced once the proposal is paid for. */
  unspentAfter: number;
  /**
   * `proposed − current`, per stat, over the union of both vectors. A stat only one side holds
   * appears with the other side counted as zero — never dropped, because a stat you are *losing* is
   * exactly what a respec has to show you.
   */
  statDelta: ReadonlyArray<StatEntryType>;
  unverifiedFields: ReadonlyArray<string>;
};

/**
 * What changes if you tear down one allocation and buy another.
 *
 * The ladder answers "where does the next point go". This answers the harder question — "is
 * rebuilding worth it" — and the honesty requirement is sharper, because a respec costs gold and is
 * not reversible for free.
 *
 * **The point accounting and the stat delta are exact.** Both come from seeded values and the
 * verified cost model, so nothing here is estimated. What is *not* known is what a delta in
 * `atkPct` or `critChance` does to damage — the base roll is unmodelled
 * (`docs/explorations/07-damage-formula.md`), so any delta touching those terms names them, and
 * {@link DAMAGE_MODEL} alongside. A projection that presented "+18% damage" from this data would be
 * inventing the number.
 */
export class RespecProjection {
  private constructor(private readonly props: RespecProjectionPropsType) {}

  static create(props: RespecProjectionPropsType): RespecProjection {
    return new RespecProjection({
      ...props,
      statDelta: Object.freeze([...props.statDelta]),
      unverifiedFields: Object.freeze([...props.unverifiedFields]),
    });
  }

  /**
   * Projects `current` → `proposed` against `tree`. Both allocations are priced through the same
   * cost model, and both stat vectors are built over the same effect set so their keys line up.
   */
  static between(input: {
    tree: TalentTree;
    current: TalentAllocation;
    proposed: TalentAllocation;
    effects: ReadonlyArray<TalentEffectType>;
    budget: number;
  }): RespecProjection {
    const currentVector = input.current.toStatVector(input.effects);
    const proposedVector = input.proposed.toStatVector(input.effects);

    const statDelta = RespecProjection.deltaBetween(currentVector, proposedVector);
    const proposedCost = input.proposed.costIn(input.tree);

    const unverified = new Set<string>();

    for (const entry of statDelta) {
      if (entry.value === 0) continue;

      if (UNVERIFIED_STAT_KEYS.includes(entry.statKey) || entry.statKey.startsWith('dmg_')) {
        unverified.add(entry.statKey);
        unverified.add(DAMAGE_MODEL);
      }
    }

    return RespecProjection.create({
      pointsFreed: input.current.costIn(input.tree),
      proposedCost,
      budget: input.budget,
      unspentAfter: Math.max(input.budget - proposedCost, 0),
      statDelta,
      unverifiedFields: [...unverified].sort(),
    });
  }

  /**
   * The union of both vectors, keyed by `(statKey, source)`. A key present on one side only counts
   * the other as zero rather than vanishing — losing 12 points of `dmg_ice` is the most important
   * thing a respec projection can tell you, and dropping it would hide exactly that.
   */
  private static deltaBetween(
    current: ReadonlyArray<StatEntryType>,
    proposed: ReadonlyArray<StatEntryType>,
  ): StatEntryType[] {
    const keyOf = (entry: StatEntryType) => `${entry.source} ${entry.statKey}`;
    const currentByKey = new Map(current.map((entry) => [keyOf(entry), entry]));
    const proposedByKey = new Map(proposed.map((entry) => [keyOf(entry), entry]));

    const keys = [...new Set([...currentByKey.keys(), ...proposedByKey.keys()])].sort();

    return keys.map((key) => {
      const before = currentByKey.get(key);
      const after = proposedByKey.get(key);
      const sample = after ?? before;

      return {
        statKey: sample?.statKey ?? key,
        source: sample?.source ?? StatSource.TALENT,
        value: (after?.value ?? 0) - (before?.value ?? 0),
      };
    });
  }

  get pointsFreed(): number {
    return this.props.pointsFreed;
  }

  get proposedCost(): number {
    return this.props.proposedCost;
  }

  get budget(): number {
    return this.props.budget;
  }

  get unspentAfter(): number {
    return this.props.unspentAfter;
  }

  get statDelta(): ReadonlyArray<StatEntryType> {
    return this.props.statDelta;
  }

  get unverifiedFields(): ReadonlyArray<string> {
    return this.props.unverifiedFields;
  }

  get isUncertain(): boolean {
    return this.props.unverifiedFields.length > 0;
  }
}
