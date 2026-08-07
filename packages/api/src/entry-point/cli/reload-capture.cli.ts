import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { ReloadCaptureUseCase } from '../../application/write/reload-capture.use-case';
import { AppModule } from '../../config/modules/app.module';

/**
 * `capture:reload` — re-derives one loaded capture from the file it was loaded from.
 *
 * For when the loader's verdict about a file changes and the file is still there. Captures 68–71
 * were loaded before a standalone boss run had anywhere to put its combat, and every hit on the
 * boss was dropped (roadmap 50).
 *
 * **It takes exactly one capture id, and there is no folder form.** `.captures/` is
 * content-addressed and still holds files whose capture was deleted, so a pass over the folder
 * would resurrect them — unnamed, because a capture's name is supplied at load time and stored
 * nowhere else (CLAUDE.md). The absence of that argument is the safeguard.
 *
 * Take a `make db-dump` first. It rewrites every derived row of the capture.
 *
 * Usage: `pnpm --filter api capture:reload 68`
 */
export async function reloadCapture(captureIds: number[]): Promise<void> {
  const logger = new Logger('ReloadCapture');
  const [captureId] = captureIds;

  if (captureId === undefined || captureIds.length !== 1) {
    logger.error('Pass exactly one capture id — this command re-loads one capture, never a set', {
      given: captureIds.length,
    });
    process.exitCode = 2;
    return;
  }

  const context = await NestFactory.createApplicationContext(AppModule, { bufferLogs: false });

  try {
    const useCase = context.get(ReloadCaptureUseCase);

    logger.log('Re-loading capture', { captureId });
    await useCase.execute(captureId);
  } finally {
    await context.close();
  }
}

if (require.main === module) {
  const captureIds = process.argv.slice(2).map(Number).filter(Number.isInteger);

  reloadCapture(captureIds).catch((error: unknown) => {
    new Logger('ReloadCapture').error('Capture re-load failed', { error });
    process.exitCode = 1;
  });
}
