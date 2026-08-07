import { BadRequestException } from '@nestjs/common';

import {
  Capture,
  type BossDefeatSignalType,
  type FxReadingsType,
  type WaveAnnouncementType,
} from '../../domain/aggregate/capture.aggregate';
import { CombatEvent } from '../../domain/entity/combat-event.entity';
import { spellGroupFromGameValue, YieldKind } from '../../domain/entity/fx-event.entity';
import { CaptureKind } from '../../domain/value-object/capture-kind.enum';
import {
  combatEventKindFromGameValue,
  CombatEventKind,
} from '../../domain/value-object/combat-event-kind.enum';
import type { CombatSourceKind } from '../../domain/value-object/combat-source-kind.enum';
import { Element } from '../../domain/value-object/element.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import {
  USERSCRIPT_V1_2_0,
  USERSCRIPT_V1_3_0,
  V1_2_0_FX_SUBTYPES,
  type BossDefeatType,
  type CaptureFrameType,
  type JoinedPayloadType,
  type WaveLogParamsType,
} from './capture-frame.type';

/** The `fx` subtypes this loader turns into rows. Everything else is skipped, never fatal. */
export const FX_CAST = 'cd';
export const FX_ATTACK = 'atk';
export const FX_XP = 'xp';
export const FX_GOLD = 'gold';
export const FX_LEVELUP = 'levelup';
export const FX_HEAL = 'heal';
export const FX_PROJECTILE = 'projectile';
export const FX_HIT = 'hit';

/**
 * A parsed combatlog entry, still unattributed. The vocation is kept as the raw string so the caller
 * can log an unresolvable one with context instead of the parser throwing it away.
 */
export interface CombatlogEntryType {
  kind: CombatEventKind;
  vocation: string;
  /**
   * `healOther`'s `target` — a literal character name. Not persisted on `combat_event` (the healed
   * character is not the actor), but it is the evidence the roster's heal-target signal votes on.
   */
  targetName: string | undefined;
  foeName: string | undefined;
  element: string | undefined;
  amount: number | undefined;
  hp: number | undefined;
  mana: number | undefined;
  crit: boolean;
  fatal: boolean;
  killed: boolean;
  at: Date;
}

export interface FxCastType {
  /** Same index space as `memberId` and `targetId` — proven by the heal-target signal. */
  slot: number;
  words: string;
  cdMs: number | undefined;
  gcdMs: number | undefined;
  group: string | undefined;
  at: Date;
}

export interface FxAttackType {
  memberId: number;
  /** The *measured* interval, fractional — 1606.425702811245 ms. Never truncate it. */
  intervalMs: number;
  at: Date;
}

export interface FxYieldType {
  kind: typeof FX_XP | typeof FX_GOLD;
  amount: number;
  at: Date;
}

export interface FxLevelupType {
  memberId: number;
  at: Date;
}

/** `fx.heal` — corroborating signal 2. `targetId` maps to a character *name* via `healOther`. */
export interface FxHealType {
  targetId: number;
  amount: number | undefined;
  at: Date;
}

/**
 * `fx.projectile` — `{missileId, fromX, fromY, toX, toY}`.
 *
 * **`missileId` is the ability id**, the one thing `combatlog` never carries. Four spells paired to
 * four ids bijectively at a median offset of −3 ms, and a fifth sits on the paladin's attack ticks —
 * the basic attack, isolated for the first time (explorations/08).
 *
 * The frame carries no damage. `(toX, toY)` is what recovers it: the `fx.hit` landing on the same
 * tile within 400 ms is the same event on the other channel.
 */
export interface FxProjectileType {
  missileId: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  at: Date;
}

/**
 * `fx.hit` — `{targetId, x, y, amount, crit, element}`.
 *
 * **`targetId` is a per-mob identity**, not a per-name one: five display names resolved to 70
 * distinct mobs over 1,323 matched hits, with zero ids spanning two names. `targetId` 0 is the
 * party's own damage taken.
 */
