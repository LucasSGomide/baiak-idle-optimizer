import { vocationFromCodeLetter } from '../../../../domain/value-object/vocation.enum';
import type { VOCATION_VALUES } from '../../schemas/enums.schema';
import type { SourceTalentNode } from '../reference-source.type';

/**
 * Turns a parsed `nodes.json` entry into the plain values the seeder inserts. Pure, imports no
 * table schema (gotcha #3).
 *
 * `nodes.json` keys its trees `K P S D M`, and the schema deliberately knows nothing about that
 * encoding. The letter map itself lives in `domain/value-object/vocation.enum.ts` because the build
 * code uses the same letters — one map, so ingest and the code format cannot disagree.
 */

export type NodeVocation = (typeof VOCATION_VALUES)[number];

export function vocationForLetter(letter: string): NodeVocation {
  return vocationFromCodeLetter(letter) as NodeVocation;
}

export interface TalentNodeEffectValues {
  /** The source key verbatim — `absorb_all` stays one key, never seven per-element rows. */
  effectKey: string;
  value: number;
  /** Whether the value multiplies by rank (smalls) or applies once (notables). */
  isPerRank: boolean;
}

export interface TalentNodeValues {
  gameKey: string;
  vocation: NodeVocation;
  name: string;
  tier: number;
  col: number;
  kind: string;
  cost: number;
  maxRank: number;
  /** Sibling node game keys, stored as text rather than FKs. */
  requires: string[];
  description: string | null;
  special: unknown;
  effects: TalentNodeEffectValues[];
}

export function toTalentNodeValues(
  vocationLetter: string,
  gameKey: string,
  source: SourceTalentNode,
): TalentNodeValues {
  const isPerRank = source.kind === 'small';

  return {
    gameKey,
    vocation: vocationForLetter(vocationLetter),
    name: source.name,
    tier: source.tier,
    col: source.col,
    kind: source.kind,
    cost: source.cost,
    maxRank: source.max,
    requires: source.req ?? [],
    description: source.desc ?? null,
    special: source.special ?? null,
    effects: Object.entries(source.per_rank ?? {}).map(([effectKey, value]) => ({
      effectKey,
      value,
      isPerRank,
    })),
  };
}
