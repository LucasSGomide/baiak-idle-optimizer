import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';

import {
  CAPTURE_REPOSITORY,
  type CaptureRepository,
} from '../../domain/repository/capture.repository';
import { CAPTURE_DAO, type CaptureDao } from '../dao/capture.dao';
import { CHARACTER_DAO, type CharacterDao } from '../dao/character.dao';
import { MISSILE_ABILITY_DAO, type MissileAbilityDao } from '../dao/missile-ability.dao';
import { CAPTURE_PORT, type CapturePort } from '../port/capture.port';
import { attributeCapture } from './capture-attribution.util';
import { captureRowCounts } from './capture-row-counts.util';
import { readCapture } from './capture-frame.mapper';

export interface ReloadCaptureResultType {
  captureId: number;
  waveCount: number;
  combatEventCount: number;
  castCount: number;
  attackTickCount: number;
  yieldCount: number;
  levelupCount: number;
  memberCount: number;
  skippedLines: number;
  droppedEvents: number;
}

/**
 * Re-derives one already-loaded capture from the file it was loaded from, replacing every row the
 * loader computes and keeping the capture's identity.
 *
 * It exists because the loader's verdict about a file can change and the file is still there:
 * captures 68–71 were loaded before a boss run had anywhere to put its combat, and 4,515 hits on
 * the boss were dropped. `.captures/` still holds the bytes; nothing could re-read them.
 *
 * **One capture id, never a folder.** `.captures/` is content-addressed and keeps files whose
 * capture was deleted, so a bulk pass over the folder would resurrect deleted captures — and
 * capture names are supplied at load time and stored nowhere else, so the resurrected rows would
 * come back unnamed (CLAUDE.md). That is a property of this command's shape, not a warning in its
 * help text: there is no folder argument to pass.
 *
 * The snapshot links are **not** recomputed. They point at point-in-time pulls from the game API
 * that nothing can retake, the file's window has not moved, and re-deciding them would put the one
 * irreplaceable thing on this path at risk to gain nothing.
 */
@Injectable()
export class ReloadCaptureUseCase {
  private readonly logger = new Logger(ReloadCaptureUseCase.name);

  constructor(
    @Inject(CAPTURE_PORT) private readonly storage: CapturePort,
    @Inject(CAPTURE_REPOSITORY) private readonly repository: CaptureRepository,
    @Inject(CAPTURE_DAO) private readonly captures: CaptureDao,
    @Inject(CHARACTER_DAO) private readonly characters: CharacterDao,
    @Inject(MISSILE_ABILITY_DAO) private readonly missileAbilities: MissileAbilityDao,
  ) {}

  async execute(captureId: number): Promise<ReloadCaptureResultType> {
    const identity = await this.captures.findIdentity(captureId);

    if (identity === undefined) {
      throw new NotFoundException(`No capture with id ${captureId}`);
    }

    const existing = await this.repository.findBySha256(identity.fileSha256);

    if (existing === undefined) {
      throw new NotFoundException(`No capture with id ${captureId}`);
    }

    // Reading the file is the first thing that can fail, and it happens before a single row is
    // touched: a capture whose bytes are gone from `.captures/` keeps everything it already has.
    const readings = await this.read(identity.fileSha256, existing.filePath);
    const party = await this.characters.listPartyMembers();
    const { report, attributedSources } = attributeCapture(
      readings,
      party,
      await this.missileAbilities.listAll(),
    );

    const saved = await this.repository.reload(readings.capture);

    if (saved === undefined) {
      throw new NotFoundException(`No capture with id ${captureId}`);
    }

    const counts = captureRowCounts(saved);

    this.logger.log('Capture re-loaded', {
      captureId: saved.id,
      ...counts,
      kind: readings.capture.kind,
      bosses: readings.bossNames,
      droppedEvents: report.droppedEvents,
      attributedSources,
      noWave: report.noWave,
      skippedLines: readings.skippedLines,
    });

    return {
      // The row this re-derived is the one the caller named; `saved.id` agrees, and is optional
      // only because a capture that has never been stored has no id at all.
      captureId,
      ...counts,
      skippedLines: readings.skippedLines,
      droppedEvents: report.droppedEvents,
    };
  }

  /**
   * The stored file, or a 404 naming it. `readLines` resolves the path from the sha256 — the same
   * content-addressed location `capture.file_path` records — so a missing file surfaces as a read
   * error on the first line, and the operator needs to be told which file rather than shown an
   * ENOENT.
   */
  private async read(sha256: string, filePath: string) {
    try {
      return await readCapture(this.storage.readLines(sha256), {
        sha256,
        filePath,
        // Preserved by the repository, which never writes the name column on a re-load. Passed as
        // undefined rather than re-read, so nothing here can overwrite it with a stale value.
        name: undefined,
      });
    } catch (error) {
      if (isMissingFile(error)) {
        this.logger.error('The capture file is gone — nothing was changed', { sha256, filePath });

        throw new NotFoundException(`Capture file is missing from storage: ${filePath}`);
      }

      throw error;
    }
  }
}

/**
 * A Node `ENOENT`, matched on shape rather than with `instanceof Error`: the error is raised by the
 * fs stream inside Node core, and under Jest's per-file realm that check is false for it.
 */
function isMissingFile(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'ENOENT'
  );
}