export interface FxHitType {
  targetId: number;
  x: number;
  y: number;
  amount: number | undefined;
  crit: boolean;
  /** The raw game string (`holy`, `physical`), narrowed against `Element` only where it is used. */
  element: string | undefined;
  at: Date;
}

/**
 * The level from a `log` frame reading "{name} subiu para level {level}", which the game emits on
 * the same millisecond as `fx.levelup`. Carries the character *name*, which is what makes it
 * corroborating signal 3 for the roster.
 */
export interface LevelupLogType {
  name: string;
  level: number;
  at: Date;
}

/** Everything one line of a capture yielded. Every field is independently optional. */
export interface CaptureFrameReadingType {
  /** Epoch milliseconds from the frame envelope — the capture's only clock. */
  atMs: number;
  wave: WaveLogParamsType | undefined;
  joined: JoinedPayloadType | undefined;
  entries: CombatlogEntryType[];
  levelupLog: LevelupLogType | undefined;
  cast: FxCastType | undefined;
  attack: FxAttackType | undefined;
  yielded: FxYieldType | undefined;
  levelup: FxLevelupType | undefined;
  heal: FxHealType | undefined;
  projectile: FxProjectileType | undefined;
  hit: FxHitType | undefined;
  /** The `notify` frame announcing a boss kill — what tells a boss run from a hunt (roadmap 50). */
  bossDefeat: BossDefeatType | undefined;
}

const DROPPED_FX_SUBTYPES = new Set<string>(V1_2_0_FX_SUBTYPES);

/** The game marks the stage boss by appending this to the wave announcement. */
const BOSS_MARKER = '(BOSS)';

/** `notify.payload.kind` for a boss kill. The other kind observed is `achievement`. */
const BOSS_NOTIFY_KIND = 'boss';

/**
 * Frames arrive as untrusted JSON, so every read goes through a record guard and bracket access —
 * `noPropertyAccessFromIndexSignature` is on, and dot access on an index signature would be a lie
 * about what the file guarantees.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(source: Record<string, unknown>, key: string): string | undefined {
  const value = source[key];

  return typeof value === 'string' ? value : undefined;
}

function readNumber(source: Record<string, unknown>, key: string): number | undefined {
  const value = source[key];

  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function readBoolean(source: Record<string, unknown>, key: string): boolean {
  return source[key] === true;
}

/** `foe` is an object — `{"kind":"mob","name":"Glooth Brigand"}` — so the display name is nested. */
function readFoeName(entry: Record<string, unknown>): string | undefined {
  const foe = entry['foe'];

  if (!isRecord(foe)) return undefined;

  const name = foe['name'];

  return typeof name === 'string' && name.length > 0 ? name : undefined;
}

function readElement(entry: Record<string, unknown>): string | undefined {
  const element = entry['el'];

  return typeof element === 'string' ? element : undefined;
}

/**
 * `potion` reports *which pool* it refilled with a boolean `mana`, while `taken` reports actual
 * numbers in `hp`/`mana`. Both land in the same two columns so "mana restored" and "hp lost" stay
 * directly summable: a mana potion writes its amount to `mana`, a health potion to `hp`.
 */
function readPotionPools(entry: Record<string, unknown>, amount: number | undefined) {
  const isMana = readBoolean(entry, 'mana');

  return {
    hp: isMana ? undefined : amount,
    mana: isMana ? amount : undefined,
  };
}

/**
 * Turns one capture's NDJSON lines into typed readings.
 *
 * Constructed directly by its caller — it is pure parsing over a wire format, with no I/O and one
 * consumer, so it gets no port and no DI token. (`capture.port.ts` has a port because it does
 * real I/O; that is the distinction, not "it is a collaborator".)
 *
 * The reader is stateful for the length of one capture, because two of the numbers the loader needs
 * are properties of the file rather than of any single line: how many lines were unusable, and which
 * userscript wrote it.
 */
