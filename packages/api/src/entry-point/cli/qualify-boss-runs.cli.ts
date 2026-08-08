import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { QualifyBossRunsUseCase } from '../../application/read/qualify-boss-runs.use-case';
import { AppModule } from '../../config/modules/app.module';
import {
  BOSS_SEGMENT_FLOOR_SECONDS,
  BOSS_TANKING_SHARE_FLOOR,
} from '../../domain/value-object/boss-run-qualification.vo';

/**
 * `boss:qualify` — roadmap 49 task 01.
 *
 * Says which boss runs may be pooled into an arm, and why the rest may not, **before** any damage
 * number is read. `stat-weights.md` §*Disqualifying runs* is explicit that the analysis window must
 * be fixed in advance: at 3–4 runs a side, dropping the first 30 seconds of one experiment flipped
 * its result from −0.9% to +3.4%, and both readings were null.
 *
 * Every capture asked about is printed, disqualified ones included, so the exclusion is a line in
 * the run log rather than a run that quietly never appears.
 *
 * Usage: `pnpm --filter api boss:qualify 68 69 70 71`
 */
export async function qualifyBossRuns(captureIds: number[]): Promise<void> {
  const logger = new Logger('QualifyBossRuns');

  if (captureIds.length === 0) {
    logger.error('Nothing to qualify — pass the capture ids to judge', { captureIds });
    process.exitCode = 2;
    return;
  }

  const context = await NestFactory.createApplicationContext(AppModule, { bufferLogs: false });

  try {
    const useCase = context.get(QualifyBossRunsUseCase);
    const qualifications = await useCase.execute(captureIds);

    logger.log('Pre-registered thresholds', {
      segmentFloorSeconds: BOSS_SEGMENT_FLOOR_SECONDS,
      tankingShareFloor: BOSS_TANKING_SHARE_FLOOR,
    });

    for (const qualification of qualifications) {
      logger.log(qualification.isQualified ? 'Qualified' : 'Disqualified', {
        captureId: qualification.captureId,
        segmentSeconds: qualification.segmentSeconds,
        discardedShare: qualification.discardedShare,
        tankingShare: qualification.tankingShare,
        emptyTickShare: qualification.emptyTickShare,
        ticks: qualification.ticks,
        dealtEvents: qualification.dealtEvents,
        reasons: qualification.reasons,
      });
    }

    // Named rather than counted: an id that silently produced no verdict is a capture the operator
    // believes is loaded and is not.
    const missing = captureIds.filter(
      (captureId) => !qualifications.some((each) => each.captureId === captureId),
    );

    if (missing.length > 0) {
      logger.warn('No capture carries these ids, so they were not judged', { missing });
    }

    logger.log('Qualification summary', {
      qualified: qualifications.filter((each) => each.isQualified).map((each) => each.captureId),
      disqualified: qualifications
        .filter((each) => !each.isQualified)
        .map((each) => each.captureId),
    });
  } finally {
    await context.close();
  }
}

if (require.main === module) {
  const captureIds = process.argv.slice(2).map(Number).filter(Number.isInteger);

  qualifyBossRuns(captureIds).catch((error: unknown) => {
    new Logger('QualifyBossRuns').error('Boss run qualification failed', { error });
    process.exitCode = 1;
  });
}
