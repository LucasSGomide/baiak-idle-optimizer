import { BadRequestException } from '@nestjs/common';

import type { CombatEvent } from '../entity/combat-event.entity';
import {
  AttackTick,
  CastEvent,
  LevelupEvent,
  YieldEvent,
  type SpellGroup,
  type YieldKind,
} from '../entity/fx-event.entity';
import { CO_TIMED_WINDOW_MS, type Roster } from '../entity/roster.entity';
import { Wave } from '../entity/wave.entity';
import { CaptureKind } from '../value-object/capture-kind.enum';
import type { Vocation } from '../value-object/vocation.enum';

/**
 * One wave announcement as the game made it — a `log` frame saying "wave 3/10". Everything else
 * about a wave, including where it ends, is derived from the announcements around it.
 */
export interface WaveAnnouncementType {
  /** 1-based within the stage, as the game announces it. Resets to 1 after every tenth wave. */
  waveNo: number;
  isBoss: boolean;
  at: Date;
}

/**
 * One boss-kill announcement the file carried, with the instant it happened. Both a hunt's stage
 * boss and a standalone boss produce one; `inferKind` is what decides which this capture recorded.
 */
export interface BossDefeatSignalType {
  name: string;
  at: Date;
}

export interface CapturePropsType {
  /** The file's sha256 — its natural key. Re-loading the same file is a no-op, not a duplicate. */
  fileSha256: string;
  /** What the file recorded, from `inferKind` — never supplied by the operator. */
  kind: CaptureKind;
  /**
   * The operator's label for the run. A label, never an identity: nothing groups, dedupes or joins
   * on it, and two captures may carry the same one.
   */
  name: string | undefined;
  /** Where the raw NDJSON now lives, so anything the loader dropped stays re-derivable. */
  filePath: string;
  /**
   * Declared by the recorder from userscript 2.7.0 onward; inferred from the frames present for
   * anything older, where v1.2.0 still emits the `effect`/`projectile`/`hit`/`death` subtypes that
   * v1.3.0's denylist drops. Undefined when a pre-2.7.0 capture is too short to tell.
   */
  userscriptVersion: string | undefined;
  /**
   * The `fx` subtypes the recorder discarded, as it reported them. Undefined for captures older
   * than the declaration — which is **not** the same as having dropped nothing.
   */
  recorderFxDrop: string[] | undefined;
  /** Joins onto `hunt.game_key` (`glooth-cave`), from the `joined` frame. */
  huntGameKey: string | undefined;
  /**
   * Joins onto `hunt.name` (`Glooth Bandit`), from the wave announcement `log` frames — the fallback
   * for a window opened after the room was joined, which never sees a `joined` frame. Weaker than
   * the game key: `hunt.name` is not uniquely constrained, so resolving it can find nothing.
   */
  huntName: string | undefined;
  startedAt: Date;
  endedAt: Date | undefined;
  waves: Wave[];
}

/** A parsed combat entry, before the capture decides which wave it belongs to. */
export interface CombatEntryType {
  event: CombatEvent;
  /** `healOther`'s beneficiary. The capture keeps the name; resolving it to a row is persistence. */
  targetName: string | undefined;
}

/** An event and the wave that was live when it happened. */
export interface AttributedType<E> {
  event: E;
  wave: Wave;
}

export interface AttributedCombatEventType extends AttributedType<CombatEvent> {
  targetName: string | undefined;
}

/** The `fx` readings the capture attributes, still keyed by the game's member index. */
export interface FxReadingsType {
  casts: {
    memberId: number;
    words: string;
    cdMs: number | undefined;
    gcdMs: number | undefined;
    group: SpellGroup | undefined;
    at: Date;
  }[];
  attacks: { memberId: number; intervalMs: number; at: Date }[];
  yields: { kind: YieldKind; amount: number; at: Date }[];
  levelups: { memberId: number; at: Date }[];
  /** The `log` frames the levelups pair with, for the level itself. */
  levelupLogs: { level: number; at: Date }[];
}

