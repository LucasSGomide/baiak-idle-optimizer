import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';

import { Capture } from '../../domain/aggregate/capture.aggregate';
import {
  AttackTick,
  CastEvent,
  LevelupEvent,
  spellGroupFromGameValue,
  YieldEvent,
  YieldKind,
} from '../../domain/entity/fx-event.entity';
import {
  CAPTURE_REPOSITORY,
  type AttributedCombatEventType,
  type AttributedFxEventsType,
  type CaptureMemberType,
  type CaptureRepository,
} from '../../domain/repository/capture.repository';
import { CHARACTER_DAO, type CharacterDao, type PartyMemberReadModel } from '../dao/character.dao';
import { CAPTURE_STORAGE, type CaptureStorage } from '../storage/capture.storage';
import { USERSCRIPT_V1_2_0, USERSCRIPT_V1_3_0, V1_2_0_FX_SUBTYPES } from './capture-frame.type';
import { parseFrame, readFxSubtype, readJoined, readWaveLogParams } from './capture-frame.util';
import {
  readCombatlogEntries,
  toCombatEvent,
  type CombatlogEntryType,
} from './combatlog-frame.util';
import {
  readFxAttack,
  readFxCast,
  readFxHeal,
  readFxLevelup,
  readFxYield,
  readLevelupLog,
  type FxAttackType,
  type FxCastType,
  type FxHealType,
  type FxLevelupType,
  type LevelupLogType,
} from './fx-frame.util';
import { CO_TIMED_WINDOW_MS, resolveRoster } from './member-resolution.util';
import { SnapshotLinkingService } from './snapshot-linking.service';
import { WaveSegmentation } from './wave-segmentation.util';

export interface LoadCaptureResultType {
  captureId: number;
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

interface ParsedCaptureType {
  capture: Capture;
  entries: CombatlogEntryType[];
  casts: FxCastType[];
  attacks: FxAttackType[];
  yields: { kind: YieldKind; amount: number; at: Date }[];
  levelups: FxLevelupType[];
  heals: FxHealType[];
  levelupLogs: LevelupLogType[];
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
    // The explicit @Inject keeps the class a value import — `import type` would erase the
    // constructor metadata Nest resolves the dependency from.
    @Inject(SnapshotLinkingService) private readonly linking: SnapshotLinkingService,
  ) {}

  async execute(sourcePath: string): Promise<LoadCaptureResultType> {
    const stored = await this.storage.store(sourcePath);
    const existingId = await this.repository.findIdBySha256(stored.sha256);

    if (existingId !== undefined) {
      this.logger.log('Capture already loaded, nothing to do', {
        captureId: existingId,
        sha256: stored.sha256,
      });

      return { ...EMPTY_RESULT, captureId: existingId, alreadyLoaded: true };
    }

    const parsed = await this.parse(stored.sha256, stored.path);
    const party = await this.characters.listPartyMembers();
    const { captureId, waveCount } = await this.repository.save(parsed.capture);

    const { attributed, droppedEvents } = this.attribute(parsed, party);
    const combatEventCount = await this.repository.saveCombatEvents(captureId, attributed);

    const roster = this.resolveMembers(parsed, party);
    const memberCount = await this.repository.saveMembers(captureId, roster);

    // Linking is a service call, not a second use case (non-negotiable 2 / gotcha #4).
    const links = await this.linking.link({
      startedAt: parsed.capture.startedAt,
      endedAt: parsed.capture.endedAt,
      levelupAt: parsed.levelups.map((each) => each.at),
    });
    await this.repository.linkSnapshots(captureId, links);

    const fx = await this.repository.saveFxEvents(
      captureId,
      this.attributeFx(parsed, new Map(roster.map((each) => [each.memberId, each.characterId]))),
    );

    this.logger.log('Capture loaded', {
      captureId,
      waveCount,
      combatEventCount,
      memberCount,
      isHeterogeneous: links.isHeterogeneous,
      heterogeneityReason: links.reason,
      ...fx,
      droppedEvents,
      skippedLines: parsed.skippedLines,
      huntGameKey: parsed.capture.huntGameKey,
      userscriptVersion: parsed.capture.userscriptVersion,
    });

    return {
      captureId,
      waveCount,
      combatEventCount,
      memberCount,
      castCount: fx.castCount,
      attackTickCount: fx.attackTickCount,
      yieldCount: fx.yieldCount,
      levelupCount: fx.levelupCount,
      skippedLines: parsed.skippedLines,
      droppedEvents,
      alreadyLoaded: false,
    };
  }

