import type { AttackReconciliationRowReadModel } from '../../application/dao/attack-reconciliation.dao';

/**
 * `attack:reconcile`'s per-capture, per-character roll-up.
 *
 * The DAO's grain is the wave on purpose — a ratio that holds per wave is a mechanic, and one that
 * only holds pooled is an artefact of how the waves were mixed. The pooling lives here rather than
 * in the CLI so it can be read against a fixed set of rows, with no Nest context and no database.
 */
export interface ReconciliationSummaryType {
  captureId: number;
  character: string;
  vocation: string;
  ticks: number;
  meanIntervalMs: number | null;
  /** Share of attacks whose own interval held no damage — the "the extra attacks miss" arm. */
  emptyTickShare: number;
  dealt: number;
  /** Share of damage no attack accounts for — what a second, unrecorded damage source looks like. */
  unmatchedShare: number;
  /** Damage per attack. It is this, not the attack rate, that has to move for the stat to pay. */
  amountPerTick: number | null;
  /**
   * The same, counting only hits attributed to the basic attack.
   *
   * `wiki/01-tiers-raridade.md:160` says attack speed scales the basic hit alone, and the paladin
   * fires ~118 attack spells a run on fixed cooldowns identical across both arms — so the pooled
   * figure above is diluted by damage the stat cannot touch. This is the number that has to move.
   */
  amountPerBasicTick: number | null;
  /** Matched damage by source, as shares. Unattributed is its own share, never folded into basic. */
  sourceShares: SourceSharesType;
  /**
   * Median gap between basic hits, weighted by basic hits across the groups pooled here.
   *
   * A weighted mean of medians, which is a fudge on a hunt and exact on a boss run: a boss capture
   * carries one synthetic phase, so there is exactly one group per character and no pooling
   * happens at all. Read it against `meanIntervalMs` — the two disagreeing means `source_kind` and
   * `attack_tick` are not describing the same swings.
   */
  basicGapMedianMs: number | null;
}

export interface SourceSharesType {
  basic: number;
  spell: number;
  weaponElement: number;
  unattributed: number;
}

/**
 * All four shares against the same matched total, so they sum to 1 and a capture recorded before
 * the projectile frames existed reads as `unattributed: 1` rather than as an all-zero split that
 * looks like missing data.
 */
function shareOf(amounts: SourceSharesType, matchedAmount: number): SourceSharesType {
  if (matchedAmount === 0) {
    return { basic: 0, spell: 0, weaponElement: 0, unattributed: 0 };
  }

  return {
    basic: amounts.basic / matchedAmount,
    spell: amounts.spell / matchedAmount,
    weaponElement: amounts.weaponElement / matchedAmount,
    unattributed: amounts.unattributed / matchedAmount,
  };
}

export function summariseReconciliation(
  rows: AttackReconciliationRowReadModel[],
): ReconciliationSummaryType[] {
  const byCharacter = new Map<string, AttackReconciliationRowReadModel[]>();

  for (const row of rows) {
    const key = `${row.captureId}:${row.characterId}`;
    byCharacter.set(key, [...(byCharacter.get(key) ?? []), row]);
  }

  return [...byCharacter.values()].map((group) => {
    const total = (pick: (row: AttackReconciliationRowReadModel) => number) =>
      group.reduce((sum, row) => sum + pick(row), 0);

    const ticks = total((row) => row.ticks);
    const dealt = total((row) => row.dealt);
    // Weighted by ticks: a wave with four attacks must not count as much as one with forty.
    const intervalTotal = total((row) => (row.meanIntervalMs ?? 0) * row.ticks);
    const matchedAmount = total((row) => row.matchedAmount);
    const bySource = {
      basic: total((row) => row.matchedAmountBySource.basic),
      spell: total((row) => row.matchedAmountBySource.spell),
      weaponElement: total((row) => row.matchedAmountBySource.weaponElement),
      unattributed: total((row) => row.matchedAmountBySource.unattributed),
    };
    // Only the groups that produced a median carry weight; one with a single basic hit has no
    // period and must not be counted as a zero.
    const timed = group.filter((row) => row.basicGapMedianMs !== null);
    const basicHitsTimed = timed.reduce((sum, row) => sum + row.basicHits, 0);
    const gapTotal = timed.reduce(
      (sum, row) => sum + (row.basicGapMedianMs ?? 0) * row.basicHits,
      0,
    );

    return {
      captureId: group[0]!.captureId,
      character: group[0]!.characterName,
      vocation: group[0]!.vocation,
      ticks,
      meanIntervalMs: ticks === 0 ? null : intervalTotal / ticks,
      emptyTickShare: ticks === 0 ? 0 : total((row) => row.emptyTicks) / ticks,
      dealt,
      unmatchedShare: dealt === 0 ? 0 : total((row) => row.unmatched) / dealt,
      amountPerTick: ticks === 0 ? null : matchedAmount / ticks,
      amountPerBasicTick: ticks === 0 ? null : bySource.basic / ticks,
      sourceShares: shareOf(bySource, matchedAmount),
      basicGapMedianMs: basicHitsTimed === 0 ? null : gapTotal / basicHitsTimed,
    };
  });
}
