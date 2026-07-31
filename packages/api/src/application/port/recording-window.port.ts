export const RECORDING_WINDOW_PORT = Symbol('RecordingWindowPort');

/** How long a window runs when the caller does not say. Ten minutes of hunting is one measurement. */
export const DEFAULT_RECORDING_SECONDS = 600;

/** An open recording window, as everything outside the holder sees it. */
export interface RecordingWindowType {
  /** The temp filename this window's frames are accumulating under. Never persisted. */
  uuid: string;
  startedAt: Date;
  /** When the server-side timer will close this window on its own. */
  expiresAt: Date;
  /**
   * The operator's label for the run, given at record time. Rides on the in-memory slot rather
   * than being stored anywhere: it only has to survive until `close()` hands it to the loader.
   */
  name: string | undefined;
}

/**
 * What closing a window produced. A deliberate re-statement of the loader's result rather than a
 * re-export of it: `application/port` may not import `application/write` (gotcha #4's rule), and
 * the port is the contract, not the loader.
 */
export interface RecordingCloseType {
  uuid: string;
  captureId: number | undefined;
  waveCount: number;
  combatEventCount: number;
  skippedLines: number;
  droppedEvents: number;
  /** True when these exact bytes were already stored, so nothing was written. */
  alreadyLoaded: boolean;
}

/**
 * The one open recording window, and the deadline that closes it.
 *
 * At most one window exists at a time — one game page, one hunt, one measurement — so this holds a
 * single slot rather than a map. The deadline is enforced here, by the server, not by the browser:
 * a tab closed mid-hunt still finalises.
 *
 * The state is in memory, which is the whole reason recording only works against an API running on
 * the machine you hunt from. That is the accepted scope; the deployed story stays
 * `docs/explorations/05-deployed-capture-ingestion.md`.
 */
export interface RecordingWindowPort {
  /** Mints a uuid and arms the deadline. Throws when a window is already open. */
  open(durationSeconds: number, name?: string): RecordingWindowType;

  /** The open window, or `undefined` when nothing is recording. */
  current(): RecordingWindowType | undefined;

  /**
   * Closes the open window and loads what it recorded. The stop button and the expiry timer both
   * land here, so there is exactly one close. Throws when no window is open.
   */
  close(): Promise<RecordingCloseType>;
}