  /**
   * Turns the three roster signals into `capture_member` rows.
   *
   * The signals resolve to either a vocation (the cast vote) or a character name (heal target,
   * levelup); both are mapped onto a character here, because only this layer knows the party. A
   * member whose resolved vocation or name matches nobody is dropped rather than guessed.
   */
  private resolveMembers(
    parsed: ParsedCaptureType,
    party: PartyMemberReadModel[],
  ): CaptureMemberType[] {
    const { members, disagreements } = resolveRoster({
      casts: parsed.casts,
      heals: parsed.heals,
      levelups: parsed.levelups,
      levelupLogs: parsed.levelupLogs,
      entries: parsed.entries,
    });

    for (const disagreement of disagreements) {
      this.logger.warn('Roster signals disagree for a capture member — keeping the strongest', {
        memberId: disagreement.memberId,
        claims: disagreement.claims,
      });
    }

    const idByVocation = new Map(party.map((each) => [each.vocation as string, each.characterId]));
    const idByName = new Map(party.map((each) => [each.name, each.characterId]));

    return members.flatMap((member) => {
      const characterId =
        member.vocation === undefined
          ? idByName.get(member.name ?? '')
          : idByVocation.get(member.vocation);

      if (characterId === undefined) {
        this.logger.warn('A capture member resolved to nobody in the party', {
          memberId: member.memberId,
          resolvedBy: member.resolvedBy,
          vocation: member.vocation,
          name: member.name,
        });

        return [];
      }

      return [
        {
          memberId: member.memberId,
          characterId,
          resolvedBy: member.resolvedBy,
          voteCount: member.voteCount,
        },
      ];
    });
  }

