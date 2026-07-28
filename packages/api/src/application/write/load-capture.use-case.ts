import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';

import {
  Capture,
  type FxReadingsType,
  type WaveAnnouncementType,
} from '../../domain/aggregate/capture.aggregate';
import { spellGroupFromGameValue, YieldKind } from '../../domain/entity/fx-event.entity';
import { Roster } from '../../domain/entity/roster.entity';
import {
  CAPTURE_REPOSITORY,
  type CaptureRepository,
} from '../../domain/repository/capture.repository';
import type { Vocation } from '../../domain/value-object/vocation.enum';
import { CHARACTER_DAO, type CharacterDao } from '../dao/character.dao';
import { CAPTURE_STORAGE, type CaptureStorage } from '../storage/capture.storage';
import {
  CaptureFrameReader,
  toCombatEvent,
  type CombatlogEntryType,
  type FxCastType,
  type FxHealType,
  type FxLevelupType,
  type LevelupLogType,
} from './capture-frame.reader';
import { SnapshotLinkingService } from './snapshot-linking.service';

export interface LoadCaptureResultType {
  /** The new row's id, or undefined when the file had already been loaded and nothing was written. */
  captureId: number | undefined;
  waveCount: number;
  combatEventCount: number;
  castCount: number;
  attackTickCount: number;
  yieldCount: number;
  levelupCount: number;
  /** Members the roster signals resolved. Fewer than the party size means some fx rows are unowned. */
  memberCount: number;
  /** Lines that were not usable JSON — a truncated tail is normal, a large count is not. */
  skippedLines: number;
  /** Entries that resolved to no wave or no character. Counted, never silently dropped. */
  droppedEvents: number;
  /** True when the file had already been loaded and nothing was written. */
  alreadyLoaded: boolean;
}

const EMPTY_RESULT = {
  waveCount: 0,
  combatEventCount: 0,
  castCount: 0,
  attackTickCount: 0,
  yieldCount: 0,
  levelupCount: 0,
  memberCount: 0,
  skippedLines: 0,
  droppedEvents: 0,
} as const;

/** Everything one pass over the file yielded, before any of it is attributed. */
interface CaptureReadingsType {
  capture: Capture;
  entries: CombatlogEntryType[];
  fx: FxReadingsType;
  /** Kept beside `fx` because the roster votes on them; they are not an attributed event kind. */
  casts: FxCastType[];
  heals: FxHealType[];
  levelups: FxLevelupType[];
  levelupLogs: LevelupLogType[];
  skippedLines: number;
}

/**
 * `capture:load` — streams an NDJSON capture into `capture`, `wave` and `combat_event`.
 *
 * The file is stored first so its sha256 is known before anything is parsed: the hash is the
 * capture's natural key, so a re-load short-circuits before spending a pass over 37 MB.
 *
 * Everything this class does is orchestration. Reading frames belongs to `CaptureFrameReader`,
 * segmentation and attribution to `Capture`, roster voting to `Roster`, and snapshot linking to
 * `SnapshotLinkingService` — which stays a service call rather than a second use case (gotcha #4).
 */
@Injectable()
export class LoadCaptureUseCase {
  private readonly logger = new Logger(LoadCaptureUseCase.name);

  constructor(
    @Inject(CAPTURE_STORAGE) private readonly storage: CaptureStorage,
    @Inject(CAPTURE_REPOSITORY) private readonly repository: CaptureRepository,
    @Inject(CHARACTER_DAO) private readonly characters: CharacterDao,
    // The explicit @Inject keeps the class a value import — `import type` would erase the
    // constructor metadata Nest resolves the dependency from.
    @Inject(SnapshotLinkingService) private readonly linking: SnapshotLinkingService,
  ) {}

  async execute(sourcePath: string): Promise<LoadCaptureResultType> {
    const stored = await this.storage.store(sourcePath);
    const existing = await this.repository.findBySha256(stored.sha256);

    if (existing !== undefined) {
      this.logger.log('Capture already loaded, nothing to do', {
        sha256: stored.sha256,
        startedAt: existing.startedAt,
        waveCount: existing.waves.length,
      });

      return { ...EMPTY_RESULT, captureId: undefined, alreadyLoaded: true };
    }

    const readings = await this.read(stored.sha256, stored.path);
    const party = await this.characters.listPartyMembers();
    const { capture } = readings;

    capture.assignRoster(this.resolveRoster(readings));
    const report = capture.attribute(
      readings.entries.flatMap((entry) => {
        const event = toCombatEvent(entry);

        return event === undefined ? [] : [{ event, targetName: entry.targetName }];
      }),
      {
        vocations: new Set(party.map((member) => member.vocation as Vocation)),
        names: new Set(party.map((member) => member.name)),
      },
    );
    capture.attributeFx(readings.fx);
    capture.assignSnapshotLinks(await this.link(readings));

    this.reportAttribution(report, readings.entries.length);

    return await this.persist(capture, readings, report.droppedEvents);
  }

