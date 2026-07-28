import 'reflect-metadata';

import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';

import { GetCaptureReportUseCase } from '../../application/read/get-capture-report.use-case';
import type { EnvironmentConfig } from '../../config/environment.config';
import { AppModule } from '../../config/modules/app.module';
import { toMeasurementMarkdown } from './capture-report-markdown.util';

/**
 * `capture:report <captureId> [label]` — renders a loaded capture as markdown into
 * `measurements/`.
 *
 * The replacement for `report.py --measurement`. `measurements/` stays the human-readable record
 * of what was measured and when; this generates it rather than replacing it, which is why the
 * command **appends a new file and never rewrites or deletes one**. A collision is an error with
 * an instruction, not an overwrite — the same rule the Python script enforced with `--force`.
 */

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-|-$/g, '');
}

/** `{date}-{hunt}[-{label}].md`, dated and named from the capture itself rather than from today. */
export function measurementFileName(
  startedAt: Date,
  huntName: string | null,
  label: string | undefined,
): string {
  const parts = [
    startedAt.toISOString().split('T')[0] as string,
    slugify(huntName ?? 'unknown-hunt'),
    ...(label === undefined || label.length === 0 ? [] : [slugify(label)]),
  ];

  return `${parts.join('-')}.md`;
}

export async function captureReport(
  rawCaptureId: string | undefined,
  label: string | undefined,
): Promise<void> {
  const logger = new Logger('CaptureReport');
  const captureId = Number(rawCaptureId);

  if (!Number.isInteger(captureId) || captureId <= 0) {
    throw new Error('usage: capture:report <captureId> [label]');
  }

  const context = await NestFactory.createApplicationContext(AppModule, { bufferLogs: false });

  try {
    const report = await context.get(GetCaptureReportUseCase).execute(captureId);
    const root = context
      .get(ConfigService<EnvironmentConfig, true>)
      .get('MEASUREMENTS_ROOT', { infer: true });
    const target = join(root, measurementFileName(report.startedAt, report.huntName, label));

    if (existsSync(target)) {
      throw new Error(
        `${target} already exists. Pass a label to name this one — measurements are appended to, never rewritten.`,
      );
    }

    await mkdir(root, { recursive: true });
    await writeFile(target, toMeasurementMarkdown(report), 'utf8');

    logger.log('Measurement written', { captureId, path: target });
  } finally {
    await context.close();
  }
}

if (require.main === module) {
  captureReport(process.argv[2], process.argv[3]).catch((error: unknown) => {
    new Logger('CaptureReport').error('Capture report failed', { error });
    process.exitCode = 1;
  });
}
