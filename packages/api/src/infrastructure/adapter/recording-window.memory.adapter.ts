import { randomUUID } from 'node:crypto';

import type { OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConflictException, Inject, Injectable, Logger } from '@nestjs/common';

import { CAPTURE_PORT, type CapturePort } from '../../application/port/capture.port';
import type {
  RecordingCloseType,
  RecordingWindowPort,
  RecordingWindowType,
} from '../../application/port/recording-window.port';
import { LoadCaptureUseCase } from '../../application/write/load-capture.use-case';
import type { AppDatabase } from '../../config/modules/database.module';
import { DATABASE, withTransaction } from '../../config/modules/database.module';

/**
 * The single open window, held in memory, with a `setTimeout` for its deadline.
 *
 * It lives in `infrastructure/` rather than beside the use cases that call it because the expiry
 * path has to reach the loader: a use case may never import another use case (gotcha #4), so the
 * class that owns the timer cannot be one. That also puts the transaction here — the timer fires
 * with no request, so nothing has opened one for it.
 *
 * Both ways a window ends go through `close()`. There is no second finalisation path to keep in
 * step with this one.
 */
@Injectable()
export class InMemoryRecordingWindowAdapter
  implements RecordingWindowPort, OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(InMemoryRecordingWindowAdapter.name);

  private window: RecordingWindowType | undefined;
  private deadline: NodeJS.Timeout | undefined;

  // The explicit @Inject keeps the class a value import — `import type` would erase the
  // constructor metadata Nest resolves the dependency from.
  constructor(
    @Inject(CAPTURE_PORT) private readonly storage: CapturePort,
    @Inject(LoadCaptureUseCase) private readonly loadCaptureUseCase: LoadCaptureUseCase,
    @Inject(DATABASE) private readonly db: AppDatabase,
  ) {}

  /**
   * A window whose in-memory state died with the previous process is unfinishable — nothing knows
   * it existed — so its file is discarded rather than recovered.
   */
  async onApplicationBootstrap(): Promise<void> {
    await this.storage.sweepTemp();
  }

  /** A shutdown mid-window loses the window; the file goes with it on the next boot's sweep. */
  onApplicationShutdown(): void {
    this.disarm();
  }

  open(durationSeconds: number, name?: string): RecordingWindowType {
    if (this.window !== undefined) {
      throw new ConflictException('A recording window is already open');
    }

    const startedAt = new Date();
    const window: RecordingWindowType = {
      uuid: randomUUID(),
      startedAt,
      expiresAt: new Date(startedAt.getTime() + durationSeconds * 1_000),
      // An operator who left the field blank means "no name", which is null on the row — never an
      // empty string, which would read as a name nobody can see.
      name: name === undefined || name.trim() === '' ? undefined : name.trim(),
    };

    this.window = window;
    this.deadline = setTimeout(() => {
      void this.closeOnDeadline();
    }, durationSeconds * 1_000);
    // Nothing should be kept alive by a recording window — a process that is otherwise done
    // exiting must not wait ten minutes for a timer.
    this.deadline.unref();

    this.logger.log('Recording window opened', { uuid: window.uuid, durationSeconds });

    return window;
  }

  current(): RecordingWindowType | undefined {
    return this.window;
  }

  async close(): Promise<RecordingCloseType> {
    const window = this.take();

    // No request behind a timer expiry, and the stop route's interceptor has already opened one —
    // `withTransaction` joins an ambient transaction rather than nesting, so both paths are safe.
    const result = await withTransaction(
      this.db,
      async () => await this.loadCaptureUseCase.execute(window.uuid, window.name),
    );

    this.logger.log('Recording window closed', {
      uuid: window.uuid,
      captureId: result.captureId,
      alreadyLoaded: result.alreadyLoaded,
    });

    return {
      uuid: window.uuid,
      captureId: result.captureId,
      waveCount: result.waveCount,
      combatEventCount: result.combatEventCount,
      skippedLines: result.skippedLines,
      droppedEvents: result.droppedEvents,
      alreadyLoaded: result.alreadyLoaded,
    };
  }

  /**
   * Claims the open window synchronously, before anything is awaited, so a stop racing the timer
   * cannot load the same uuid twice — the loser finds no window and gets a 409.
   */
  private take(): RecordingWindowType {
    const window = this.window;

    if (window === undefined) {
      throw new ConflictException('No recording window is open');
    }

    this.window = undefined;
    this.disarm();

    return window;
  }

  private disarm(): void {
    if (this.deadline !== undefined) {
      clearTimeout(this.deadline);
      this.deadline = undefined;
    }
  }

  /**
   * The timer has nobody to throw to, so a failed load is logged and the window still ends. The
   * frames are not lost: `store()` content-addressed them before anything was parsed.
   */
  private async closeOnDeadline(): Promise<void> {
    try {
      await this.close();
    } catch (error) {
      this.logger.error('Recording window failed to finalise on its deadline', { error });
    }
  }
}