export class CaptureFrameMapper {
  private skipped = 0;
  private sawAnyFx = false;
  private sawDroppedFx = false;
  private declaredVersion: string | undefined;
  private declaredFxDrop: string[] | undefined;

  /**
   * Reads one line, returning undefined for anything unusable rather than throwing.
   *
   * A capture is a recording of a live socket: the last line is routinely truncated because the
   * process was killed mid-write, and unknown frame types appear whenever the game ships a new
   * message. Neither is a reason to lose the other 260,000 lines, so both are skipped. A blank line
   * is not counted — it is whitespace, not a loss.
   */
  read(line: string): CaptureFrameReadingType | undefined {
    const frame = this.parseFrame(line);

    if (frame === undefined) {
      if (line.trim().length > 0) this.skipped += 1;

      return undefined;
    }

    const fxSubtype = this.readFxSubtype(frame);

    if (fxSubtype !== undefined) {
      this.sawAnyFx = true;
      if (DROPPED_FX_SUBTYPES.has(fxSubtype)) this.sawDroppedFx = true;
    }

    return {
      atMs: frame.t,
      wave: this.readWaveLogParams(frame),
      joined: this.readJoined(frame),
      entries: this.readCombatlogEntries(frame),
      // The levelup announcement is a `log` frame with `params.name`/`params.level`, which the
      // wave-announcement reader ignores because it has no `w`.
      levelupLog: this.readLevelupLog(frame),
      cast: this.readFxCast(frame),
      attack: this.readFxAttack(frame),
      yielded: this.readFxYield(frame),
      levelup: this.readFxLevelup(frame),
      heal: this.readFxHeal(frame),
      projectile: this.readFxProjectile(frame),
      hit: this.readFxHit(frame),
      bossDefeat: this.readBossDefeat(frame),
    };
  }

  /** Lines that were not usable JSON — a truncated tail is normal, a large count is not. */
  get skippedLines(): number {
    return this.skipped;
  }

  /**
   * Declared beats inferred.
   *
   * From userscript 2.7.0 the recorder states its version and filter in the window's first frame,
   * so this is read rather than guessed. Before that the file said nothing about itself and the
   * generation had to be inferred from which subtypes appeared: v1.3.0's `fxDrop` denylist removed
   * `effect`/`projectile`/`hit`/`death`, so seeing any of them dated a capture to v1.2.0.
   *
   * That inference is kept for the 72 captures recorded before the frame existed, and it is kept
   * *underneath* the declared value rather than beside it, because it is now known to be wrong for
   * any build whose filter changed — 2.6.0 re-enabled `projectile` and `hit`, and would be read as
   * v1.2.0 by the rule below. Deleting the inference instead would make every older capture
   * undated.
   */
  get userscriptVersion(): string | undefined {
    if (this.declaredVersion !== undefined) return this.declaredVersion;

    if (this.sawDroppedFx) return USERSCRIPT_V1_2_0;

    return this.sawAnyFx ? USERSCRIPT_V1_3_0 : undefined;
  }

  /**
   * The `fx` subtypes the recorder dropped, as the recorder itself reported them — undefined for a
   * capture older than the declaration. This is what tells a later reader whether a subtype is
   * absent because the game never sent it or because the recorder discarded it, which a version
   * number can only answer through a lookup table somebody has to keep correct.
   */
  get recorderFxDrop(): string[] | undefined {
    return this.declaredFxDrop;
  }

  private parseFrame(line: string): CaptureFrameType | undefined {
    const trimmed = line.trim();

    if (trimmed.length === 0) return undefined;

    let parsed: unknown;

    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return undefined;
    }

    if (!isRecord(parsed)) return undefined;

    const kind = readString(parsed, 'kind');
    const at = readNumber(parsed, 't');

    if (kind === undefined || at === undefined) return undefined;

    this.readRecorderConfig(kind, parsed);

