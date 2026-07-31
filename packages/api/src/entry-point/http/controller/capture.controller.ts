import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseIntPipe,
  Patch,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';

import { CompareRunPairUseCase } from '../../../application/read/compare-run-pair.use-case';
import { DiffCapturesUseCase } from '../../../application/read/diff-captures.use-case';
import { GetCaptureReportUseCase } from '../../../application/read/get-capture-report.use-case';
import { GetSegmentDamageRateUseCase } from '../../../application/read/get-segment-damage-rate.use-case';
import { ListCapturesUseCase } from '../../../application/read/list-captures.use-case';
import { DeleteCaptureUseCase } from '../../../application/write/delete-capture.use-case';
import { RenameCaptureUseCase } from '../../../application/write/rename-capture.use-case';
import { CaptureDiffResponseDto } from '../dto/capture-diff-response.dto';
import { CaptureReportResponseDto } from '../dto/capture-report-response.dto';
import { CaptureResponseDto } from '../dto/capture-response.dto';
import { RenameCaptureDto } from '../dto/rename-capture.dto';
import { RunPairComparisonResponseDto } from '../dto/run-pair-comparison-response.dto';
import { SegmentDamageRateResponseDto } from '../dto/segment-damage-rate-response.dto';
import { toCaptureDiffResponse } from '../mapper/capture-diff.mapper';

/**
 * The list only: which captures exist, what they cover and which are unsafe to compare. Waves and
 * events hang off a capture in the tens of thousands and belong to a detail route, not here.
 */
