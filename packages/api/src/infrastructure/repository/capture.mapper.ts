import { Capture } from '../../domain/aggregate/capture.aggregate';
import { BOSS_PHASE_CYCLE, BOSS_PHASE_WAVE_NO, Wave } from '../../domain/entity/wave.entity';
import type { CombatEvent } from '../../domain/entity/combat-event.entity';
import type {
  AttackTick,
  CastEvent,
  LevelupEvent,
  SpellGroup,
  YieldEvent,
  YieldKind,
} from '../../domain/entity/fx-event.entity';
import type { CaptureKind } from '../../domain/value-object/capture-kind.enum';
import type { CombatEventKind } from '../../domain/value-object/combat-event-kind.enum';
import type { CombatSourceKind } from '../../domain/value-object/combat-source-kind.enum';
import type { Element } from '../../domain/value-object/element.enum';

/**
 * Domain ↔ row mapping for captures (gotcha #3). Deliberately structural rather than importing the
 * Drizzle schema's inferred insert types: the domain must stay free of persistence, and the
 * repository is the one place allowed to know both shapes.
 */
export interface CaptureRowValuesType {
  fileSha256: string;
  /** The domain enum, not `string` — its values are byte-identical to the Postgres enum by design. */
  kind: CaptureKind;
  name: string | null;
  filePath: string;
  userscriptVersion: string | null;
  recorderFxDrop: string[] | null;
  startedAt: Date;
  endedAt: Date | null;
}

export interface WaveRowValuesType {
  captureId: number;
  cycle: number;
  waveNo: number;
  isBoss: boolean;
  startedAt: Date;
  endedAt: Date | null;
}

export function toCaptureValues(capture: Capture): CaptureRowValuesType {
  return {
    fileSha256: capture.fileSha256,
    kind: capture.kind,
    name: capture.name ?? null,
    filePath: capture.filePath,
    userscriptVersion: capture.userscriptVersion ?? null,
    recorderFxDrop: capture.recorderFxDrop ?? null,
    startedAt: capture.startedAt,
    endedAt: capture.endedAt ?? null,
  };
}

export interface CombatEventRowValuesType {
  waveId: number;
  characterId: number;
  /** The healed party member on `healOther`; null on every other kind and on an unknown name. */
  targetCharacterId: number | null;
  /**
   * The domain enums, not `string` — their values are byte-identical to the Postgres enums by
   * design, and typing them here is what makes that equivalence checkable at the insert site.
   */
  kind: CombatEventKind;
  foeName: string | null;
  monsterId: number | null;
  /** The game's per-mob id, straight off the aggregate — nothing resolves it, it references nothing. */
  foeInstanceId: number | null;
  /**
   * What produced the hit, and the `missile_ability` row that said so. Both null together, and null
   * whenever the source could not be recorded — melee, or a capture older than the frames.
   */
  sourceKind: CombatSourceKind | null;
  abilityId: number | null;
  element: Element | null;
  amount: number | null;
  hp: number | null;
  mana: number | null;
  crit: boolean;
  fatal: boolean;
  killed: boolean;
  at: Date;
}

/**
 * `monsterId` comes from the caller because resolving it is a bulk lookup over the capture's
 * distinct foe names — doing it per row would be 34,000 queries. A name with no reference row (boss
 * variants append ` Boss`) keeps `foeName` and leaves `monsterId` null.
 */
export function toCombatEventValues(
  event: CombatEvent,
  waveId: number,
  characterId: number,
  monsterId: number | null,
  targetCharacterId: number | undefined,
): CombatEventRowValuesType {
  return {
    waveId,
    characterId,
    targetCharacterId: targetCharacterId ?? null,
    kind: event.kind,
    foeName: event.foeName ?? null,
    monsterId,
    foeInstanceId: event.foeInstanceId ?? null,
    sourceKind: event.sourceKind ?? null,
    abilityId: event.abilityId ?? null,
    element: event.element ?? null,
    amount: event.amount ?? null,
    hp: event.hp ?? null,
    mana: event.mana ?? null,
    crit: event.crit,
    fatal: event.fatal,
    killed: event.killed,
    at: event.at,
  };
}

export interface CastEventRowValuesType {
  waveId: number;
  characterId: number | null;
  words: string;
  cdMs: number | null;
  gcdMs: number | null;
  groupName: SpellGroup | null;
  at: Date;
}

