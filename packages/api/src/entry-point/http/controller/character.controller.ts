import { Controller, Get, HttpCode, HttpStatus, Inject, Post } from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { ListCharactersUseCase } from '../../../application/read/list-characters.use-case';
import { SnapshotCharactersUseCase } from '../../../application/write/snapshot-characters.use-case';
import { CharacterResponseDto } from '../dto/character-response.dto';
import { SnapshotCharactersResponseDto } from '../dto/snapshot-characters-response.dto';
import { toSnapshotCharactersResponse } from '../mapper/snapshot-characters.mapper';

/**
 * `GET /characters` is strictly read-only: it serves stored snapshot rows and never calls the game
 * API. `POST /characters/snapshot` is the one route that does — and `BAIAK_TOKEN` stays server-side
 * config either way, so no response carries it (roadmap 03 blocker, restated on purpose).
 */
@ApiTags('characters')
@Controller('characters')
export class CharacterController {
  // The explicit @Inject keeps the class a value import — `import type` would erase the
  // constructor metadata Nest resolves the dependency from.
  constructor(
    @Inject(ListCharactersUseCase) private readonly listCharactersUseCase: ListCharactersUseCase,
    @Inject(SnapshotCharactersUseCase)
    private readonly snapshotCharactersUseCase: SnapshotCharactersUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Every character with its latest stored snapshot' })
  @ApiOkResponse({ type: [CharacterResponseDto] })
  async list(): Promise<CharacterResponseDto[]> {
    const readModels = await this.listCharactersUseCase.execute();

    return readModels.map((readModel) => CharacterResponseDto.from(readModel));
  }

  /**
   * A shell over `SnapshotCharactersUseCase`, exactly like `snapshot-characters.cli.ts` — roadmap
   * 04's capture hooks are a third caller, so nothing may live here that they would miss. No
   * `withTransaction`: `transaction.interceptor.ts` opens one per request, which is what makes a
   * part-way failure leave no rows.
   */
  @Post('snapshot')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Capture every character from the game API into snapshots',
    description:
      'Repeat runs of an unchanged build dedupe rather than insert, so the counts say what the ' +
      'run actually wrote.',
  })
  @ApiOkResponse({ type: SnapshotCharactersResponseDto })
  @ApiUnauthorizedResponse({ description: 'BAIAK_TOKEN is unset or expired' })
  @ApiBadGatewayResponse({ description: 'The game API failed for any other reason' })
  async snapshot(): Promise<SnapshotCharactersResponseDto> {
    return toSnapshotCharactersResponse(await this.snapshotCharactersUseCase.execute());
  }
}
