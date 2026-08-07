/**
 * The capture wire format, as `tools/socket-capture` writes it: one JSON object per line, each a
 * envelope around a game message.
 *
 * ```json
 * {"kind":"msg","socket":1,"type":"fx","payload":{…},"seq":9,"t":1784940243911}
 * ```
 *
 * Only the fields the loader reads are typed. The rest of the envelope (`socket`, `seq`) is real but
 * unused, and payloads are deliberately `unknown` — every reader narrows what it needs and skips
 * what it does not recognise, so a new game message can never fail a load.
 */
export interface CaptureFrameType {
  /** `meta` and `protocol` are the recorder's own bookkeeping; `msg` is game traffic. */
  kind: string;
  /** Present on `kind: "msg"` only — `log`, `fx`, `combatlog`, `joined`, … */
  type?: string | undefined;
  payload?: unknown;
  /** Epoch milliseconds. Every event in the file is timestamped by its envelope, not its payload. */
  t: number;
}

/** `log` frame payload — wave announcements arrive as a template plus its parameters. */
export interface WaveLogParamsType {
  hunt: string;
  w: number;
  total: number;
  /** The game marks the stage boss by appending `" (BOSS)"` to the announcement. */
  isBoss: boolean;
}

/**
 * A `notify` frame with `payload.kind: "boss"` — `{"kind":"boss","text":"{name} derrotado!",
 * "params":{"name":"Rupture"}}`. The game emits exactly one per boss killed, on the instant of the
 * kill, for both the stage boss of a hunt and a standalone boss run.
 *
 * The name is what tells the two apart, and the convention holds across all 95 stored captures: a
 * stage boss is the wave's monster with `" Boss"` appended (`Draken Warmaster Boss`), a standalone
 * boss is named outright (`Rupture`). Deciding what that means is `Capture`'s job, not this file's.
 */
export interface BossDefeatType {
  name: string;
  at: Date;
}

/** `joined` frame payload — `{huntId, wave, group}`; one hunt per capture observed so far. */
export interface JoinedPayloadType {
  huntId: string;
}

/**
 * The `fx` subtypes v1.3.0's `fxDrop` denylist removed. Their presence dates a capture to v1.2.0;
 * because it is a denylist, an unknown *new* subtype survives into the file and must not be fatal.
 */
export const V1_2_0_FX_SUBTYPES = ['effect', 'projectile', 'hit', 'death'] as const;

export const USERSCRIPT_V1_2_0 = '1.2.0';
export const USERSCRIPT_V1_3_0 = '1.3.0';
