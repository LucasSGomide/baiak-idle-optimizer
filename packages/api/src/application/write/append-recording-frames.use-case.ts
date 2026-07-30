import { ConflictException, Inject, Injectable } from '@nestjs/common';

import { CAPTURE_PORT, type CapturePort } from '../port/capture.port';
import { RECORDING_WINDOW_PORT, type RecordingWindowPort } from '../port/recording-window.port';

/**
 * Appends a batch of frames to the open window's temp file.
 *
 * Nothing is parsed here, or anywhere, until the window closes: `Capture.segment` needs every
 * announcement at once and `Roster.resolve` votes over every signal in the file, so a frame's
 * meaning is not knowable while frames are still arriving. Each frame goes back out as the one
 * line of JSON it came in as.
 *
 * No window open is a 409. The userscript gates and posts nothing before Record is pressed, so in
 * practice this fires only when a window closed under a page that had not polled yet.
 */
@Injectable()
export class AppendRecordingFramesUseCase {
  // The explicit @Inject keeps the class a value import — `import type` would erase the
  // constructor metadata Nest resolves the dependency from.
  constructor(
    @Inject(RECORDING_WINDOW_PORT) private readonly windows: RecordingWindowPort,
    @Inject(CAPTURE_PORT) private readonly storage: CapturePort,
  ) {}

  async execute(frames: Record<string, unknown>[]): Promise<{ uuid: string; appended: number }> {
    const window = this.windows.current();

    if (window === undefined) {
      throw new ConflictException('No recording window is open');
    }

    await this.storage.appendTemp(
      window.uuid,
      frames.map((frame) => JSON.stringify(frame)),
    );

    return { uuid: window.uuid, appended: frames.length };
  }
}