    return { kind, type: readString(parsed, 'type'), payload: parsed['payload'], t: at };
  }

  /**
   * The recorder's self-description, which sits on the frame's top level rather than in `payload`
   * — so it is read here, where the parsed record is still whole, instead of from
   * `CaptureFrameType` which keeps only `kind`/`type`/`payload`/`t`.
   *
   * A malformed declaration is ignored rather than trusted: this frame is the thing later readers
   * decide what to expect from, so a half-parsed one is worse than none, and the inference below
   * still answers.
   */
  private readRecorderConfig(kind: string, parsed: Record<string, unknown>): void {
    if (kind !== 'meta' || readString(parsed, 'event') !== 'recorder-config') return;

    this.declaredVersion = readString(parsed, 'userscriptVersion') ?? this.declaredVersion;

    const dropped = parsed['fxDrop'];

    if (Array.isArray(dropped) && dropped.every((entry) => typeof entry === 'string')) {
      this.declaredFxDrop = dropped;
    }
  }

  /**
   * The wave-announcement parameters of a `log` frame, or undefined for the many `log` frames that
   * are ordinary chatter ("Boss derrotado!", loot-pouch warnings) and carry no `params` at all.
   */
  private readWaveLogParams(frame: CaptureFrameType): WaveLogParamsType | undefined {
    const params = this.logParams(frame);

    if (params === undefined) return undefined;

    const w = readNumber(params, 'w');
    const total = readNumber(params, 'total');

    if (w === undefined || total === undefined) return undefined;

    return {
      hunt: readString(params, 'hunt') ?? '',
      w,
      total,
      isBoss: (readString(params, 'boss') ?? '').includes(BOSS_MARKER),
    };
  }

  private readJoined(frame: CaptureFrameType): JoinedPayloadType | undefined {
    if (frame.type !== 'joined' || !isRecord(frame.payload)) return undefined;

    const huntId = readString(frame.payload, 'huntId');

    return huntId === undefined ? undefined : { huntId };
  }

  private readLevelupLog(frame: CaptureFrameType): LevelupLogType | undefined {
    const params = this.logParams(frame);

    if (params === undefined) return undefined;

    const name = readString(params, 'name');
    const level = readNumber(params, 'level');

    if (name === undefined || level === undefined) return undefined;

    return { name, level, at: new Date(frame.t) };
  }

  /**
   * The boss-kill announcement, or undefined for the other `notify` kinds — `achievement` is the
   * only other one in the stored captures, and a kind added later must not read as a boss.
   *
   * A `notify` with no `params.name` names nobody and is skipped: the name is the whole content of
   * this reading, and half of it is worse than none.
   */
  private readBossDefeat(frame: CaptureFrameType): BossDefeatType | undefined {
    if (frame.type !== 'notify' || !isRecord(frame.payload)) return undefined;
    if (readString(frame.payload, 'kind') !== BOSS_NOTIFY_KIND) return undefined;

    const params = frame.payload['params'];

    if (!isRecord(params)) return undefined;

    const name = readString(params, 'name');

    return name === undefined ? undefined : { name, at: new Date(frame.t) };
  }

  private logParams(frame: CaptureFrameType): Record<string, unknown> | undefined {
    if (frame.type !== 'log' || !isRecord(frame.payload)) return undefined;

    const params = frame.payload['params'];

    return isRecord(params) ? params : undefined;
  }

  /**
   * Reads the entries out of one `combatlog` frame.
   *
   * The payload is an **array** — one frame batches every line the game emitted in that tick — and
   * each entry discriminates on `k`. Entries carry no timestamp of their own, so they all inherit
   * the frame envelope's `t`; that is the instant the wave attribution uses.
   */
  private readCombatlogEntries(frame: CaptureFrameType): CombatlogEntryType[] {
    if (frame.type !== 'combatlog' || !Array.isArray(frame.payload)) return [];

    const at = new Date(frame.t);

    return frame.payload.flatMap((raw: unknown) => {
      if (!isRecord(raw)) return [];

      const k = raw['k'];
      const voc = raw['voc'];

      if (typeof k !== 'string' || typeof voc !== 'string') return [];

      const kind = combatEventKindFromGameValue(k);

      // An unrecognised kind is a game addition, not a corrupt file — skip it, never fail the load.
      if (kind === undefined) return [];

      const amount = readNumber(raw, 'amount');
      const pools =
        kind === CombatEventKind.POTION
          ? readPotionPools(raw, amount)
          : { hp: readNumber(raw, 'hp'), mana: readNumber(raw, 'mana') };

      return [
        {
          kind,
          vocation: voc,
          targetName: typeof raw['target'] === 'string' ? raw['target'] : undefined,
          foeName: readFoeName(raw),
          element: readElement(raw),
          amount,
          hp: pools.hp,
          mana: pools.mana,
          crit: readBoolean(raw, 'crit'),
          fatal: readBoolean(raw, 'fatal'),
          killed: readBoolean(raw, 'killed'),
          at,
        },
      ];
    });
  }

  /** The `t` discriminator inside an `fx` payload — `cd`, `atk`, `xp`, `levelup`, … */
  private readFxSubtype(frame: CaptureFrameType): string | undefined {
    const payload = this.fxPayload(frame);

    return payload === undefined ? undefined : readString(payload, 't');
  }

  private fxPayload(frame: CaptureFrameType): Record<string, unknown> | undefined {
    if (frame.type !== 'fx' || !isRecord(frame.payload)) return undefined;

    return frame.payload;
  }

  private readFxCast(frame: CaptureFrameType): FxCastType | undefined {
    const payload = this.fxPayload(frame);

    if (payload?.['t'] !== FX_CAST) return undefined;

    const slot = readNumber(payload, 'slot');
    const words = readString(payload, 'words');

    if (slot === undefined || words === undefined) return undefined;

    return {
      slot,
      words,
      cdMs: readNumber(payload, 'cd'),
      gcdMs: readNumber(payload, 'gcd'),
      group: readString(payload, 'group'),
      at: new Date(frame.t),
    };
  }

  private readFxAttack(frame: CaptureFrameType): FxAttackType | undefined {
    const payload = this.fxPayload(frame);

    if (payload?.['t'] !== FX_ATTACK) return undefined;

    const memberId = readNumber(payload, 'memberId');
    const intervalMs = readNumber(payload, 'cd');

    if (memberId === undefined || intervalMs === undefined) return undefined;

    return { memberId, intervalMs, at: new Date(frame.t) };
  }

  private readFxYield(frame: CaptureFrameType): FxYieldType | undefined {
    const payload = this.fxPayload(frame);
    const subtype = payload?.['t'];

    if (payload === undefined) return undefined;
    if (subtype !== FX_XP && subtype !== FX_GOLD) return undefined;

    const amount = readNumber(payload, 'amount');

    if (amount === undefined) return undefined;

    return { kind: subtype, amount, at: new Date(frame.t) };
  }

  private readFxLevelup(frame: CaptureFrameType): FxLevelupType | undefined {
    const payload = this.fxPayload(frame);

    if (payload?.['t'] !== FX_LEVELUP) return undefined;

    const memberId = readNumber(payload, 'memberId');

    if (memberId === undefined) return undefined;

    return { memberId, at: new Date(frame.t) };
  }

  private readFxHeal(frame: CaptureFrameType): FxHealType | undefined {
    const payload = this.fxPayload(frame);

    if (payload?.['t'] !== FX_HEAL) return undefined;

    const targetId = readNumber(payload, 'targetId');

    if (targetId === undefined) return undefined;

    return { targetId, amount: readNumber(payload, 'amount'), at: new Date(frame.t) };
  }

  /**
   * A projectile with no `missileId` names no ability and a projectile with no destination cannot be
   * joined to its hit, so either missing makes the whole reading worthless — skipped, never partial.
   */
  private readFxProjectile(frame: CaptureFrameType): FxProjectileType | undefined {
    const payload = this.fxPayload(frame);

    if (payload?.['t'] !== FX_PROJECTILE) return undefined;

    const missileId = readNumber(payload, 'missileId');
    const toX = readNumber(payload, 'toX');
    const toY = readNumber(payload, 'toY');

    if (missileId === undefined || toX === undefined || toY === undefined) return undefined;

    return {
      missileId,
      fromX: readNumber(payload, 'fromX') ?? toX,
      fromY: readNumber(payload, 'fromY') ?? toY,
      toX,
      toY,
      at: new Date(frame.t),
    };
  }

  /**
   * `amount` is read but not required: the tile and the target id are what this frame is kept for,
   * and a hit with no amount still says which mob was struck.
   */
  private readFxHit(frame: CaptureFrameType): FxHitType | undefined {
    const payload = this.fxPayload(frame);

    if (payload?.['t'] !== FX_HIT) return undefined;

    const targetId = readNumber(payload, 'targetId');
    const x = readNumber(payload, 'x');
    const y = readNumber(payload, 'y');

    if (targetId === undefined || x === undefined || y === undefined) return undefined;

    return {
      targetId,
      x,
      y,
      amount: readNumber(payload, 'amount'),
      crit: readBoolean(payload, 'crit'),
      element: readString(payload, 'element'),
      at: new Date(frame.t),
    };
  }
}

