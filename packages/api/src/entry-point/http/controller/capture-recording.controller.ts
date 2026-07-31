import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Inject, Post } from '@nestjs/common';
import {
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { GetRecordingStatusUseCase } from '../../../application/read/get-recording-status.use-case';
import { AppendRecordingFramesUseCase } from '../../../application/write/append-recording-frames.use-case';
import { SnapshotCharactersUseCase } from '../../../application/write/snapshot-characters.use-case';
import { StartRecordingUseCase } from '../../../application/write/start-recording.use-case';
import { StopRecordingUseCase } from '../../../application/write/stop-recording.use-case';
import { SkipTransaction } from '../decorator/skip-transaction.decorator';
import { RecordingClosedResponseDto } from '../dto/recording-closed-response.dto';
import { RecordingFramesDto } from '../dto/recording-frames.dto';
import { RecordingStatusResponseDto } from '../dto/recording-status-response.dto';
import { StartRecordingDto } from '../dto/start-recording.dto';
import { toRecordingClosedResponse, toRecordingStatusResponse } from '../mapper/recording.mapper';

/**
 * What replaces the Python sink: the game page starts a window, posts frames into it and stops it,
 * and the API owns storage, the deadline and the load.
 *
 * The whole surface only works against an API running on the machine you hunt from — the window
 * lives in one process's memory and its frames in that machine's temp folder. That is deliberate
 * scope, not an oversight; `docs/explorations/05-deployed-capture-ingestion.md` is the other story.
 */
@ApiTags('captures')
@Controller('captures/recording')
export class CaptureRecordingController {
  // The explicit @Inject keeps the class a value import — `import type` would erase the
  // constructor metadata Nest resolves the dependency from.
  constructor(
    @Inject(StartRecordingUseCase) private readonly startRecordingUseCase: StartRecordingUseCase,
    @Inject(StopRecordingUseCase) private readonly stopRecordingUseCase: StopRecordingUseCase,
    @Inject(AppendRecordingFramesUseCase)
    private readonly appendRecordingFramesUseCase: AppendRecordingFramesUseCase,
    @Inject(GetRecordingStatusUseCase)
    private readonly getRecordingStatusUseCase: GetRecordingStatusUseCase,
    @Inject(SnapshotCharactersUseCase)
    private readonly snapshotCharactersUseCase: SnapshotCharactersUseCase,
  ) {}

  @Get()
  @SkipTransaction()
  @ApiOperation({
    summary: 'Whether a recording window is open, and how long it has left',
    description:
      'Polled by the recorder widget. The window can close on the server without the page ' +
      'knowing — a deadline reached, or the API restarted — so this, not the page clock, is what ' +
      'says whether to keep posting frames.',
  })
  @ApiOkResponse({ type: RecordingStatusResponseDto })
  status(): RecordingStatusResponseDto {
    return toRecordingStatusResponse(this.getRecordingStatusUseCase.execute());
  }

  @Post()
  @ApiOperation({
    summary: 'Start a recording window',
    description:
      'Mints a uuid, opens its temp file and arms a server-side deadline, so a tab closed ' +
      'mid-hunt still finalises. Defaults to ten minutes. The party is snapshotted first, so the ' +
      'run has a recorded build on its start side; a failed snapshot rejects the start.',
  })
  // `@ApiBody` also keeps the DTO a value import — `import type` would erase the constructor
  // metadata `ValidationPipe` reads the body's shape from, and the route would stop validating.
  @ApiBody({ type: StartRecordingDto })
  @ApiCreatedResponse({ type: RecordingStatusResponseDto })
  @ApiConflictResponse({ description: 'A recording window is already open' })
  /**
   * The two use cases are composed here rather than inside either of them (gotcha #4), and the
   * order is the whole point: awaiting the snapshot before the window opens is what puts its
   * `captured_at` on the earlier side of every frame the window will hold, which is how
   * `LoadCaptureUseCase` time-brackets it as the run's start.
   *
   * A failing snapshot rejects the start. Recording an unlabelled run is the failure this exists to
   * prevent, so the operator retries instead of getting a window with nothing on its start side.
   */
  async start(@Body() body: StartRecordingDto): Promise<RecordingStatusResponseDto> {
    await this.snapshotCharactersUseCase.execute();

    return toRecordingStatusResponse(
      this.startRecordingUseCase.execute(body.durationSeconds, body.name),
    );
  }

  @Delete()
  @ApiOperation({
    summary: 'Stop the open window early and load what it recorded',
    description:
      'The same close the deadline performs: the frames are stored under their sha256, parsed ' +
      'whole, and the temp file is deleted.',
  })
  @ApiOkResponse({ type: RecordingClosedResponseDto })
  @ApiConflictResponse({ description: 'No recording window is open' })
  async stop(): Promise<RecordingClosedResponseDto> {
    return toRecordingClosedResponse(await this.stopRecordingUseCase.execute());
  }

  /**
   * `@SkipTransaction` because this touches no database — it appends bytes to a file. A batch
   * arrives every couple of seconds for the whole length of a hunt, and a Postgres transaction
   * around each of those would be pure cost.
   */
  @Post('frames')
  @SkipTransaction()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Append a batch of frames to the open window',
    description: 'Raw NDJSON only. Nothing is parsed until the window closes.',
  })
  @ApiBody({ type: RecordingFramesDto })
  @ApiNoContentResponse({ description: 'The batch was appended' })
  @ApiConflictResponse({ description: 'No recording window is open' })
  async frames(@Body() body: RecordingFramesDto): Promise<void> {
    await this.appendRecordingFramesUseCase.execute(body.frames);
  }
}