/**
 * What attribution had to throw away, for the caller to summarise in one log line each. Both are
 * counted rather than thrown: an entry before the first `log` frame belongs to no wave, and a
 * vocation with no character is reference data being behind, not a corrupt capture.
 */
export interface CombatAttributionReportType {
  /** Entries that resolved to no wave or no character. */
  droppedEvents: number;
  noWave: number;
  unresolvedVocations: string[];
  /** Heal targets outside the party. Not a drop — only `healing_received` loses a beneficiary. */
  unresolvedTargets: string[];
}

/**
 * The party's shape, as far as attribution needs it — which vocations are covered and what those
 * characters are called. Deliberately not the characters themselves: their ids are surrogate keys.
 */
export interface PartyShapeType {
  vocations: ReadonlySet<Vocation>;
  names: ReadonlySet<string>;
}

/** The snapshot links and heterogeneity verdict decided for one capture. */
export interface CaptureSnapshotLinksType {
  startSnapshotId: number | null;
  endSnapshotId: number | null;
  isHeterogeneous: boolean;
  reason: string | null;
  heterogeneousAt: Date | null;
}

const SHA256_PATTERN = /^[0-9a-f]{64}$/;

/**
 * What the game appends to a monster's name for the stage-boss variant of it, and therefore what a
 * standalone boss's name never ends with. Also why `monster_id` misses on those rows — there is no
 * `monster` row called `Draken Warmaster Boss` (see `combat_event`'s schema comment).
 */
const STAGE_BOSS_NAME_SUFFIX = ' Boss';

/**
 * One loaded NDJSON capture and the waves it was cut into. The aggregate spans both because they
 * are always persisted together — a capture without its waves cannot attribute a single event.
 */
export class Capture {
  private attributedCombat: AttributedCombatEventType[] = [];
  private attributedCasts: AttributedType<CastEvent>[] = [];
  private attributedTicks: AttributedType<AttackTick>[] = [];
  private attributedYields: AttributedType<YieldEvent>[] = [];
  private attributedLevelups: AttributedType<LevelupEvent>[] = [];
  private assignedRoster: Roster | undefined;
  private links: CaptureSnapshotLinksType | undefined;
  private persistedId: number | undefined;

  private constructor(private readonly props: CapturePropsType) {}

  static create(props: CapturePropsType): Capture {
    if (!SHA256_PATTERN.test(props.fileSha256)) {
      throw new BadRequestException('Capture file sha256 must be 64 lowercase hex characters');
    }

    if (props.endedAt !== undefined && props.endedAt < props.startedAt) {
      throw new BadRequestException('Capture ended before it started');
    }

    Capture.rejectUnorderedWaves(props.waves);

    // A boss run has no hunt, and the announcements it carries are evidence of the wrong one — they
    // arrive when the fight ends and the player is returned to the hunt they came from. Nulled here
    // rather than at the caller so no path can persist the guess (roadmap 50).
    if (props.kind === CaptureKind.BOSS_RUN) {
      return new Capture({ ...props, huntGameKey: undefined, huntName: undefined });
    }

    return new Capture(props);
  }

  /**
   * What the file recorded, from the frames alone. The operator is never asked to classify a file.
   *
   * A boss kill announces itself with a `notify`, in a hunt and in a standalone run alike, so two
   * facts separate them:
   *
   * - **The name.** A hunt's stage boss is its monster with `" Boss"` appended — `Draken Warmaster
   *   Boss`. A standalone boss is named outright — `Rupture`, `Vladrukh`. The convention holds for
   *   every boss kill in all 95 stored captures.
   * - **The timing.** A standalone boss is fought outside the wave loop, so its kill lands at or
   *   before the first wave announcement — the game announces wave 1 on the same millisecond,
   *   returning the player to the hunt. A stage boss dies deep inside an announced run.
   *
   * Either test alone misfires: the timing one on a window that opens on a stage-boss kill, the
   * name one on a hunt that ends the moment its boss dies. Together they classify exactly the four
   * known boss runs and none of the other 91 files.
   */
  static inferKind(
    defeats: readonly BossDefeatSignalType[],
    announcements: readonly WaveAnnouncementType[],
  ): CaptureKind {
    return Capture.standaloneDefeats(defeats, announcements).length > 0
      ? CaptureKind.BOSS_RUN
      : CaptureKind.HUNT;
  }

