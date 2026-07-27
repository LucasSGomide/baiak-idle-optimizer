import type { CaptureFrameType } from './capture-frame.type';

/** The `fx` subtypes this loader turns into rows. Everything else is skipped, never fatal. */
export const FX_CAST = 'cd';
export const FX_ATTACK = 'atk';
export const FX_XP = 'xp';
export const FX_GOLD = 'gold';
export const FX_LEVELUP = 'levelup';
export const FX_HEAL = 'heal';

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readNumber(source: Record<string, unknown>, key: string): number | undefined {
  const value = source[key];

  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function readString(source: Record<string, unknown>, key: string): string | undefined {
  const value = source[key];

  return typeof value === 'string' ? value : undefined;
}

/** The `fx` payload, or undefined when the frame is not an `fx`. */
function fxPayload(frame: CaptureFrameType): Record<string, unknown> | undefined {
  if (frame.type !== 'fx' || !isRecord(frame.payload)) return undefined;

  return frame.payload;
}

export function readFxCast(frame: CaptureFrameType): FxCastType | undefined {
  const payload = fxPayload(frame);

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

export function readFxAttack(frame: CaptureFrameType): FxAttackType | undefined {
  const payload = fxPayload(frame);

  if (payload?.['t'] !== FX_ATTACK) return undefined;

  const memberId = readNumber(payload, 'memberId');
  const intervalMs = readNumber(payload, 'cd');

  if (memberId === undefined || intervalMs === undefined) return undefined;

  return { memberId, intervalMs, at: new Date(frame.t) };
}

export function readFxYield(frame: CaptureFrameType): FxYieldType | undefined {
  const payload = fxPayload(frame);
  const subtype = payload?.['t'];

  if (payload === undefined) return undefined;
  if (subtype !== FX_XP && subtype !== FX_GOLD) return undefined;

  const amount = readNumber(payload, 'amount');

  if (amount === undefined) return undefined;

  return { kind: subtype, amount, at: new Date(frame.t) };
}

export function readFxLevelup(frame: CaptureFrameType): FxLevelupType | undefined {
  const payload = fxPayload(frame);

  if (payload?.['t'] !== FX_LEVELUP) return undefined;

  const memberId = readNumber(payload, 'memberId');

  if (memberId === undefined) return undefined;

  return { memberId, at: new Date(frame.t) };
}

export function readFxHeal(frame: CaptureFrameType): FxHealType | undefined {
  const payload = fxPayload(frame);

  if (payload?.['t'] !== FX_HEAL) return undefined;

  const targetId = readNumber(payload, 'targetId');

  if (targetId === undefined) return undefined;

  return { targetId, amount: readNumber(payload, 'amount'), at: new Date(frame.t) };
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

export function readLevelupLog(frame: CaptureFrameType): LevelupLogType | undefined {
  if (frame.type !== 'log' || !isRecord(frame.payload)) return undefined;

  const params = frame.payload['params'];

  if (!isRecord(params)) return undefined;

  const name = readString(params, 'name');
  const level = readNumber(params, 'level');

  if (name === undefined || level === undefined) return undefined;

  return { name, level, at: new Date(frame.t) };
}