/** Everything one pass over a capture file yielded, before any of it is attributed. */
export interface CaptureReadingsType {
  capture: Capture;
  entries: CombatlogEntryType[];
  fx: FxReadingsType;
  /** Kept beside `fx` because the roster votes on them; they are not an attributed event kind. */
  casts: FxCastType[];
  heals: FxHealType[];
  levelups: FxLevelupType[];
  levelupLogs: LevelupLogType[];
  /**
   * The two subtypes the recorder kept from 2.6.0 and the loader dropped until roadmap 52. Empty
   * for every older capture, and empty for a capture whose `recorder_fx_drop` names them — which is
   * not the same fact, and is why the drop list is stored rather than inferred from a version.
   */
  projectiles: FxProjectileType[];
  hits: FxHitType[];
  skippedLines: number;
  /** True when the file announced no wave at all — worth one warning line, never fatal. */
  announcedNoWave: boolean;
  /** The standalone bosses the file recorded, for the operator's summary. Empty for a hunt. */
  bossNames: string[];
}

/** What identifies the capture being read. None of it comes from the file's contents. */
export interface CaptureIdentityType {
  sha256: string;
  filePath: string;
  name: string | undefined;
}

/**
 * One pass over a capture file, turning its lines into readings and its announcements into waves.
 *
 * A free function rather than a method on the loader: two commands read a capture file — the load
 * and the re-load — and parsing a wire format into domain objects is mapping, not either of them
 * (docs/naming.md, on the retired `.reader.ts`).
 */
