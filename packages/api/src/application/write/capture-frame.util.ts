import type { CaptureFrameType, JoinedPayloadType, WaveLogParamsType } from './capture-frame.type';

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

/**
 * Parses one NDJSON line, returning undefined for anything unusable rather than throwing.
 *
 * A capture is a recording of a live socket: the last line is routinely truncated because the
 * process was killed mid-write, and unknown frame types appear whenever the game ships a new
 * message. Neither is a reason to lose the other 260,000 lines, so both are skipped (task 01).
 */
export function parseFrame(line: string): CaptureFrameType | undefined {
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

  return {
    kind,
    type: readString(parsed, 'type'),
    payload: parsed['payload'],
    t: at,
  };
}

/**
 * The wave-announcement parameters of a `log` frame, or undefined for the many `log` frames that
 * are ordinary chatter ("Boss derrotado!", loot-pouch warnings) and carry no `params` at all.
 */
export function readWaveLogParams(frame: CaptureFrameType): WaveLogParamsType | undefined {
  if (frame.type !== 'log' || !isRecord(frame.payload)) return undefined;

  const params = frame.payload['params'];

  if (!isRecord(params)) return undefined;

  const w = readNumber(params, 'w');
  const total = readNumber(params, 'total');

  if (w === undefined || total === undefined) return undefined;

  return {
    hunt: readString(params, 'hunt') ?? '',
    w,
    total,
    boss: readString(params, 'boss') ?? '',
  };
}

export function readJoined(frame: CaptureFrameType): JoinedPayloadType | undefined {
  if (frame.type !== 'joined' || !isRecord(frame.payload)) return undefined;

  const huntId = readString(frame.payload, 'huntId');

  return huntId === undefined ? undefined : { huntId };
}

/** The `t` discriminator inside an `fx` payload — `cd`, `atk`, `xp`, `levelup`, … */
export function readFxSubtype(frame: CaptureFrameType): string | undefined {
  if (frame.type !== 'fx' || !isRecord(frame.payload)) return undefined;

  return readString(frame.payload, 't');
}
