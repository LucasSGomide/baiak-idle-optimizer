import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import {
  ATTACK_RECONCILIATION_DAO,
  type AttackReconciliationDao,
  type AttackReconciliationRowReadModel,
} from '../../application/dao/attack-reconciliation.dao';
import { AppModule } from '../../config/modules/app.module';

/**
 * `attack:reconcile` — roadmap 38 gap A, re-runnable.
 *
 * Prints, per capture and character, how many auto-attacks the game reported against how much
 * damage the combat log accounts for. The gap A question is whether the attack rate and the damage
 * rate move together: `attacksPerDealt` staying flat across an A/B pair while `amountPerTick` falls
 * says the attacks are recorded and the damage genuinely does not follow.
 *
 * Rolls the DAO's per-wave grain up to the capture — the wave grain exists so the ratio can be
 * checked for wave-mix artefacts, and this summary is what gets read in practice.
 *
 * Usage: `pnpm --filter api attack:reconcile 30 31 32 33 34 35 36`
 */
export async function reconcileAttackTicks(captureIds: number[]): Promise<void> {
  const logger = new Logger('ReconcileAttackTicks');

  if (captureIds.length === 0) {
    logger.error('Nothing to reconcile — pass the capture ids to compare', { captureIds });
    process.exitCode = 2;
    return;
  }

  const context = await NestFactory.createApplicationContext(AppModule, { bufferLogs: false });

  try {
    const dao = context.get<AttackReconciliationDao>(ATTACK_RECONCILIATION_DAO);
    const rows = await dao.listReconciliation(captureIds);

    for (const summary of summarise(rows)) {
      logger.log('Attack reconciliation', summary);
    }

    if (rows.length === 0) {
      logger.warn('No ticks and no damage for those captures', { captureIds });
    }
  } finally {
    await context.close();
  }
}

interface ReconciliationSummaryType {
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
}

function summarise(rows: AttackReconciliationRowReadModel[]): ReconciliationSummaryType[] {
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

    return {
      captureId: group[0]!.captureId,
      character: group[0]!.characterName,
      vocation: group[0]!.vocation,
      ticks,
      meanIntervalMs: ticks === 0 ? null : intervalTotal / ticks,
      emptyTickShare: ticks === 0 ? 0 : total((row) => row.emptyTicks) / ticks,
      dealt,
      unmatchedShare: dealt === 0 ? 0 : total((row) => row.unmatched) / dealt,
      amountPerTick: ticks === 0 ? null : total((row) => row.matchedAmount) / ticks,
    };
  });
}

if (require.main === module) {
  const captureIds = process.argv.slice(2).map(Number).filter(Number.isInteger);

  reconcileAttackTicks(captureIds).catch((error: unknown) => {
    new Logger('ReconcileAttackTicks').error('Attack reconciliation failed', { error });
    process.exitCode = 1;
  });
}
