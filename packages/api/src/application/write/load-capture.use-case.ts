import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';

import { Capture } from '../../domain/aggregate/capture.aggregate';
import {
  CAPTURE_REPOSITORY,
  type CaptureRepository,
} from '../../domain/repository/capture.repository';
import { CAPTURE_STORAGE, type CaptureStorage } from '../storage/capture.storage';
import { USERSCRIPT_V1_2_0, USERSCRIPT_V1_3_0, V1_2_0_FX_SUBTYPES } from './capture-frame.type';
import { parseFrame, readFxSubtype, readJoined, readWaveLogParams } from './capture-frame.util';
import { WaveSegmentation } from './wave-segmentation.util';

export interface LoadCaptureResultType {
  captureId: number;
  waveCount: number;
  /** Lines that were not usable JSON — a truncated tail is normal, a large count is not. */
  skippedLines: number;
  /** True when the file had already been loaded and nothing was written. */
  alreadyLoaded: boolean;
}

const DROPPED_FX_SUBTYPES = new Set<string>(V1_2_0_FX_SUBTYPES);

/**
 * `capture:load` — streams an NDJSON capture into `capture` + `wave`.
 *
 * The file is stored first so its sha256 is known before anything is parsed: the hash is the
 * capture's natural key, so a re-load short-circuits before spending a pass over 37 MB.
 */
@Injectable()
export class LoadCaptureUseCase {
  private readonly logger = new Logger(LoadCaptureUseCase.name);

  constructor(
    @Inject(CAPTURE_STORAGE) private readonly storage: CaptureStorage,
    @Inject(CAPTURE_REPOSITORY) private readonly repository: CaptureRepository,
  ) {}

  async execute(sourcePath: string): Promise<LoadCaptureResultType> {
    const stored = await this.storage.store(sourcePath);
    const existingId = await this.repository.findIdBySha256(stored.sha256);

    if (existingId !== undefined) {
      this.logger.log('Capture already loaded, nothing to do', {
        captureId: existingId,
        sha256: stored.sha256,
      });

      return { captureId: existingId, waveCount: 0, skippedLines: 0, alreadyLoaded: true };
    }

    const capture = await this.parse(stored.sha256, stored.path);
    const { captureId, waveCount } = await this.repository.save(capture.capture);

    this.logger.log('Capture loaded', {
      captureId,
      waveCount,
      skippedLines: capture.skippedLines,
      huntGameKey: capture.capture.huntGameKey,
      userscriptVersion: capture.capture.userscriptVersion,
    });

    return { captureId, waveCount, skippedLines: capture.skippedLines, alreadyLoaded: false };
  }

  private async parse(
    sha256: string,
    path: string,
  ): Promise<{ capture: Capture; skippedLines: number }> {
    const waves = new WaveSegmentation();
    let skippedLines = 0;
    let firstAt: number | undefined;
    let lastAt: number | undefined;
    let huntGameKey: string | undefined;
    let sawDroppedFx = false;
    let sawAnyFx = false;

    for await (const line of this.storage.readLines(sha256)) {
      const frame = parseFrame(line);

      if (frame === undefined) {
        if (line.trim().length > 0) skippedLines += 1;
        continue;
      }

      firstAt ??= frame.t;
      lastAt = frame.t;

      const waveParams = readWaveLogParams(frame);
      if (waveParams !== undefined) waves.add(waveParams, frame.t);

      huntGameKey ??= readJoined(frame)?.huntId;

      const fxSubtype = readFxSubtype(frame);
      if (fxSubtype !== undefined) {
        sawAnyFx = true;
        if (DROPPED_FX_SUBTYPES.has(fxSubtype)) sawDroppedFx = true;
      }
    }

    if (firstAt === undefined) {
      throw new BadRequestException('Capture file contains no readable frames');
    }

    if (waves.isEmpty) {
      this.logger.warn('Capture announced no waves — nothing can be attributed to a wave', {
        sha256,
      });
    }

    return {
      capture: Capture.create({
        fileSha256: sha256,
        filePath: path,
        userscriptVersion: this.inferVersion(sawAnyFx, sawDroppedFx),
        huntGameKey,
        startedAt: new Date(firstAt),
        endedAt: lastAt === undefined ? undefined : new Date(lastAt),
        waves: waves.build(),
      }),
      skippedLines,
    };
  }

  /**
   * The file does not declare its userscript version, so it is inferred from what is present:
   * v1.3.0's `fxDrop` denylist removed `effect`/`projectile`/`hit`/`death`, so seeing any of them
   * dates the capture to v1.2.0. A capture with no `fx` at all is too short to tell.
   */
  private inferVersion(sawAnyFx: boolean, sawDroppedFx: boolean): string | undefined {
    if (sawDroppedFx) return USERSCRIPT_V1_2_0;

    return sawAnyFx ? USERSCRIPT_V1_3_0 : undefined;
  }
}