export async function readCapture(
  lines: AsyncIterable<string>,
  identity: CaptureIdentityType,
): Promise<CaptureReadingsType> {
  const mapper = new CaptureFrameMapper();
  const announcements: WaveAnnouncementType[] = [];
  const bossDefeats: BossDefeatSignalType[] = [];
  const entries: CombatlogEntryType[] = [];
  const casts: FxCastType[] = [];
  const heals: FxHealType[] = [];
  const levelups: FxLevelupType[] = [];
  const levelupLogs: LevelupLogType[] = [];
  const projectiles: FxProjectileType[] = [];
  const hits: FxHitType[] = [];
  const fx: FxReadingsType = { casts: [], attacks: [], yields: [], levelups: [], levelupLogs: [] };
  let firstAt: number | undefined;
  let lastAt: number | undefined;
  let huntGameKey: string | undefined;
  let huntName: string | undefined;

  for await (const line of lines) {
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
      huntName = sameHunt(huntName, reading.wave.hunt);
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
    if (reading.projectile !== undefined) projectiles.push(reading.projectile);
    if (reading.hit !== undefined) hits.push(reading.hit);

    if (reading.levelup !== undefined) {
      levelups.push(reading.levelup);
      fx.levelups.push(reading.levelup);
    }

    if (reading.yielded !== undefined) {
      fx.yields.push({
        kind: reading.yielded.kind === FX_XP ? YieldKind.XP : YieldKind.GOLD,
        amount: reading.yielded.amount,
        at: reading.yielded.at,
      });
    }
  }

  if (firstAt === undefined) {
    throw new BadRequestException('Capture file contains no readable frames');
  }

  const kind = Capture.inferKind(bossDefeats, announcements);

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

  const startedAt = new Date(firstAt);

  return {
    capture: Capture.create({
      fileSha256: identity.sha256,
      kind,
      name: identity.name,
      filePath: identity.filePath,
      userscriptVersion: mapper.userscriptVersion,
      recorderFxDrop: mapper.recorderFxDrop,
      huntGameKey,
      huntName,
      startedAt,
      endedAt: lastAt === undefined ? undefined : new Date(lastAt),
      waves:
        kind === CaptureKind.BOSS_RUN
          ? Capture.segmentBossRun(startedAt, bossDefeats, announcements)
          : Capture.segment(announcements),
    }),
    entries,
    fx,
    casts,
    heals,
    levelups,
    levelupLogs,
    projectiles,
    hits,
    skippedLines: mapper.skippedLines,
    announcedNoWave: announcements.length === 0 && kind === CaptureKind.HUNT,
    bossNames: kind === CaptureKind.BOSS_RUN ? bossDefeats.map((defeat) => defeat.name) : [],
  };
}