  /**
   * A boss run's wave list: one synthetic phase for the fight, then whatever the game announced
   * afterwards.
   *
   * The phase runs from the first frame of the recording to the kill. **The kill is the end, not
   * the last combat entry** — the file states it outright in the `notify` frame that classified the
   * capture, which is a better answer than the last thing that happened to be logged. The
   * `autobossstate` frame doc 12 hoped for is not in any of the four files at userscript 1.3.0, so
   * there is nothing more precise to read.
   *
   * The announced waves are kept rather than discarded: in captures 69 and 71 they are the ordinary
   * hunt the player walked back into, and they already hold real combat. They stay waves; only the
   * capture's own hunt is dropped, because the *run* was not one of them.
   *
   * Two standalone bosses in one window would share one phase, ending at the later kill. No stored
   * file does that, and splitting them is roadmap 12's modelling decision, not this one's.
   */
  static segmentBossRun(
    startedAt: Date,
    defeats: readonly BossDefeatSignalType[],
    announcements: readonly WaveAnnouncementType[],
  ): Wave[] {
    const endedAt = Capture.standaloneDefeats(defeats, announcements)
      .map((defeat) => defeat.at)
      .reduce<Date | undefined>(
        (latest, at) => (latest === undefined || at > latest ? at : latest),
        undefined,
      );

    if (endedAt === undefined) return Capture.segment(announcements);

    return [Wave.bossPhase({ startedAt, endedAt }), ...Capture.segment(announcements)];
  }

  /**
   * The boss kills that were *not* a hunt's stage boss — a name without the ` Boss` suffix, landing
   * at or before the first wave announcement. Both `inferKind` and `segmentBossRun` turn on exactly
   * this set, so it is derived once.
   */
  private static standaloneDefeats(
    defeats: readonly BossDefeatSignalType[],
    announcements: readonly WaveAnnouncementType[],
  ): BossDefeatSignalType[] {
    const firstAnnouncedAt = announcements
      .map((each) => each.at.getTime())
      .reduce<number | undefined>(
        (earliest, at) => (earliest === undefined || at < earliest ? at : earliest),
        undefined,
      );

    return defeats.filter(
      (defeat) =>
        !defeat.name.endsWith(STAGE_BOSS_NAME_SUFFIX) &&
        (firstAnnouncedAt === undefined || defeat.at.getTime() <= firstAnnouncedAt),
    );
  }

  /**
   * Cuts a capture's wave announcements into closed waves.
   *
   * Each announcement opens a wave and closes the previous one — the game says "wave 3/10" when
   * wave 3 begins, so wave 2 ran from its own announcement until this instant. The last wave stays
   * open, because the recording stopped before the game announced the next one.
   *
   * `cycle` exists because `waveNo` resets to 1 after every stage: a two-hour capture announces
   * "wave 1" 51 times, and without a cycle they would all collide on `(capture_id, wave_no)`.
   *
   * This is behaviour on the aggregate that owns waves, not a builder a caller drives — every
   * attribution keys off `waveAt()`, so the wave list has to be cut by the thing that guarantees it.
   */
  static segment(announcements: readonly WaveAnnouncementType[]): Wave[] {
    let cycle = 1;
    let previousWaveNo = 0;

    return announcements.map((announcement, index) => {
      // A wave number that does not advance means the stage restarted — the next cycle began.
      if (announcement.waveNo <= previousWaveNo) cycle += 1;
      previousWaveNo = announcement.waveNo;

      const next = announcements[index + 1];

      return Wave.create({
        cycle,
        waveNo: announcement.waveNo,
        isBoss: announcement.isBoss,
        startedAt: announcement.at,
        endedAt: next?.at,
      });
    });
  }

