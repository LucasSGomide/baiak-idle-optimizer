import { BadRequestException } from '@nestjs/common';

import type { Wave } from '../entity/wave.entity';

export interface CapturePropsType {
  /** The file's sha256 — its natural key. Re-loading the same file is a no-op, not a duplicate. */
  fileSha256: string;
  /** Where the raw NDJSON now lives, so anything the loader dropped stays re-derivable. */
  filePath: string;
  /**
   * Inferred from the frames present, not declared by the file: v1.2.0 still emits the
   * `effect`/`projectile`/`hit`/`death` subtypes that v1.3.0's denylist drops. Undefined when the
   * capture is too short to tell.
   */
  userscriptVersion: string | undefined;
  /** Joins onto `hunt.game_key` (`glooth-cave`), from the `joined` frame. */
  huntGameKey: string | undefined;
  startedAt: Date;
  endedAt: Date | undefined;
  waves: Wave[];
}

const SHA256_PATTERN = /^[0-9a-f]{64}$/;

/**
 * One loaded NDJSON capture and the waves it was cut into. The aggregate spans both because they
 * are always persisted together — a capture without its waves cannot attribute a single event.
 */
export class Capture {
  private constructor(private readonly props: CapturePropsType) {}

  static create(props: CapturePropsType): Capture {
    if (!SHA256_PATTERN.test(props.fileSha256)) {
      throw new BadRequestException('Capture file sha256 must be 64 lowercase hex characters');
    }

    if (props.endedAt !== undefined && props.endedAt < props.startedAt) {
      throw new BadRequestException('Capture ended before it started');
    }

    return new Capture(props);
  }

  get fileSha256(): string {
    return this.props.fileSha256;
  }

  get filePath(): string {
    return this.props.filePath;
  }

  get userscriptVersion(): string | undefined {
    return this.props.userscriptVersion;
  }

  get huntGameKey(): string | undefined {
    return this.props.huntGameKey;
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
   * Events from before the first `log` frame belong to no wave and are dropped by the caller rather
   * than being attached to wave 1, which would silently inflate it.
   */
  waveAt(at: Date): Wave | undefined {
    return this.props.waves.find((wave) => wave.contains(at));
  }
}
