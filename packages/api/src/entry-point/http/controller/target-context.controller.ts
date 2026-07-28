import {
  Controller,
  DefaultValuePipe,
  Get,
  Inject,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';

import {
  TARGET_REFERENCE_DAO,
  type TargetReferenceDao,
} from '../../../application/dao/target-reference.dao';
import { BuildHuntContextUseCase } from '../../../application/read/build-hunt-context.use-case';
import { BuildMonsterContextUseCase } from '../../../application/read/build-monster-context.use-case';
import { TargetVariant } from '../../../domain/value-object/target-variant.enum';
import { Vocation } from '../../../domain/value-object/vocation.enum';
import {
  TargetCatalogResponseDto,
  TargetContextResponseDto,
} from '../dto/target-context-response.dto';
import { toTargetCatalogResponse, toTargetContextResponse } from '../mapper/target-context.mapper';

/**
 * The one shape every planner is pointed at. Nothing is stored: a context is derived from reference
 * data on each request, and carries the snapshot id it was derived from so a result stays cacheable
 * by `(hash, snapshot)`.
 */
@ApiTags('target-contexts')
@Controller('target-contexts')
export class TargetContextController {
  // The explicit @Inject keeps the class a value import — `import type` would erase the
  // constructor metadata Nest resolves the dependency from.
  constructor(
    @Inject(BuildHuntContextUseCase)
    private readonly buildHuntContextUseCase: BuildHuntContextUseCase,
    @Inject(BuildMonsterContextUseCase)
    private readonly buildMonsterContextUseCase: BuildMonsterContextUseCase,
    @Inject(TARGET_REFERENCE_DAO) private readonly targetReferenceDao: TargetReferenceDao,
  ) {}

  /**
   * A pure pass-through of the DAO read plus the two enum vocabularies — no composition over the
   * result, so no `application/read` use case earns its keep here (architecture-api.md, Read path).
   */
  @Get('targets')
  @ApiOperation({
    summary: 'Every pickable target, with the variants and objectives a planner accepts',
    description:
      'The picker renders from this alone — a new hunt or a new objective must appear without a ' +
      'front-end change.',
  })
  @ApiOkResponse({ type: TargetCatalogResponseDto })
  async targets(): Promise<TargetCatalogResponseDto> {
    return toTargetCatalogResponse(await this.targetReferenceDao.listTargets());
  }

  @Get('hunts/:huntId')
  @ApiOperation({
    summary: 'The target context for a hunt — its spawn pool averaged by share',
    description:
      'Resistances and the incoming damage mix are averaged per element, effective HP and the ' +
      'fight duration by spawn share. A hunt declaring no stage boss reports none rather than a ' +
      'derived one.',
  })
  @ApiQuery({ name: 'vocation', enum: Vocation, enumName: 'Vocation' })
  @ApiQuery({ name: 'level', type: Number, required: false, example: 100 })
  @ApiOkResponse({ type: TargetContextResponseDto })
  @ApiBadRequestResponse({ description: 'The vocation or level is not one the game declares' })
  @ApiNotFoundResponse({ description: 'No hunt carries that id, or it has no spawn pool' })
  async huntContext(
    @Param('huntId', ParseIntPipe) huntId: number,
    @Query('vocation', new ParseEnumPipe(Vocation)) vocation: Vocation,
    @Query('level', new DefaultValuePipe(1), ParseIntPipe) level: number,
  ): Promise<TargetContextResponseDto> {
    return toTargetContextResponse(
      await this.buildHuntContextUseCase.execute({ huntId, vocation, level }),
    );
  }

  @Get('monsters/:monsterId')
  @ApiOperation({
    summary: 'The target context for one creature, scaled by the server’s variant multipliers',
    description:
      'The multipliers come from the newest `game_snapshot`, never from a constant. A `stage_boss` ' +
      'or `boss_run` context names the fields boss stat derivation has not resolved instead of ' +
      'presenting them as measured.',
  })
  @ApiQuery({ name: 'variant', enum: TargetVariant, enumName: 'TargetVariant' })
  @ApiQuery({ name: 'vocation', enum: Vocation, enumName: 'Vocation' })
  @ApiQuery({ name: 'level', type: Number, required: false, example: 100 })
  @ApiOkResponse({ type: TargetContextResponseDto })
  @ApiBadRequestResponse({ description: 'The variant, vocation or level is not a declared value' })
  @ApiNotFoundResponse({ description: 'No monster carries that id' })
  async monsterContext(
    @Param('monsterId', ParseIntPipe) monsterId: number,
    @Query('variant', new ParseEnumPipe(TargetVariant)) variant: TargetVariant,
    @Query('vocation', new ParseEnumPipe(Vocation)) vocation: Vocation,
    @Query('level', new DefaultValuePipe(1), ParseIntPipe) level: number,
  ): Promise<TargetContextResponseDto> {
    return toTargetContextResponse(
      await this.buildMonsterContextUseCase.execute({ monsterId, variant, vocation, level }),
    );
  }
}