  /**
   * Attributes the four `fx` event kinds to waves, and their actors to the derived roster.
   *
   * An unresolved member yields a null `characterId` rather than dropping the row: the cast still
   * happened and still belongs to its wave, and the roster gap is already recorded in
   * `capture_member` for anyone reading the numbers later.
   */
  private attributeFx(
    parsed: ParsedCaptureType,
    characterIdByMember: Map<number, number>,
  ): AttributedFxEventsType {
    const waveIndexOf = (at: Date): number | undefined => {
      const wave = parsed.capture.waveAt(at);

      if (wave === undefined) return undefined;

      const index = parsed.capture.waves.indexOf(wave);

      return index === -1 ? undefined : index;
    };
    /**
     * The level comes from the `log` frame paired with the `fx.levelup`. They are *not* always on
     * the same millisecond — in the reference capture three of eight pairs are 1ms apart — so this
     * matches within the same co-timing window the roster signals use rather than on equality.
     */
    const levelupLogs = [...parsed.levelupLogs].sort(
      (left, right) => left.at.getTime() - right.at.getTime(),
    );
    const levelAt = (moment: Date): number | undefined => {
      const target = moment.getTime();
      const near = levelupLogs.filter(
        (log) => Math.abs(log.at.getTime() - target) <= CO_TIMED_WINDOW_MS,
      );

      // Two members levelling within the same window is unattributable — leave it null.
      return near.length === 1 ? near[0]?.level : undefined;
    };

    return {
      casts: parsed.casts.flatMap((cast) => {
        const waveIndex = waveIndexOf(cast.at);

        if (waveIndex === undefined) return [];

        return [
          {
            event: CastEvent.create({
              memberId: cast.slot,
              words: cast.words,
              cdMs: cast.cdMs,
              gcdMs: cast.gcdMs,
              group: spellGroupFromGameValue(cast.group),
              at: cast.at,
            }),
            waveIndex,
            characterId: characterIdByMember.get(cast.slot),
          },
        ];
      }),
      attackTicks: parsed.attacks.flatMap((attack) => {
        const waveIndex = waveIndexOf(attack.at);

        if (waveIndex === undefined) return [];

        return [
          {
            event: AttackTick.create({
              memberId: attack.memberId,
              intervalMs: attack.intervalMs,
              at: attack.at,
            }),
            waveIndex,
            characterId: characterIdByMember.get(attack.memberId),
          },
        ];
      }),
      yields: parsed.yields.flatMap((each) => {
        const waveIndex = waveIndexOf(each.at);

        if (waveIndex === undefined) return [];

        return [
          {
            event: YieldEvent.create({ kind: each.kind, amount: each.amount, at: each.at }),
            waveIndex,
          },
        ];
      }),
      levelups: parsed.levelups.flatMap((levelup) => {
        const waveIndex = waveIndexOf(levelup.at);

        if (waveIndex === undefined) return [];

        return [
          {
            event: LevelupEvent.create({
              memberId: levelup.memberId,
              level: levelAt(levelup.at),
              at: levelup.at,
            }),
            waveIndex,
            characterId: characterIdByMember.get(levelup.memberId),
          },
        ];
      }),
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
  private attribute(
    parsed: ParsedCaptureType,
    party: PartyMemberReadModel[],
  ): { attributed: AttributedCombatEventType[]; droppedEvents: number } {
    const characterIdByVocation = new Map(
      party.map((member) => [member.vocation as string, member.characterId]),
    );
    // `healOther` names its beneficiary literally, so the target resolves by name where the actor
    // resolves by vocation. A name outside the party stays undefined and is counted below.
    const characterIdByName = new Map(party.map((member) => [member.name, member.characterId]));
    const waveIndexByWave = new Map(parsed.capture.waves.map((each, index) => [each, index]));

    const unresolvedVocations = new Set<string>();
    const unresolvedTargets = new Set<string>();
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

      const targetCharacterId =
        entry.targetName === undefined ? undefined : characterIdByName.get(entry.targetName);

      if (entry.targetName !== undefined && targetCharacterId === undefined) {
        unresolvedTargets.add(entry.targetName);
      }

      attributed.push({
        event,
        waveIndex: waveIndexByWave.get(wave) ?? 0,
        characterId,
        targetCharacterId,
      });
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

    if (unresolvedTargets.size > 0) {
      // Not a dropped event: the heal still happened and still counts for its healer. Only
      // `healing_received` loses a beneficiary, so this is a warning, not a rejection.
      this.logger.warn('Heals named a target with no character — healing_received will miss them', {
        targets: [...unresolvedTargets],
      });
    }

    return { attributed, droppedEvents: parsed.entries.length - attributed.length };
  }

  private async parse(sha256: string, path: string): Promise<ParsedCaptureType> {
    const waves = new WaveSegmentation();
    const entries: CombatlogEntryType[] = [];
    const casts: FxCastType[] = [];
    const attacks: FxAttackType[] = [];
    const yields: { kind: YieldKind; amount: number; at: Date }[] = [];
    const levelups: FxLevelupType[] = [];
    const heals: FxHealType[] = [];
    const levelupLogs: LevelupLogType[] = [];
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

      // The levelup announcement is a `log` frame with `params.name`/`params.level`, which the
      // wave-announcement reader ignores because it has no `w`.
      const levelupLog = readLevelupLog(frame);
      if (levelupLog !== undefined) levelupLogs.push(levelupLog);

      const fxSubtype = readFxSubtype(frame);
      if (fxSubtype !== undefined) {
        sawAnyFx = true;
        if (DROPPED_FX_SUBTYPES.has(fxSubtype)) sawDroppedFx = true;

        const cast = readFxCast(frame);
        if (cast !== undefined) casts.push(cast);

        const attack = readFxAttack(frame);
        if (attack !== undefined) attacks.push(attack);

        const yielded = readFxYield(frame);
        if (yielded !== undefined) {
          yields.push({
            kind: yielded.kind === 'xp' ? YieldKind.XP : YieldKind.GOLD,
            amount: yielded.amount,
            at: yielded.at,
          });
        }

        const levelup = readFxLevelup(frame);
        if (levelup !== undefined) levelups.push(levelup);

        const heal = readFxHeal(frame);
        if (heal !== undefined) heals.push(heal);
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
      casts,
      attacks,
      yields,
      levelups,
      heals,
      levelupLogs,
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
