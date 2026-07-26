import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { resolveGameSnapshot } from '../../config/database/seeders/game-snapshot.seeder';
import { loadReferenceSources } from '../../config/database/seeders/reference-source.loader';
import { runSeeders, seederNames } from '../../config/database/seeders/static-data.seeder';
import { AppModule } from '../../config/modules/app.module';
import { DATABASE, type AppDatabase } from '../../config/modules/database.module';

/**
 * `db:seed:reference` — loads the committed reference data into the database. Idempotent and safe to
 * re-run after every game deploy: reference rows are upserted on their natural game key, and an
 * unchanged bundle reuses its existing `game_snapshot` row instead of inserting a second one.
 *
 * Booted through `createApplicationContext` (no HTTP server) so the database URL still comes from
 * the validated config module rather than `process.env` (gotcha #6).
 */
export async function seedReference(): Promise<void> {
  const logger = new Logger('SeedReference');
  const context = await NestFactory.createApplicationContext(AppModule, { bufferLogs: false });

  try {
    const db = context.get<AppDatabase>(DATABASE);
    const sources = loadReferenceSources();
    const { snapshotId, reused } = await resolveGameSnapshot(db, sources);

    await runSeeders({ db, sources, snapshotId });

    logger.log('Reference data seeded', { snapshotId, reused, seeders: seederNames() });
  } finally {
    await context.close();
  }
}

if (require.main === module) {
  seedReference().catch((error: unknown) => {
    new Logger('SeedReference').error('Reference seeding failed', { error });
    process.exitCode = 1;
  });
}
