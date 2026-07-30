import { Inject, Injectable } from '@nestjs/common';

import {
  RECORDING_WINDOW_PORT,
  type RecordingCloseType,
  type RecordingWindowPort,
} from '../port/recording-window.port';

/**
 * Stops the open window early. The same close the expiry timer performs — stopping is only a way
 * of bringing the deadline forward, never a second way of finalising.
 */
@Injectable()
export class StopRecordingUseCase {
  // The explicit @Inject keeps the class a value import — `import type` would erase the
  // constructor metadata Nest resolves the dependency from.
  constructor(@Inject(RECORDING_WINDOW_PORT) private readonly windows: RecordingWindowPort) {}

  async execute(): Promise<RecordingCloseType> {
    return await this.windows.close();
  }
}
