import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { ListCharactersUseCase } from '../../../application/read/list-characters.use-case';
import { CharacterResponseDto } from '../dto/character-response.dto';

/**
 * Strictly read-only: serves stored snapshot rows and never calls the game API. `BAIAK_TOKEN` is
 * server-side config only — no response carries it (roadmap 03 blocker, restated on purpose).
 */
@ApiTags('characters')
@Controller('characters')
export class CharacterController {
  // The explicit @Inject keeps the class a value import — `import type` would erase the
  // constructor metadata Nest resolves the dependency from.
  constructor(
    @Inject(ListCharactersUseCase) private readonly listCharactersUseCase: ListCharactersUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Every character with its latest stored snapshot' })
  @ApiOkResponse({ type: [CharacterResponseDto] })
  async list(): Promise<CharacterResponseDto[]> {
    const readModels = await this.listCharactersUseCase.execute();

    return readModels.map((readModel) => CharacterResponseDto.from(readModel));
  }
}
