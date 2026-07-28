import { Controller, Get, Inject, Param, ParseIntPipe } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { GetCaptureReportUseCase } from '../../../application/read/get-capture-report.use-case';
import { ListCapturesUseCase } from '../../../application/read/list-captures.use-case';
import { CaptureReportResponseDto } from '../dto/capture-report-response.dto';
import { CaptureResponseDto } from '../dto/capture-response.dto';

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
  ) {}

  @Get()
  @ApiOperation({ summary: 'Every capture, newest first, with the party state it covers' })
  @ApiOkResponse({ type: [CaptureResponseDto] })
  async list(): Promise<CaptureResponseDto[]> {
    const readModels = await this.listCapturesUseCase.execute();

    return readModels.map((readModel) => CaptureResponseDto.from(readModel));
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
}
