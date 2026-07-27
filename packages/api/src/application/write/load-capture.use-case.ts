import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';

import { Capture } from '../../domain/aggregate/capture.aggregate';
import {
  CAPTURE_REPOSITORY,
  type AttributedCombatEventType,
  type CaptureRepository,
} from '../../domain/repository/capture.repository';
import { CHARACTER_DAO, type CharacterDao } from '../dao/character.dao';
import { CAPTURE_STORAGE, type CaptureStorage } from '../storage/capture.storage';
import { USERSCRIPT_V1_2_0, USERSCRIPT_V1_3_0, V1_2_0_FX_SUBTYPES } from './capture-frame.type';
import { parseFrame, readFxSubtype, readJoined, readWaveLogParams } from './capture-frame.util';
import {
  readCombatlogEntries,
  toCombatEvent,
  type CombatlogEntryType,
} from './combatlog-frame.util';
import { WaveSegmentation } from './wave-segmentation.util';

export interface LoadCaptureResultType {
  captureId: number;
  waveCount: number;
  combatEventCount: number;
  /** Lines that were not usable JSON — a truncated tail is normal, a large count is not. */
  skippedLines: number;
  /** Entries that resolved to no wave or no character. Counted, never silently dropped. */
  droppedEvents: number;
  /** True when the file had already been loaded and nothing was written. */
  alreadyLoaded: boolean;
}

interface ParsedCaptureType {
  capture: Capture;
  entries: CombatlogEntryType[];
  skippedLines: number;
}

const DROPPED_FX_SUBTYPES = new Set<string>(V1_2_0_FX_SUBTYPES);

/**
 * `capture:load` — streams an NDJSON capture into `capture`, `wave` and `combat_event`.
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
    @Inject(CHARACTER_DAO) private readonly characters: CharacterDao,
  ) {}

  async execute(sourcePath: string): Promise<LoadCaptureResultType> {
    const stored = await this.storage.store(sourcePath);
    const existingId = await this.repository.findIdBySha256(stored.sha256);

    if (existingId !== undefined) {
      this.logger.log('Capture already loaded, nothing to do', {
        captureId: existingId,
        sha256: stored.sha256,
      });

      return {
        captureId: existingId,
        waveCount: 0,
        combatEventCount: 0,
        skippedLines: 0,
        droppedEvents: 0,
        alreadyLoaded: true,
      };
    }

    const parsed = await this.parse(stored.sha256, stored.path);
    const { captureId, waveCount } = await this.repository.save(parsed.capture);

    const { attributed, droppedEvents } = await this.attribute(parsed);
    const combatEventCount = await this.repository.saveCombatEvents(captureId, attributed);

    this.logger.log('Capture loaded', {
      captureId,
      waveCount,
      combatEventCount,
      droppedEvents,
      skippedLines: parsed.skippedLines,
      huntGameKey: parsed.capture.huntGameKey,
      userscriptVersion: parsed.capture.userscriptVersion,
    });

    return {
      captureId,
      waveCount,
      combatEventCount,
      skippedLines: parsed.skippedLines,
      droppedEvents,
      alreadyLoaded: false,
    };
  }

  /**
   * Attributes every parsed entry to the wave live at its timestamp and to the character of its
   * vocation.
   *
   * Both failures are counted rather than thrown: an entry before the first `log` frame belongs to
   * no wave, and a vocation with no character in the database is reference data being behind, not a
   * corrupt capture. Either way the rest of the file is still worth loading, so the counts are
   * summarised in one line instead of one per row (architecture-api.md — never log inside a loop).
   */
  private async attribute(
    parsed: ParsedCaptureType,
  ): Promise<{ attributed: AttributedCombatEventType[]; droppedEvents: number }> {
    const characterIdByVocation = await this.partyByVocation();
    const waveIndexByWave = new Map(parsed.capture.waves.map((each, index) => [each, index]));

    const unresolvedVocations = new Set<string>();
    let noWave = 0;
    const attributed: AttributedCombatEventType[] = [];

    for (const entry of parsed.entries) {
      const wave = parsed.capture.waveAt(entry.at);

      if (wave === undefined) {
        noWave += 1;
        continue;
      }

      const characterId = characterIdByVocation.get(entry.vocation);

      if (characterId === undefined) {
        unresolvedVocations.add(entry.vocation);
        continue;
      }

      const event = toCombatEvent(entry);

      if (event === undefined) {
        unresolvedVocations.add(entry.vocation);
        continue;
      }

      attributed.push({ event, waveIndex: waveIndexByWave.get(wave) ?? 0, characterId });
    }

    if (noWave > 0) {
      this.logger.warn('Combat entries preceded the first wave announcement and were dropped', {
        count: noWave,
      });
    }

    if (unresolvedVocations.size > 0) {
      this.logger.warn('Combat entries named a vocation with no character and were dropped', {
        vocations: [...unresolvedVocations],
        count: parsed.entries.length - attributed.length - noWave,
      });
    }

    return { attributed, droppedEvents: parsed.entries.length - attributed.length };
  }

  /** A party holds at most one character per vocation, which is what makes `voc` a sufficient id. */
  private async partyByVocation(): Promise<Map<string, number>> {
    const members = await this.characters.listPartyMembers();

    return new Map(members.map((member) => [member.vocation as string, member.characterId]));
  }

  private async parse(sha256: string, path: string): Promise<ParsedCaptureType> {
    const waves = new WaveSegmentation();
    const entries: CombatlogEntryType[] = [];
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

      entries.push(...readCombatlogEntries(frame));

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
      entries,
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