  /** One pass over the file, turning lines into readings and announcements into waves. */
  private async read(sha256: string, path: string): Promise<CaptureReadingsType> {
    const reader = new CaptureFrameReader();
    const announcements: WaveAnnouncementType[] = [];
    const entries: CombatlogEntryType[] = [];
    const casts: FxCastType[] = [];
    const heals: FxHealType[] = [];
    const levelups: FxLevelupType[] = [];
    const levelupLogs: LevelupLogType[] = [];
    const fx: FxReadingsType = {
      casts: [],
      attacks: [],
      yields: [],
      levelups: [],
      levelupLogs: [],
    };
    let firstAt: number | undefined;
    let lastAt: number | undefined;
    let huntGameKey: string | undefined;

    for await (const line of this.storage.readLines(sha256)) {
      const reading = reader.read(line);

      if (reading === undefined) continue;

      firstAt ??= reading.atMs;
      lastAt = reading.atMs;

      if (reading.wave !== undefined) {
        announcements.push({
          waveNo: reading.wave.w,
          isBoss: reading.wave.isBoss,
          at: new Date(reading.atMs),
        });
      }

      huntGameKey ??= reading.joined?.huntId;
      entries.push(...reading.entries);

      if (reading.levelupLog !== undefined) {
        levelupLogs.push(reading.levelupLog);
        fx.levelupLogs.push({ level: reading.levelupLog.level, at: reading.levelupLog.at });
      }

      if (reading.cast !== undefined) {
        casts.push(reading.cast);
        fx.casts.push({
          memberId: reading.cast.slot,
          words: reading.cast.words,
          cdMs: reading.cast.cdMs,
          gcdMs: reading.cast.gcdMs,
          group: spellGroupFromGameValue(reading.cast.group),
          at: reading.cast.at,
        });
      }

      if (reading.attack !== undefined) fx.attacks.push(reading.attack);
      if (reading.heal !== undefined) heals.push(reading.heal);

      if (reading.levelup !== undefined) {
        levelups.push(reading.levelup);
        fx.levelups.push(reading.levelup);
      }

      if (reading.yielded !== undefined) {
        fx.yields.push({
          kind: reading.yielded.kind === 'xp' ? YieldKind.XP : YieldKind.GOLD,
          amount: reading.yielded.amount,
          at: reading.yielded.at,
        });
      }
    }

    if (firstAt === undefined) {
      throw new BadRequestException('Capture file contains no readable frames');
    }

    if (announcements.length === 0) {
      this.logger.warn('Capture announced no waves — nothing can be attributed to a wave', {
        sha256,
      });
    }

    return {
      capture: Capture.create({
        fileSha256: sha256,
        filePath: path,
        userscriptVersion: reader.userscriptVersion,
        huntGameKey,
        startedAt: new Date(firstAt),
        endedAt: lastAt === undefined ? undefined : new Date(lastAt),
        waves: Capture.segment(announcements),
      }),
      entries,
      fx,
      casts,
      heals,
      levelups,
      levelupLogs,
      skippedLines: reader.skippedLines,
    };
  }

  /**
   * Votes the three roster signals into a party.
   *
   * The wire format calls one index space three things — `slot`, `targetId`, `memberId`. The domain
   * calls it `memberId` throughout, so the rename happens here, at the boundary.
   */
  private resolveRoster(readings: CaptureReadingsType): Roster {
    const roster = Roster.resolve({
      casts: readings.casts.map((cast) => ({ memberId: cast.slot, at: cast.at })),
      actions: readings.entries,
      heals: readings.heals.map((heal) => ({
        memberId: heal.targetId,
        amount: heal.amount,
        at: heal.at,
      })),
      levelups: readings.levelups,
      levelupLogs: readings.levelupLogs,
    });

    for (const disagreement of roster.disagreements) {
      this.logger.warn('Roster signals disagree for a capture member — keeping the strongest', {
        memberId: disagreement.memberId,
        claims: disagreement.claims,
      });
    }

    return roster;
  }

  /** Linking is a service call, not a second use case (non-negotiable 2 / gotcha #4). */
  private async link(readings: CaptureReadingsType) {
    return await this.linking.link({
      startedAt: readings.capture.startedAt,
      endedAt: readings.capture.endedAt,
      levelupAt: readings.levelups.map((each) => each.at),
    });
  }

  /**
   * Both attribution failures are summarised in one line each rather than one per row
   * (architecture-api.md — never log inside a loop).
   */
  private reportAttribution(report: ReturnType<Capture['attribute']>, entryCount: number): void {
    if (report.noWave > 0) {
      this.logger.warn('Combat entries preceded the first wave announcement and were dropped', {
        count: report.noWave,
      });
    }

    if (report.unresolvedVocations.length > 0) {
      this.logger.warn('Combat entries named a vocation with no character and were dropped', {
        vocations: report.unresolvedVocations,
        count: report.droppedEvents - report.noWave,
        entryCount,
      });
    }

    if (report.unresolvedTargets.length > 0) {
      // Not a dropped event: the heal still happened and still counts for its healer. Only
      // `healing_received` loses a beneficiary, so this is a warning, not a rejection.
      this.logger.warn('Heals named a target with no character — healing_received will miss them', {
        targets: report.unresolvedTargets,
      });
    }
  }

  /**
   * One write. Resolving what the aggregate carries onto rows — vocations and member names onto
   * characters, `foeName` onto monsters, waves onto ids — is the repository's job now, so nothing
   * here holds a surrogate key.
   */
  private async persist(
    capture: Capture,
    readings: CaptureReadingsType,
    droppedEvents: number,
  ): Promise<LoadCaptureResultType> {
    const saved = await this.repository.save(capture);
    const links = capture.snapshotLinks;

    this.logger.log('Capture loaded', {
      ...saved,
      isHeterogeneous: links?.isHeterogeneous,
      heterogeneityReason: links?.reason,
      droppedEvents,
      skippedLines: readings.skippedLines,
      huntGameKey: capture.huntGameKey,
      userscriptVersion: capture.userscriptVersion,
    });

    return {
      ...saved,
      skippedLines: readings.skippedLines,
      droppedEvents,
      alreadyLoaded: false,
    };
  }
}
