export const CAPTURE_STORAGE = Symbol('CaptureStorage');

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
 */
export interface CaptureStorage {
  /**
   * Copies a capture into storage under its own sha256, returning that hash and the stored path.
   * Storing the same file twice is idempotent — the content addresses itself.
   */
  store(sourcePath: string): Promise<StoredCaptureType>;

  /** Streams a stored capture back one line at a time. */
  readLines(sha256: string): AsyncIterable<string>;
}
