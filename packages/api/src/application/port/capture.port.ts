export const CAPTURE_PORT = Symbol('CapturePort');

export interface StoredCaptureType {
  /** The file's sha256, computed while it was being stored — the capture's natural key. */
  sha256: string;
  /** Where the bytes now live, recorded on the capture row so drops stay re-derivable. */
  path: string;
}

/**
 * Where raw capture files live, and how they are read back.
 *
 * Both halves are behind one interface on purpose: a 37 MB file must never be held in memory, so
 * the only supported read is a line stream, and moving to S3 later is a new class plus a provider
 * swap with no call-site change (roadmap 04 blocker, resolved).
 *
 * Two address spaces, deliberately separate. A **stored** capture is content-addressed by its
 * sha256 and kept forever. A **temp** file is a recording window still being written to, addressed
 * by the uuid that window was minted with. The uuid is a filename and nothing else — it is never
 * persisted, and a temp file is deleted the moment its bytes are safely content-addressed.
 */
export interface CapturePort {
  /**
   * Copies a capture into storage under its own sha256, returning that hash and the stored path.
   * Storing the same file twice is idempotent — the content addresses itself.
   */
  store(sourcePath: string): Promise<StoredCaptureType>;

  /** Streams a stored capture back one line at a time. */
  readLines(sha256: string): AsyncIterable<string>;

  /**
   * Appends NDJSON lines to a recording window's temp file, creating it if this is the first
   * batch. Nothing is parsed — the bytes are taken as given until the window closes.
   */
  appendTemp(uuid: string, lines: string[]): Promise<void>;

  /** Deletes a window's temp file. A uuid with no file is not an error. */
  deleteTemp(uuid: string): Promise<void>;

  /**
   * Where a window's temp file lives, so the loader can hand it to `store()` without ever being
   * told a path from outside.
   */
  tempPathFor(uuid: string): string;

  /**
   * Deletes every temp file, and returns how many there were. Called on boot: a window whose
   * in-memory state died with the process is unfinishable, so its file is disregarded rather than
   * recovered.
   */
  sweepTemp(): Promise<number>;
}
