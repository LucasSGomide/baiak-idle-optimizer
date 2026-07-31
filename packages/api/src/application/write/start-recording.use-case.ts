import { Inject, Injectable } from '@nestjs/common';

import {
  DEFAULT_RECORDING_SECONDS,
  RECORDING_WINDOW_PORT,
  type RecordingWindowPort,
  type RecordingWindowType,
} from '../port/recording-window.port';

/**
 * Opens a recording window: a uuid, a temp file waiting for its first batch, and an armed
 * deadline. A second start while one is open is the port's 409, not a silent takeover — the open
 * window's frames are somebody's hunt.
 */
@Injectable()
export class StartRecordingUseCase {
  // The explicit @Inject keeps the class a value import — `import type` would erase the
  // constructor metadata Nest resolves the dependency from.
  constructor(@Inject(RECORDING_WINDOW_PORT) private readonly windows: RecordingWindowPort) {}

  execute(durationSeconds?: number, name?: string): RecordingWindowType {
    return this.windows.open(durationSeconds ?? DEFAULT_RECORDING_SECONDS, name);
  }
}
