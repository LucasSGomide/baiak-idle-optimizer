import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { LoadCaptureUseCase } from '../../application/write/load-capture.use-case';
import { AppModule } from '../../config/modules/app.module';
import type { AppDatabase } from '../../config/modules/database.module';
import { DATABASE, withTransaction } from '../../config/modules/database.module';

/**
 * `capture:load <file.ndjson>` — streams a capture into `capture` + `wave`.
 *
 * A CLI rather than an HTTP upload: a 37 MB body through Fastify on Lambda is the wrong shape, and
 * the loader is a local operator task, not something the app exposes.
 */
export async function loadCapture(sourcePath: string | undefined): Promise<void> {
  const logger = new Logger('LoadCapture');

  if (sourcePath === undefined || sourcePath.length === 0) {
    throw new Error('usage: capture:load <file.ndjson>');
  }

  const context = await NestFactory.createApplicationContext(AppModule, { bufferLogs: false });

  try {
    const useCase = context.get(LoadCaptureUseCase);
    // No request, so no interceptor: the CLI opens the transaction itself. Forgetting this is
    // autocommit per statement (architecture-api.md, Transactions).
    const result = await withTransaction(
      context.get<AppDatabase>(DATABASE),
      async () => await useCase.execute(sourcePath),
    );

    logger.log(result.alreadyLoaded ? 'Capture already loaded' : 'Capture load finished', {
      captureId: result.captureId,
      waveCount: result.waveCount,
      combatEventCount: result.combatEventCount,
      droppedEvents: result.droppedEvents,
      skippedLines: result.skippedLines,
    });
  } finally {
    await context.close();
  }
}

if (require.main === module) {
  loadCapture(process.argv[2]).catch((error: unknown) => {
    new Logger('LoadCapture').error('Capture load failed', { error });
    process.exitCode = 1;
  });
}
