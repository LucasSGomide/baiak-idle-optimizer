import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { ListCapturesUseCase } from '../../../application/read/list-captures.use-case';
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
  ) {}

  @Get()
  @ApiOperation({ summary: 'Every capture, newest first, with the party state it covers' })
  @ApiOkResponse({ type: [CaptureResponseDto] })
  async list(): Promise<CaptureResponseDto[]> {
    const readModels = await this.listCapturesUseCase.execute();

    return readModels.map((readModel) => CaptureResponseDto.from(readModel));
  }
}
