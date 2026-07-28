import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { SnapshotCharactersUseCase } from '../../application/write/snapshot-characters.use-case';
import { AppModule } from '../../config/modules/app.module';
import type { AppDatabase } from '../../config/modules/database.module';
import { DATABASE, withTransaction } from '../../config/modules/database.module';

/**
 * `character:snapshot` — captures every character from the game API into immutable snapshots.
 * A thin shell over `SnapshotCharactersUseCase`: roadmap 04's capture hooks invoke the same use
 * case, so nothing may live here that they would miss.
 *
 * Booted through `createApplicationContext` (no HTTP server) so the database URL and `BAIAK_TOKEN`
 * come from the validated config module rather than `process.env` (gotcha #6).
 */
export async function snapshotCharacters(): Promise<void> {
  const logger = new Logger('SnapshotCharacters');
  const context = await NestFactory.createApplicationContext(AppModule, { bufferLogs: false });

  try {
    const useCase = context.get(SnapshotCharactersUseCase);
    // No request, so no interceptor — see load-capture.cli.ts.
    const { seen, inserted, deduplicated } = await withTransaction(
      context.get<AppDatabase>(DATABASE),
      async () => await useCase.execute(),
    );

    logger.log('Character snapshot run finished', { seen, inserted, deduplicated });
  } finally {
    await context.close();
  }
}

if (require.main === module) {
  snapshotCharacters().catch((error: unknown) => {
    new Logger('SnapshotCharacters').error('Character snapshot run failed', { error });
    process.exitCode = 1;
  });
}
