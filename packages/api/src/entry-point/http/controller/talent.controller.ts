import { Body, Controller, Get, Inject, Param, ParseEnumPipe, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';

import { BuildMarginalLadderUseCase } from '../../../application/read/build-marginal-ladder.use-case';
import { EvaluateTalentAllocationUseCase } from '../../../application/read/evaluate-talent-allocation.use-case';
import { GetTalentTreeUseCase } from '../../../application/read/get-talent-tree.use-case';
import { ImportBuildCodeUseCase } from '../../../application/read/import-build-code.use-case';
import { ListFilterPresetsUseCase } from '../../../application/read/list-filter-presets.use-case';
import { ProjectRespecUseCase } from '../../../application/read/project-respec.use-case';
import { ScoreTalentTreeUseCase } from '../../../application/read/score-talent-tree.use-case';
import { Vocation } from '../../../domain/value-object/vocation.enum';
import { EvaluateTalentAllocationDto } from '../dto/evaluate-talent-allocation.dto';
import { FilterPresetListResponseDto } from '../dto/filter-preset-response.dto';
import { ImportBuildCodeDto, ImportedBuildResponseDto } from '../dto/import-build-code.dto';
import {
  MarginalLadderRequestDto,
  MarginalLadderResponseDto,
} from '../dto/marginal-ladder-response.dto';
import {
  ProjectRespecDto,
  RespecProjectionResponseDto,
} from '../dto/respec-projection-response.dto';
import {
  TalentEvaluationErrorResponseDto,
  TalentEvaluationResponseDto,
} from '../dto/talent-evaluation-response.dto';
import { TalentTreeResponseDto } from '../dto/talent-tree-response.dto';
import { TreeScoreRequestDto, TreeScoreResponseDto } from '../dto/tree-score-response.dto';
import {
  toFilterPresetListResponse,
  toMarginalLadderResponse,
  toRespecProjectionResponse,
  toTalentEvaluationResponse,
  toTalentRanks,
  toTalentTreeResponse,
  toImportedBuildResponse,
  toTreeScoreResponse,
} from '../mapper/talent.mapper';

/**
 * The talent planner's two reads. Evaluation is deliberately public rather than private to the tree
 * screen: an externally-proposed allocation has to come back *legal or not, and why*, in a form the
 * caller can repair from.
 */
@ApiTags('talents')
@Controller('talents')
export class TalentController {
  // The explicit @Inject keeps the class a value import — `import type` would erase the
  // constructor metadata Nest resolves the dependency from.
  constructor(
    @Inject(GetTalentTreeUseCase) private readonly getTalentTreeUseCase: GetTalentTreeUseCase,
    @Inject(EvaluateTalentAllocationUseCase)
    private readonly evaluateTalentAllocationUseCase: EvaluateTalentAllocationUseCase,
    @Inject(BuildMarginalLadderUseCase)
    private readonly buildMarginalLadderUseCase: BuildMarginalLadderUseCase,
    @Inject(ProjectRespecUseCase) private readonly projectRespecUseCase: ProjectRespecUseCase,
    @Inject(ListFilterPresetsUseCase)
    private readonly listFilterPresetsUseCase: ListFilterPresetsUseCase,
    @Inject(ScoreTalentTreeUseCase)
    private readonly scoreTalentTreeUseCase: ScoreTalentTreeUseCase,
    @Inject(ImportBuildCodeUseCase)
    private readonly importBuildCodeUseCase: ImportBuildCodeUseCase,
  ) {}

  @Post('import')
  @ApiOperation({
    summary: 'Decode an exported `BT1-` build code back into an allocation',
    description:
      'Takes the code alone — **no vocation path parameter**, because the code carries the ' +
      'vocation letter and the level itself. An over-max rank digit is rejected rather than ' +
      'clamped: the game would not sell that rank, so quietly lowering it would hand back a build ' +
      'nobody asked for. A level of `F` means every point unlocked, and `budget` is what the tree ' +
      'says that costs. There is no saved-build store — the code is the save format.',
  })
  @ApiBody({ type: ImportBuildCodeDto })
  @ApiOkResponse({ type: ImportedBuildResponseDto })
  @ApiBadRequestResponse({
    description: 'The code is malformed, names an unknown vocation, or holds an over-max rank',
  })
  @ApiNotFoundResponse({ description: 'No tree is seeded for the vocation the code names' })
  async import(@Body() body: ImportBuildCodeDto): Promise<ImportedBuildResponseDto> {
    return toImportedBuildResponse(await this.importBuildCodeUseCase.execute(body.code));
  }

  @Post('trees/:vocation/scores')
  @ApiOperation({
    summary: 'Every node of the tree, scored for what the caller cares about',
    description:
      'The whole tree, locked nodes included — the deliberate opposite of the ladder, which shows ' +
      'only legal next points. Score is **path cost**: value gained ÷ (incremental rank cost + the ' +
      'cheapest unmet prerequisite chain), so a node worth nothing on its own but required to reach ' +
      'something valuable is still reachable. ' +
      '**Two scales that are never comparable**: `statScore` for additive stats, `specialScore` for ' +
      '`special_*` effects, each banded against its own best. Nothing measured converts one into ' +
      'the other, so no field carries their sum. A null score means *unrated*, not zero. The target ' +
      'is optional: with none, element weights go flat. ' +
      '**An illegal allocation is scored, not refused** — every term in the gradient is per node, ' +
      'so it stays well defined for a build the game would reject. Ask `/evaluation` whether the ' +
      'build is legal; that is the endpoint that answers it.',
  })
  @ApiParam({ name: 'vocation', enum: Vocation, enumName: 'Vocation' })
  @ApiBody({ type: TreeScoreRequestDto })
  @ApiOkResponse({ type: TreeScoreResponseDto })
  @ApiBadRequestResponse({
    description:
      'The vocation, level or ranks are malformed, the filter key is not one this vocation is ' +
      'offered, or both a hunt and a monster were named',
  })
  @ApiNotFoundResponse({
    description: 'No tree is seeded for that vocation, or no such hunt or monster',
  })
  async scores(
    @Param('vocation', new ParseEnumPipe(Vocation)) vocation: Vocation,
    @Body() body: TreeScoreRequestDto,
  ): Promise<TreeScoreResponseDto> {
    return toTreeScoreResponse(
      await this.scoreTalentTreeUseCase.execute({
        vocation,
        level: body.level,
        ranks: toTalentRanks(body.ranks),
        filterKey: body.filterKey,
        huntId: body.huntId,
        monsterId: body.monsterId,
      }),
    );
  }

  @Get('filters/:vocation')
  @ApiOperation({
    summary: 'The named filters a vocation’s tree can be ranked under',
    description:
      'A filter narrows an objective to what one player cares about — holy damage rather than ' +
      '`dps`. `emphasis` is a selector: a stat key absent from it is worth nothing under that ' +
      'filter, and one present is worth its objective weight — measured calibration and target ' +
      'resistance included — times the multiplier. The five bare objectives are always present. ' +
      'None of it is calibrated: a filter says what counts, never what a point is worth.',
  })
  @ApiParam({ name: 'vocation', enum: Vocation, enumName: 'Vocation' })
  @ApiOkResponse({ type: FilterPresetListResponseDto })
  @ApiBadRequestResponse({ description: 'The vocation is not one the game declares' })
  async filters(
    @Param('vocation', new ParseEnumPipe(Vocation)) vocation: Vocation,
  ): Promise<FilterPresetListResponseDto> {
    return toFilterPresetListResponse(await this.listFilterPresetsUseCase.execute(vocation));
  }

  @Get('trees/:vocation')
  @ApiOperation({
    summary: 'A vocation’s talent tree, with per-rank effects and what a full unlock costs',
    description:
      'Enough to render and price a tree without the client holding game data of its own. ' +
      '`requires` is ANY-of: one ranked entry unlocks the node.',
  })
  @ApiParam({ name: 'vocation', enum: Vocation, enumName: 'Vocation' })
  @ApiOkResponse({ type: TalentTreeResponseDto })
  @ApiBadRequestResponse({ description: 'The vocation is not one the game declares' })
  @ApiNotFoundResponse({ description: 'No tree is seeded for that vocation' })
  async tree(
    @Param('vocation', new ParseEnumPipe(Vocation)) vocation: Vocation,
  ): Promise<TalentTreeResponseDto> {
    return toTalentTreeResponse(await this.getTalentTreeUseCase.execute(vocation));
  }

  @Post('trees/:vocation/evaluation')
  @ApiOperation({
    summary: 'Cost, legality, stat vector and import code for a proposed allocation',
    description:
      'An illegal allocation is a 400 listing every violation, one entry per offending node, each ' +
      'naming the rule it broke — an unknown node is rejected by id and an over-max rank is ' +
      'rejected rather than clamped.',
  })
  @ApiParam({ name: 'vocation', enum: Vocation, enumName: 'Vocation' })
  // A value use of the DTO, not only a type annotation: `import type` here would erase the
  // constructor metadata ValidationPipe reads, and validation would silently stop (gotcha #1).
  @ApiBody({ type: EvaluateTalentAllocationDto })
  @ApiOkResponse({ type: TalentEvaluationResponseDto })
  @ApiBadRequestResponse({ type: TalentEvaluationErrorResponseDto })
  @ApiNotFoundResponse({ description: 'No tree is seeded for that vocation' })
  async evaluate(
    @Param('vocation', new ParseEnumPipe(Vocation)) vocation: Vocation,
    @Body() body: EvaluateTalentAllocationDto,
  ): Promise<TalentEvaluationResponseDto> {
    return toTalentEvaluationResponse(
      await this.evaluateTalentAllocationUseCase.execute({
        vocation,
        level: body.level,
        ranks: toTalentRanks(body.ranks),
      }),
    );
  }

  @Post('trees/:vocation/ladder')
  @ApiOperation({
    summary: 'Every legal next talent point, ranked by what it buys per point spent',
    description:
      'Ranks by the weighted stat delta a point buys against the chosen hunt. Element damage is ' +
      'weighted by the target’s resistance, which is measured and exact; the base damage roll is ' +
      'not modelled, so `scorePerPoint` is a relative ranking and never a dps figure. Everything ' +
      'the ranking leans on that is unverified is named in `unverifiedFields`.',
  })
  @ApiParam({ name: 'vocation', enum: Vocation, enumName: 'Vocation' })
  @ApiBody({ type: MarginalLadderRequestDto })
  @ApiOkResponse({ type: MarginalLadderResponseDto })
  @ApiBadRequestResponse({ description: 'The vocation, level, objective or ranks are malformed' })
  @ApiNotFoundResponse({
    description: 'No tree is seeded for that vocation, no such hunt, or the allocation is illegal',
  })
  async ladder(
    @Param('vocation', new ParseEnumPipe(Vocation)) vocation: Vocation,
    @Body() body: MarginalLadderRequestDto,
  ): Promise<MarginalLadderResponseDto> {
    return toMarginalLadderResponse(
      await this.buildMarginalLadderUseCase.execute({
        vocation,
        level: body.level,
        ranks: toTalentRanks(body.ranks),
        objective: body.objective,
        huntId: body.huntId,
      }),
    );
  }

  @Post('trees/:vocation/respec')
  @ApiOperation({
    summary: 'What tearing down one allocation and buying another would change',
    description:
      'The point accounting and the per-stat delta are exact. What those stats do to damage is ' +
      'not modelled, so affected terms are named in `unverifiedFields` rather than turned into a ' +
      'damage gain. A proposed allocation that is illegal for the level is rejected, not projected.',
  })
  @ApiParam({ name: 'vocation', enum: Vocation, enumName: 'Vocation' })
  @ApiBody({ type: ProjectRespecDto })
  @ApiOkResponse({ type: RespecProjectionResponseDto })
  @ApiBadRequestResponse({ type: TalentEvaluationErrorResponseDto })
  @ApiNotFoundResponse({ description: 'No tree is seeded for that vocation' })
  async respec(
    @Param('vocation', new ParseEnumPipe(Vocation)) vocation: Vocation,
    @Body() body: ProjectRespecDto,
  ): Promise<RespecProjectionResponseDto> {
    return toRespecProjectionResponse(
      await this.projectRespecUseCase.execute({
        vocation,
        level: body.level,
        currentRanks: toTalentRanks(body.currentRanks),
        proposedRanks: toTalentRanks(body.proposedRanks),
      }),
    );
  }
}
