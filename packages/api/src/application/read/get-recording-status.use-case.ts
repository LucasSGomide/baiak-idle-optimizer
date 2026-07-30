import { Inject, Injectable } from '@nestjs/common';

import {
  RECORDING_WINDOW_PORT,
  type RecordingWindowPort,
  type RecordingWindowType,
} from '../port/recording-window.port';

/**
 * Whether anything is recording, and until when.
 *
 * This is what the widget renders from, rather than from its own clock: the window can end on the
 * server without the page knowing — a deadline reached, or an API restarted — and a poll is how
 * the script learns to stop posting.
 */
@Injectable()
export class GetRecordingStatusUseCase {
  // The explicit @Inject keeps the class a value import — `import type` would erase the
  // constructor metadata Nest resolves the dependency from.
  constructor(@Inject(RECORDING_WINDOW_PORT) private readonly windows: RecordingWindowPort) {}

  execute(): RecordingWindowType | undefined {
    return this.windows.current();
  }
}