export function toCastEventValues(
  event: CastEvent,
  waveId: number,
  characterId: number | undefined,
): CastEventRowValuesType {
  return {
    waveId,
    characterId: characterId ?? null,
    words: event.words,
    cdMs: event.cdMs ?? null,
    gcdMs: event.gcdMs ?? null,
    groupName: event.group ?? null,
    at: event.at,
  };
}

export interface AttackTickRowValuesType {
  waveId: number;
  characterId: number | null;
  intervalMs: number;
  at: Date;
}

export function toAttackTickValues(
  event: AttackTick,
  waveId: number,
  characterId: number | undefined,
): AttackTickRowValuesType {
  return {
    waveId,
    characterId: characterId ?? null,
    intervalMs: event.intervalMs,
    at: event.at,
  };
}

export interface YieldEventRowValuesType {
  waveId: number;
  /** Always null today — `fx.xp`/`fx.gold` carry no member (see the schema comment). */
  characterId: number | null;
  kind: YieldKind;
  amount: number;
  at: Date;
}

export function toYieldEventValues(event: YieldEvent, waveId: number): YieldEventRowValuesType {
  return {
    waveId,
    characterId: null,
    kind: event.kind,
    amount: event.amount,
    at: event.at,
  };
}

export interface LevelupEventRowValuesType {
  waveId: number;
  characterId: number | null;
  level: number | null;
  at: Date;
}

export function toLevelupEventValues(
  event: LevelupEvent,
  waveId: number,
  characterId: number | undefined,
): LevelupEventRowValuesType {
  return {
    waveId,
    characterId: characterId ?? null,
    level: event.level ?? null,
    at: event.at,
  };
}

/**
 * Rows back into the aggregate, structurally typed rather than by importing the Drizzle schema's
 * inferred select types — same reason as every `to*Values` above (gotcha #3).
 *
 * Only what identifies a capture is rebuilt: the sha256 dedupe check is this method's whole
 * purpose, and re-reading 34,000 combat events to answer "have I seen this file" would be absurd.
 */
export interface CaptureRowType {
  /** The stored row's id, carried onto the aggregate so a read is identified like a write. */
  id: number;
  fileSha256: string;
  kind: CaptureKind;
  name: string | null;
  filePath: string;
  userscriptVersion: string | null;
  recorderFxDrop: string[] | null;
  startedAt: Date;
  endedAt: Date | null;
}

export interface WaveRowType {
  cycle: number;
  waveNo: number;
  isBoss: boolean;
  startedAt: Date;
  endedAt: Date | null;
}

export function toCapture(
  row: CaptureRowType,
  huntRow: { gameKey: string; name: string } | null | undefined,
  waves: WaveRowType[],
): Capture {
  const rebuilt = Capture.create({
    fileSha256: row.fileSha256,
    kind: row.kind,
    name: row.name ?? undefined,
    filePath: row.filePath,
    userscriptVersion: row.userscriptVersion ?? undefined,
    recorderFxDrop: row.recorderFxDrop ?? undefined,
    huntGameKey: huntRow?.gameKey,
    huntName: huntRow?.name,
    startedAt: row.startedAt,
    endedAt: row.endedAt ?? undefined,
    waves: waves.map((each) => toWave(each)),
  });

  rebuilt.assignId(row.id);

  return rebuilt;
}

/**
 * One stored wave row back into the domain.
 *
 * A boss run's synthetic phase carries `cycle = 0, wave_no = 0` — a sentinel `Wave.create` rejects,
 * because its 1-based guards exist to catch a misread announcement. The phase is not an
 * announcement, so it comes back through its own factory. Reading a boss capture at all goes
 * through here, `capture:reload` included.
 */
function toWave(row: WaveRowType): Wave {
  if (row.cycle === BOSS_PHASE_CYCLE && row.waveNo === BOSS_PHASE_WAVE_NO) {
    return Wave.bossPhase({ startedAt: row.startedAt, endedAt: row.endedAt ?? undefined });
  }

  return Wave.create({
    cycle: row.cycle,
    waveNo: row.waveNo,
    isBoss: row.isBoss,
    startedAt: row.startedAt,
    endedAt: row.endedAt ?? undefined,
  });
}

export function toWaveValues(wave: Wave, captureId: number): WaveRowValuesType {
  return {
    captureId,
    cycle: wave.cycle,
    waveNo: wave.waveNo,
    isBoss: wave.isBoss,
    startedAt: wave.startedAt,
    endedAt: wave.endedAt ?? null,
  };
}
