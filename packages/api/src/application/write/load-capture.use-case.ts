import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';

import {
  Capture,
  type BossDefeatSignalType,
  type CaptureSnapshotLinksType,
  type FxReadingsType,
  type WaveAnnouncementType,
} from '../../domain/aggregate/capture.aggregate';
import { spellGroupFromGameValue, YieldKind } from '../../domain/entity/fx-event.entity';
import { Roster } from '../../domain/entity/roster.entity';
import {
  CAPTURE_REPOSITORY,
  type CaptureRepository,
} from '../../domain/repository/capture.repository';
import { CaptureKind } from '../../domain/value-object/capture-kind.enum';
import { HeterogeneityReason } from '../../domain/value-object/heterogeneity-reason.enum';
import type { Vocation } from '../../domain/value-object/vocation.enum';
import {
  CHARACTER_DAO,
  type CharacterBracketReadModel,
  type CharacterDao,
} from '../dao/character.dao';
import { CAPTURE_PORT, type CapturePort, type StoredCaptureType } from '../port/capture.port';
import {
  CaptureFrameMapper,
  toCombatEvent,
  type CombatlogEntryType,
  type FxCastType,
  type FxHealType,
  type FxLevelupType,
  type LevelupLogType,
} from './capture-frame.mapper';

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
 * Streams a closed recording window's NDJSON into `capture`, `wave` and `combat_event`.
 *
 * Its source is always the temp folder, addressed by the window's uuid — there is no arbitrary
 * path to pass, and every path it touches is resolved through `CapturePort`.
 *
 * The file is stored first so its sha256 is known before anything is parsed: the hash is the
 * capture's natural key, so a re-load short-circuits before spending a pass over 37 MB.
 *
 * Mapping frames belongs to `CaptureFrameMapper`, segmentation and attribution to `Capture`, and
 * roster voting to `Roster`. Snapshot linking lives here rather than in a collaborator: it computes
 * for this one aggregate, which is not what a domain service is for (architecture-api.md).
 */
@Injectable()
export class LoadCaptureUseCase {
  private readonly logger = new Logger(LoadCaptureUseCase.name);

  constructor(
    @Inject(CAPTURE_PORT) private readonly storage: CapturePort,
    @Inject(CAPTURE_REPOSITORY) private readonly repository: CaptureRepository,
    @Inject(CHARACTER_DAO) private readonly characters: CharacterDao,
  ) {}

  /**
   * `windowUuid` is a temp filename and nothing else: it names the file to load, is never
   * persisted, and the capture's identity stays its sha256.
   *
   * The temp file is deleted in a `finally`, so a window that fails to parse still leaves nothing
   * behind — `store()` has already made the content-addressed copy, which is the only kept one, so
   * there is nothing left for a retry to read anyway.
   */
  async execute(windowUuid: string, name?: string): Promise<LoadCaptureResultType> {
    const stored = await this.storage.store(this.storage.tempPathFor(windowUuid));

    try {
      return await this.loadStored(stored, name);
    } finally {
      await this.storage.deleteTemp(windowUuid);
    }
  }

