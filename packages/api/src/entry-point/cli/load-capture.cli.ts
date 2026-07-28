import 'reflect-metadata';

import { isAbsolute, resolve } from 'node:path';

import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';

import { LoadCaptureUseCase } from '../../application/write/load-capture.use-case';
import type { EnvironmentConfig } from '../../config/environment.config';
import { AppModule } from '../../config/modules/app.module';
import type { AppDatabase } from '../../config/modules/database.module';
import { DATABASE, withTransaction } from '../../config/modules/database.module';

/**
 * `capture:load <file.ndjson>` — streams a capture into `capture` + `wave`.
 *
 * A CLI rather than an HTTP upload: a 37 MB body through Fastify on Lambda is the wrong shape, and
 * the loader is a local operator task, not something the app exposes.
 *
 * A bare filename is resolved against `CAPTURE_SOURCE_ROOT` — the folder `sink.py` records into —
 * so the everyday call is `capture:load 2026-07-25T00-43-35-484Z.ndjson`. An absolute path is
 * taken as given, so a capture from anywhere else still loads.
 */
export async function loadCapture(sourcePath: string | undefined): Promise<void> {
  const logger = new Logger('LoadCapture');

  if (sourcePath === undefined || sourcePath.length === 0) {
    throw new Error('usage: capture:load <file.ndjson | /absolute/path.ndjson>');
  }

  const context = await NestFactory.createApplicationContext(AppModule, { bufferLogs: false });

  try {
    const config = context.get<ConfigService<EnvironmentConfig, true>>(ConfigService);
    const resolvedPath = isAbsolute(sourcePath)
      ? sourcePath
      : resolve(config.get('CAPTURE_SOURCE_ROOT', { infer: true }), sourcePath);

    // Logged before the work starts: a wrong filename is the likeliest failure here, and the
    // resolved path is what makes that obvious rather than a bare "failed to store" further down.
    logger.log('Loading capture', { sourcePath: resolvedPath });

    const useCase = context.get(LoadCaptureUseCase);
    // No request, so no interceptor: the CLI opens the transaction itself. Forgetting this is
    // autocommit per statement (architecture-api.md, Transactions).
    const result = await withTransaction(
      context.get<AppDatabase>(DATABASE),
      async () => await useCase.execute(resolvedPath),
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
