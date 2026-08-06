import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import {
  CRIT_MULTIPLIER_DAO,
  type CritMultiplierDao,
  type CritMultiplierRowReadModel,
} from '../../application/dao/crit-multiplier.dao';
import { AppModule } from '../../config/modules/app.module';

/**
 * `crit:multiplier` — roadmap 38 gap B, re-runnable.
 *
 * Prints the crit multiplier per character and element, then the same measure split by foe. The
 * second half is the one that matters: a multiplier that comes from a stat is constant across
 * targets, and this one is not.
 *
 * Usage: `pnpm --filter api crit:multiplier` for every capture, or with capture ids to narrow it to
 * one experiment's runs.
 */
export async function measureCritMultiplier(captureIds: number[]): Promise<void> {
  const logger = new Logger('MeasureCritMultiplier');
  const context = await NestFactory.createApplicationContext(AppModule, { bufferLogs: false });

  try {
    const dao = context.get<CritMultiplierDao>(CRIT_MULTIPLIER_DAO);

    for (const row of ranked(await dao.listCritMultipliers(captureIds))) {
      logger.log('Crit multiplier', row);
    }

    for (const row of ranked(await dao.listCritMultipliersByFoe(captureIds))) {
      logger.log('Crit multiplier by foe', row);
    }
  } finally {
    await context.close();
  }
}

/**
 * Drops the groups too small to say anything — a handful of crits out of a heavy-tailed
 * distribution produces a "multiplier" that is noise wearing three decimal places.
 */
const MINIMUM_CRIT_HITS = 20;

function ranked(rows: CritMultiplierRowReadModel[]) {
  return rows
    .filter((row) => row.critHits >= MINIMUM_CRIT_HITS && row.multiplier !== null)
    .sort((a, b) => (b.multiplier ?? 0) - (a.multiplier ?? 0))
    .map((row) => ({
      character: row.characterName,
      vocation: row.vocation,
      element: row.element,
      ...(row.foeName === undefined ? {} : { foe: row.foeName }),
      critHits: row.critHits,
      critMean: row.critMean,
      nonCritMean: row.nonCritMean,
      multiplier: row.multiplier,
    }));
}

if (require.main === module) {
  const captureIds = process.argv.slice(2).map(Number).filter(Number.isInteger);

  measureCritMultiplier(captureIds).catch((error: unknown) => {
    new Logger('MeasureCritMultiplier').error('Crit multiplier measurement failed', { error });
    process.exitCode = 1;
  });
}