@ApiTags('captures')
@Controller('captures')
export class CaptureController {
  // The explicit @Inject keeps the class a value import — `import type` would erase the
  // constructor metadata Nest resolves the dependency from.
  constructor(
    @Inject(ListCapturesUseCase) private readonly listCapturesUseCase: ListCapturesUseCase,
    @Inject(GetCaptureReportUseCase)
    private readonly getCaptureReportUseCase: GetCaptureReportUseCase,
    @Inject(DiffCapturesUseCase) private readonly diffCapturesUseCase: DiffCapturesUseCase,
    @Inject(GetSegmentDamageRateUseCase)
    private readonly getSegmentDamageRateUseCase: GetSegmentDamageRateUseCase,
    @Inject(CompareRunPairUseCase) private readonly compareRunPairUseCase: CompareRunPairUseCase,
    @Inject(RenameCaptureUseCase) private readonly renameCaptureUseCase: RenameCaptureUseCase,
    @Inject(DeleteCaptureUseCase) private readonly deleteCaptureUseCase: DeleteCaptureUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Every capture, newest first, with the party state it covers' })
  @ApiOkResponse({ type: [CaptureResponseDto] })
  async list(): Promise<CaptureResponseDto[]> {
    const readModels = await this.listCapturesUseCase.execute();

    return readModels.map((readModel) => CaptureResponseDto.from(readModel));
  }

  /** Declared before `:id/report` so `diff` is never read as a capture id. */
  @Get('diff')
  @ApiOperation({
    summary: 'What moved between two captures — shares, rates and party changes',
    description:
      'Boss and trash are diffed separately and never blended. A character measured on only one ' +
      'side is reported as added or removed with a null delta, never as a change against zero, ' +
      'and `warnings` says when the comparison itself is unsafe.',
  })
  @ApiQuery({ name: 'before', type: Number, example: 1 })
  @ApiQuery({ name: 'after', type: Number, example: 2 })
  @ApiOkResponse({ type: CaptureDiffResponseDto })
  @ApiBadRequestResponse({ description: 'The two ids are the same' })
  @ApiNotFoundResponse({ description: 'Either id carries no capture' })
  async diff(
    @Query('before', ParseIntPipe) before: number,
    @Query('after', ParseIntPipe) after: number,
  ): Promise<CaptureDiffResponseDto> {
    return toCaptureDiffResponse(await this.diffCapturesUseCase.execute(before, after));
  }

  /** Declared before `:id/report` so `pair` is never read as a capture id. */
  @Get('pair')
  @ApiOperation({
    summary: 'Two captures read as one controlled experiment — or refused, by name',
    description:
      'Comparability is the deliverable and the damage delta is the by-product. A pair is ' +
      'refused unless it shares a hunt, a game snapshot and a roster, links two distinct start ' +
      'snapshots, and differs in exactly one talent node — and every problem is listed, not just ' +
      'the first. Deltas are per element and per character, each with a 95% interval that widens ' +
      'as either segment holds fewer events.',
  })
  @ApiQuery({ name: 'before', type: Number, example: 12 })
  @ApiQuery({ name: 'after', type: Number, example: 11 })
  @ApiOkResponse({ type: RunPairComparisonResponseDto })
  @ApiBadRequestResponse({ description: 'The two ids are the same' })
  @ApiNotFoundResponse({ description: 'Either id carries no capture' })
  async pair(
    @Query('before', ParseIntPipe) before: number,
    @Query('after', ParseIntPipe) after: number,
  ): Promise<RunPairComparisonResponseDto> {
    return RunPairComparisonResponseDto.from(
      await this.compareRunPairUseCase.execute(before, after),
    );
  }

  @Get(':id/report')
  @ApiOperation({
    summary: 'One capture analysed — damage share, crit rate, healing, sustain and yields',
    description:
      'Boss and trash are reported side by side and never blended. Every ratio is null rather ' +
      'than zero when its denominator is zero, and crit figures carry a disputed flag.',
  })
  @ApiOkResponse({ type: CaptureReportResponseDto })
  @ApiNotFoundResponse({ description: 'No capture carries that id' })
  async report(@Param('id', ParseIntPipe) id: number): Promise<CaptureReportResponseDto> {
    return CaptureReportResponseDto.from(await this.getCaptureReportUseCase.execute(id));
  }

  @Get(':id/damage-rate')
  @ApiOperation({
    summary: "Damage per second per element, over the capture's homogeneous segment only",
    description:
      'The figure every A/B comparison divides. A capture stops being one experiment the moment ' +
      'the character changes, so this windows to the stretch before that and reports both the ' +
      "segment's duration and the share of the run discarded to get it — a rate over 2.8 of 10 " +
      'minutes is a real measurement and a weak one, and only those fields say which.',
  })
  @ApiOkResponse({ type: SegmentDamageRateResponseDto })
  @ApiNotFoundResponse({ description: 'No capture carries that id' })
  @ApiUnprocessableEntityResponse({
    description: 'The homogeneous segment has no duration, or recorded no damage',
  })
  async damageRate(@Param('id', ParseIntPipe) id: number): Promise<SegmentDamageRateResponseDto> {
    return SegmentDamageRateResponseDto.from(await this.getSegmentDamageRateUseCase.execute(id));
  }

  @Patch(':id/name')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Relabel a capture',
    description:
      'The other half of naming at record time: a run is often only explicable once its numbers ' +
      'are in. A blank or null name clears the label.',
  })
  // `@ApiBody` also keeps the DTO a value import — `import type` would erase the constructor
  // metadata `ValidationPipe` reads the body's shape from, and the route would stop validating.
  @ApiBody({ type: RenameCaptureDto })
  @ApiNoContentResponse({ description: 'The capture was renamed' })
  @ApiNotFoundResponse({ description: 'No capture carries that id' })
  async rename(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: RenameCaptureDto,
  ): Promise<void> {
    await this.renameCaptureUseCase.execute(id, body.name);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a capture and everything recorded under it',
    description:
      "Irreversible, and cascades to the capture's waves, combat events, fx rows, roster and " +
      'rollups. The character snapshots it referenced are left in place — a snapshot records a ' +
      'build, not a run. Deleting frees the file sha256, so the same NDJSON can be loaded again.',
  })
  @ApiNoContentResponse({ description: 'The capture and its children are gone' })
  @ApiNotFoundResponse({ description: 'No capture carries that id' })
  async remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    await this.deleteCaptureUseCase.execute(id);
  }
}