  private async loadStored(
    stored: StoredCaptureType,
    name?: string,
  ): Promise<LoadCaptureResultType> {
    const existing = await this.repository.findBySha256(stored.sha256);

    if (existing !== undefined) {
      this.logger.log('Capture already loaded, nothing to do', {
        sha256: stored.sha256,
        startedAt: existing.startedAt,
        waveCount: existing.waves.length,
      });

      return { ...EMPTY_RESULT, captureId: undefined, alreadyLoaded: true };
    }

    const readings = await this.read(stored.sha256, stored.path, name);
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
  private async read(sha256: string, path: string, name?: string): Promise<CaptureReadingsType> {
    const mapper = new CaptureFrameMapper();
    const announcements: WaveAnnouncementType[] = [];
    const bossDefeats: BossDefeatSignalType[] = [];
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
    let huntName: string | undefined;

    for await (const line of this.storage.readLines(sha256)) {
      const reading = mapper.read(line);

      if (reading === undefined) continue;

      firstAt ??= reading.atMs;
      lastAt = reading.atMs;

      if (reading.wave !== undefined) {
        announcements.push({
          waveNo: reading.wave.w,
          isBoss: reading.wave.isBoss,
          at: new Date(reading.atMs),
        });
        huntName = this.sameHunt(huntName, reading.wave.hunt);
      }

      if (reading.bossDefeat !== undefined) bossDefeats.push(reading.bossDefeat);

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

    const kind = Capture.inferKind(bossDefeats, announcements);

    if (announcements.length === 0 && kind === CaptureKind.HUNT) {
      this.logger.warn('Capture announced no waves — nothing can be attributed to a wave', {
        sha256,
      });
    }

    // A null hunt is what let roadmap 19's regression ship silently. Both sources missing means the
    // recording cannot be attributed to a hunt at all, so it is refused rather than half-loaded.
    //
    // A boss run is the one capture that legitimately names no hunt — it was fought outside every
    // hunt — so the refusal would reject exactly the files roadmap 50 exists to load.
    if (kind === CaptureKind.HUNT && huntGameKey === undefined && huntName === undefined) {
      throw new BadRequestException(
        'Capture names no hunt: it carries neither a joined frame nor a wave announcement',
      );
    }

    if (kind === CaptureKind.BOSS_RUN) {
      this.logger.log('Capture recorded a standalone boss run — loading it with no hunt', {
        sha256,
        bosses: bossDefeats.map((defeat) => defeat.name),
      });
    }

    return {
      capture: Capture.create({
        fileSha256: sha256,
        kind,
        name,
        filePath: path,
        userscriptVersion: mapper.userscriptVersion,
        recorderFxDrop: mapper.recorderFxDrop,
        huntGameKey,
        huntName,
        startedAt: new Date(firstAt),
        endedAt: lastAt === undefined ? undefined : new Date(lastAt),
        waves:
          kind === CaptureKind.BOSS_RUN
            ? Capture.segmentBossRun(new Date(firstAt), bossDefeats, announcements)
            : Capture.segment(announcements),
      }),
      entries,
      fx,
      casts,
      heals,
      levelups,
      levelupLogs,
      skippedLines: mapper.skippedLines,
    };
  }

  /**
   * The hunt name a wave announcement carries, checked against the one already read.
   *
   * `hunt` is empty for a wave frame that omitted the param, which names nothing and is ignored. Two
   * announcements naming different hunts mean the window straddles a hunt change: its waves and
   * events have no single correct hunt, and mis-attributing them is worse than losing the recording.
   */
  private sameHunt(current: string | undefined, announced: string): string | undefined {
    if (announced === '') return current;

    if (current !== undefined && current !== announced) {
      throw new BadRequestException(
        `Capture spans two hunts: wave announcements name both "${current}" and "${announced}"`,
      );
    }

    return announced;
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

  /**
   * Decides which character snapshots the capture sits between, and whether the party's state held
   * still for its whole window.
   *
   * The decision it implements is roadmap 04's resolved blocker — **flag, do not split**. A capture
   * whose build moved stays one row carrying the reason and the instant it moved, so a query can
   * window or exclude it; splitting was rejected because it fractures wave boundaries that straddle
   * the event.
   */
  private async link(readings: CaptureReadingsType): Promise<CaptureSnapshotLinksType> {
    // A capture with no end never closed; treat its start as the whole window.
    const endedAt = readings.capture.endedAt ?? readings.capture.startedAt;
    const brackets = await this.characters.listSnapshotBrackets(
      readings.capture.startedAt,
      endedAt,
    );

    this.warnOnMissingSides(brackets);

    return {
      startSnapshotId: this.tightestStart(brackets),
      endSnapshotId: this.tightestEnd(brackets),
      ...this.detectHeterogeneity(
        brackets,
        readings.levelups.map((each) => each.at),
      ),
    };
  }

  /**
   * A levelup is decisive on its own — it is a state change the capture itself witnessed, and it
   * carries an exact instant. Otherwise the `build_hash` on either side of the window decides:
   * an imbuement expiring shows up here too, because `ms_remaining` is outside the hash but the
   * imbuement's disappearance is not.
   */
  private detectHeterogeneity(
    brackets: CharacterBracketReadModel[],
    levelupAt: Date[],
  ): Pick<CaptureSnapshotLinksType, 'isHeterogeneous' | 'reason' | 'heterogeneousAt'> {
    const [firstLevelup] = [...levelupAt].sort((left, right) => left.getTime() - right.getTime());

    if (firstLevelup !== undefined) {
      return {
        isHeterogeneous: true,
        reason: HeterogeneityReason.LEVELUP,
        heterogeneousAt: firstLevelup,
      };
    }

    const changed = brackets.find(
      (bracket) =>
        bracket.before !== undefined &&
        bracket.after !== undefined &&
        bracket.before.buildHash !== bracket.after.buildHash,
    );

    if (changed === undefined) {
      return { isHeterogeneous: false, reason: null, heterogeneousAt: null };
    }

    this.logger.warn('A party build changed across the capture window', {
      characterId: changed.characterId,
      beforeHash: changed.before?.buildHash,
      afterHash: changed.after?.buildHash,
    });

    return {
      isHeterogeneous: true,
      reason: HeterogeneityReason.BUILD_CHANGE,
      // The change is only known to have happened somewhere before the closing snapshot.
      heterogeneousAt: changed.after?.capturedAt ?? null,
    };
  }

  /** The latest "before" across the party — the snapshot closest to the capture's start. */
  private tightestStart(brackets: CharacterBracketReadModel[]): number | null {
    const candidates = brackets.flatMap((bracket) => bracket.before ?? []);

    if (candidates.length === 0) return null;

    return candidates.reduce((latest, each) =>
      each.capturedAt > latest.capturedAt ? each : latest,
    ).snapshotId;
  }

  /** The earliest "after" across the party — the snapshot closest to the capture's end. */
  private tightestEnd(brackets: CharacterBracketReadModel[]): number | null {
    const candidates = brackets.flatMap((bracket) => bracket.after ?? []);

    if (candidates.length === 0) return null;

    return candidates.reduce((earliest, each) =>
      each.capturedAt < earliest.capturedAt ? each : earliest,
    ).snapshotId;
  }

  /**
   * A capture with no snapshot on one side is loadable — the waves and events are still worth
   * having — so the FK stays null and the gap is logged rather than thrown.
   */
  private warnOnMissingSides(brackets: CharacterBracketReadModel[]): void {
    const missingBefore = brackets.filter((bracket) => bracket.before === undefined);
    const missingAfter = brackets.filter((bracket) => bracket.after === undefined);

    if (missingBefore.length > 0) {
      this.logger.warn('No character snapshot precedes this capture', {
        characterIds: missingBefore.map((bracket) => bracket.characterId),
      });
    }

    if (missingAfter.length > 0) {
      this.logger.warn('No character snapshot follows this capture', {
        characterIds: missingAfter.map((bracket) => bracket.characterId),
      });
    }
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
