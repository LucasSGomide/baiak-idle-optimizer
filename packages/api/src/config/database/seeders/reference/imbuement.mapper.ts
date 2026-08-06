import type { IMBUEMENT_TIER_VALUES } from '../../schemas/enums.schema';
import type { SourceImbuement, SourceImbuements } from '../reference-source.type';

/**
 * Turns the parsed `data/imbuements.json` into the plain values the seeder inserts. Pure, imports
 * no table schema (gotcha #3).
 *
 * The source carries 22 imbuements against a three-rung tier ladder; the table is one row per
 * (imbuement, tier), so the cross-product happens here rather than in the extractor — the extractor
 * emits what the bundle says and derives nothing.
 *
 * **Values are stored as the imbuement's own number and never pre-combined.** Protection sources
 * stack multiplicatively (`docs/knowledge-base/wiki/01-tiers-raridade.md`), so folding two together at seed time would
 * bake in a figure no consumer could unpick.
 */

export type ImbuementTierName = (typeof IMBUEMENT_TIER_VALUES)[number];

/**
 * What one imbuement adds, in the stat vocabulary the rest of the API already uses — the client's
 * own accumulator reaches for the same names (`lifeLeech`, `manaLeech`, `critDmg`, `critChance`,
 * `moveSpeed`), and `absorb_<element>` matches the talent-node effect keys.
 *
 * `convert_<element>` is the exception and is **new**: an elemental damage imbuement converts a
 * slice of the basic hit into that element rather than adding damage, so keying it `dmg_<element>`
 * would let a scorer treat a conversion as a gain. Nothing prices `convert_*` yet — docs 08 and 09
 * own that rule.
 */
function effectKeyFor(source: SourceImbuement): string {
  switch (source.kind) {
    case 'leech-life':
      return 'lifeLeech';
    case 'leech-mana':
      return 'manaLeech';
    case 'crit':
      return 'critDmg';
    case 'speed':
      return 'moveSpeed';
    case 'elemdmg':
      return `convert_${source.element}`;
    case 'protect':
      return `absorb_${source.element}`;
    case 'skill':
      return `${source.skill}`;
    default:
      throw new Error(`Imbuement "${source.key}" has unknown kind "${source.kind}"`);
  }
}

export interface ImbuementValues {
  /** `<key>:<tier>` — the same string `toImbuementGameKey` builds from an observed imbuement. */
  gameKey: string;
  /** The imbuement's id across all three tiers, as the character API reports it. */
  gameId: string;
  name: string;
  /** The join target for `item.imb_cats` — matched raw, never normalised on either side. */
  category: string;
  tier: ImbuementTierName;
  effectKey: string;
  value: number;
  goldCost: number;
  durationMs: number;
  bonusEffectKey: string | null;
  bonusValue: number | null;
}

export function toImbuementValues(source: SourceImbuements): ImbuementValues[] {
  const effectAndBonus = (row: SourceImbuement) =>
    row.kind === 'crit'
      ? { bonusEffectKey: 'critChance', bonusValue: source.crit_chance_bonus }
      : { bonusEffectKey: null, bonusValue: null };

  return source.imbuements.flatMap((row) =>
    source.tiers.map((tier, index) => {
      const value = row.values[index];

      if (value === undefined) {
        throw new Error(`Imbuement "${row.key}" has no value for tier "${tier}"`);
      }

      return {
        gameKey: `${row.key}:${tier}`,
        gameId: row.key,
        name: row.name,
        category: row.cat,
        tier: tier as ImbuementTierName,
        effectKey: effectKeyFor(row),
        value,
        goldCost: source.tier_costs[index] as number,
        durationMs: source.duration_ms,
        ...effectAndBonus(row),
      };
    }),
  );
}