  /**
   * Waves are a timeline, so they must not overlap and must not run backwards. Nothing checked this
   * while segmentation lived outside the aggregate, which meant `waveAt()` could silently return
   * whichever of two overlapping waves happened to be first in the array.
   */
  private static rejectUnorderedWaves(waves: readonly Wave[]): void {
    for (const [index, wave] of waves.entries()) {
      const next = waves[index + 1];

      if (next === undefined) continue;

      if (next.startedAt <= wave.startedAt) {
        throw new BadRequestException('Capture waves must start in strictly increasing order');
      }

      if (wave.endedAt !== undefined && wave.endedAt > next.startedAt) {
        throw new BadRequestException('Capture waves must not overlap');
      }
    }
  }

  get name(): string | undefined {
    return this.props.name;
  }

  /**
   * The stored row's id, or `undefined` before the capture has been persisted. The handle
   * `make capture-report id=<captureId>` is run with.
   */
  get id(): number | undefined {
    return this.persistedId;
  }

  get fileSha256(): string {
    return this.props.fileSha256;
  }

  get kind(): CaptureKind {
    return this.props.kind;
  }

  get filePath(): string {
    return this.props.filePath;
  }

  get userscriptVersion(): string | undefined {
    return this.props.userscriptVersion;
  }

  get recorderFxDrop(): string[] | undefined {
    return this.props.recorderFxDrop;
  }

  get huntGameKey(): string | undefined {
    return this.props.huntGameKey;
  }

  get huntName(): string | undefined {
    return this.props.huntName;
  }

  get startedAt(): Date {
    return this.props.startedAt;
  }

  get endedAt(): Date | undefined {
    return this.props.endedAt;
  }

  get waves(): readonly Wave[] {
    return this.props.waves;
  }

  /**
   * The wave live at an instant, or undefined when the instant precedes the first announced wave.
   * Events from before the first `log` frame belong to no wave and are dropped rather than being
   * attached to wave 1, which would silently inflate it.
   *
   * On a boss run the first "wave" is the synthetic phase covering the fight, so the instants that
   * used to resolve to nothing — every hit on the boss — now resolve to it. The drop rule is
   * unchanged; what changed is that a boss run finally has somewhere for its combat to go.
   */
  waveAt(at: Date): Wave | undefined {
    return this.props.waves.find((wave) => wave.contains(at));
  }

  get combatEvents(): readonly AttributedCombatEventType[] {
    return this.attributedCombat;
  }

  get casts(): readonly AttributedType<CastEvent>[] {
    return this.attributedCasts;
  }

  get attackTicks(): readonly AttributedType<AttackTick>[] {
    return this.attributedTicks;
  }

  get yields(): readonly AttributedType<YieldEvent>[] {
    return this.attributedYields;
  }

  get levelups(): readonly AttributedType<LevelupEvent>[] {
    return this.attributedLevelups;
  }

  /** The party this capture was recorded with, once the signals have been resolved. */
  get roster(): Roster | undefined {
    return this.assignedRoster;
  }

  get snapshotLinks(): CaptureSnapshotLinksType | undefined {
    return this.links;
  }

  /**
   * Attributes every parsed entry to the wave live at its timestamp, keeping only the ones whose
   * vocation the party actually has.
   *
   * `party` is reference data, not rows: which characters exist is a surrogate-keyed concern the
   * capture has no business holding (gotcha #3), but *which vocations and names* the party covers
   * is all that is needed to tell "this entry belongs to nobody" from "this entry is fine".
   */
  attribute(entries: CombatEntryType[], party: PartyShapeType): CombatAttributionReportType {
    const unresolvedVocations = new Set<string>();
    const unresolvedTargets = new Set<string>();
    let noWave = 0;

    this.attributedCombat = entries.flatMap((entry) => {
      const wave = this.waveAt(entry.event.at);

      if (wave === undefined) {
        noWave += 1;

        return [];
      }

      if (!party.vocations.has(entry.event.vocation)) {
        unresolvedVocations.add(entry.event.vocation);

        return [];
      }

      // A heal naming somebody outside the party is not a dropped event: the heal still happened
      // and still counts for its healer. Only `healing_received` loses a beneficiary.
      if (entry.targetName !== undefined && !party.names.has(entry.targetName)) {
        unresolvedTargets.add(entry.targetName);
      }

      return [{ event: entry.event, wave, targetName: entry.targetName }];
    });

    return {
      droppedEvents: entries.length - this.attributedCombat.length,
      noWave,
      unresolvedVocations: [...unresolvedVocations],
      unresolvedTargets: [...unresolvedTargets],
    };
  }

