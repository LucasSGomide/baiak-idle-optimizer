import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import {
  ATTACK_RECONCILIATION_DAO,
  type AttackReconciliationDao,
} from '../../application/dao/attack-reconciliation.dao';
import { AppModule } from '../../config/modules/app.module';
import { summariseReconciliation } from './attack-reconciliation-summary.util';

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

    for (const summary of summariseReconciliation(rows)) {
      logger.log('Attack reconciliation', summary);
    }

    if (rows.length === 0) {
      logger.warn('No ticks and no damage for those captures', { captureIds });
    }
  } finally {
    await context.close();
  }
}

if (require.main === module) {
  const captureIds = process.argv.slice(2).map(Number).filter(Number.isInteger);

  reconcileAttackTicks(captureIds).catch((error: unknown) => {
    new Logger('ReconcileAttackTicks').error('Attack reconciliation failed', { error });
    process.exitCode = 1;
  });
}