/**
 * The hunt name a wave announcement carries, checked against the one already read.
 *
 * `hunt` is empty for a wave frame that omitted the param, which names nothing and is ignored. Two
 * announcements naming different hunts mean the window straddles a hunt change: its waves and
 * events have no single correct hunt, and mis-attributing them is worse than losing the recording.
 */
function sameHunt(current: string | undefined, announced: string): string | undefined {
  if (announced === '') return current;

  if (current !== undefined && current !== announced) {
    throw new BadRequestException(
      `Capture spans two hunts: wave announcements name both "${current}" and "${announced}"`,
    );
  }

  return announced;
}

/**
 * What the `fx` channel added to one `combatlog` entry, once the whole file has been read.
 *
 * Separate from the entry because none of it is a property of the entry: the per-mob id and the
 * source both come from the `fx.hit` this line pairs with, and finding that hit needs every frame
 * in the capture. Every field is independently absent — a hit can be identified without its source
 * being known, which is the melee case.
 */
export interface CombatEventSourceType {
  foeInstanceId: number | undefined;
  sourceKind: CombatSourceKind | undefined;
  abilityId: number | undefined;
}

/**
 * Narrows the raw strings onto the domain enums, or undefined when the game used a value we lack.
 *
 * The `fx`-derived half comes from the caller for the reason above; omitting it produces exactly
 * the unattributed row every pre-2.6.0 capture already writes.
 */
export function toCombatEvent(
  entry: CombatlogEntryType,
  source?: CombatEventSourceType,
): CombatEvent | undefined {
  const vocation = (Object.values(Vocation) as string[]).includes(entry.vocation)
    ? (entry.vocation as Vocation)
    : undefined;

  if (vocation === undefined) return undefined;

  const element = (Object.values(Element) as string[]).includes(entry.element ?? '')
    ? (entry.element as Element)
    : undefined;

  return CombatEvent.create({
    kind: entry.kind,
    vocation,
    foeName: entry.foeName,
    foeInstanceId: source?.foeInstanceId,
    sourceKind: source?.sourceKind,
    abilityId: source?.abilityId,
    element,
    amount: entry.amount,
    hp: entry.hp,
    mana: entry.mana,
    crit: entry.crit,
    fatal: entry.fatal,
    killed: entry.killed,
    at: entry.at,
  });
}