  /**
   * Attributes the four `fx` event kinds to the waves they happened in.
   *
   * An unresolved member is *not* a reason to drop a row: the cast still happened and still belongs
   * to its wave, and the roster gap is already recorded on the capture's members for anyone reading
   * the numbers later. Only a row with no wave at all is dropped.
   */
  attributeFx(readings: FxReadingsType): void {
    this.attributedCasts = this.inWave(readings.casts, (each) =>
      CastEvent.create({
        memberId: each.memberId,
        words: each.words,
        cdMs: each.cdMs,
        gcdMs: each.gcdMs,
        group: each.group,
        at: each.at,
      }),
    );

    this.attributedTicks = this.inWave(readings.attacks, (each) =>
      AttackTick.create({ memberId: each.memberId, intervalMs: each.intervalMs, at: each.at }),
    );

    this.attributedYields = this.inWave(readings.yields, (each) =>
      YieldEvent.create({ kind: each.kind, amount: each.amount, at: each.at }),
    );

    const levelAt = this.levelReader(readings.levelupLogs);

    this.attributedLevelups = this.inWave(readings.levelups, (each) =>
      LevelupEvent.create({ memberId: each.memberId, level: levelAt(each.at), at: each.at }),
    );
  }

  /**
   * The row's identity, once it has one. Not a `create` prop: a capture exists as soon as the file
   * is read, and only acquires an id when it is stored — so `undefined` here means "not persisted
   * yet", which is a real state and not a missing value.
   *
   * Assigned by the repository on save and by the mapper on read. Reassigning it to a different id
   * would mean two rows claiming one aggregate, so it is refused.
   */
  assignId(id: number): void {
    if (this.persistedId !== undefined && this.persistedId !== id) {
      throw new BadRequestException(
        `Capture is already stored as ${this.persistedId} and cannot be reassigned to ${id}`,
      );
    }

    this.persistedId = id;
  }

  /** The derived party. Held by the capture because it was derived *from* the capture. */
  assignRoster(roster: Roster): void {
    this.assignedRoster = roster;
  }

  /**
   * The game snapshots this capture's window falls between, and whether it spans a build change.
   * Decided outside the aggregate — it spans two aggregates — and carried here so the whole capture
   * still commits in one write.
   */
  assignSnapshotLinks(links: CaptureSnapshotLinksType): void {
    this.links = links;
  }

  private inWave<S extends { at: Date }, E>(
    readings: S[],
    toEvent: (reading: S) => E,
  ): AttributedType<E>[] {
    return readings.flatMap((reading) => {
      const wave = this.waveAt(reading.at);

      return wave === undefined ? [] : [{ event: toEvent(reading), wave }];
    });
  }

  /**
   * The level comes from the `log` frame paired with the `fx.levelup`. They are *not* always on the
   * same millisecond — in the reference capture three of eight pairs are 1ms apart — so this matches
   * within the same co-timing window the roster signals use rather than on equality. Two members
   * levelling within one window is unattributable, and the level is left null.
   */
  private levelReader(logs: { level: number; at: Date }[]): (at: Date) => number | undefined {
    const sorted = [...logs].sort((left, right) => left.at.getTime() - right.at.getTime());

    return (moment: Date) => {
      const target = moment.getTime();
      const near = sorted.filter(
        (log) => Math.abs(log.at.getTime() - target) <= CO_TIMED_WINDOW_MS,
      );

      return near.length === 1 ? near[0]?.level : undefined;
    };
  }
}
