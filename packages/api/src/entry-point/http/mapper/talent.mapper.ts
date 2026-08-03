import { BadRequestException } from '@nestjs/common';

import type { MarginalLadderResultType } from '../../../application/read/build-marginal-ladder.use-case';
import type { FilterPresetSummaryType } from '../../../application/read/list-filter-presets.use-case';
import type { ImportedBuildType } from '../../../application/read/import-build-code.use-case';
import type { TreeScoreResultType } from '../../../application/read/score-talent-tree.use-case';
import type { TalentEvaluationType } from '../../../application/read/evaluate-talent-allocation.use-case';
import type { TalentTreeCatalogType } from '../../../application/read/get-talent-tree.use-case';
import type { RespecProjection } from '../../../domain/value-object/respec-projection.vo';
import type { TalentRanksType } from '../../../domain/value-object/talent-allocation.vo';
import type { StatEntryType } from '../../../domain/value-object/stat-vector.vo';
import type { TalentNodeKind } from '../../../domain/value-object/talent-node-kind.enum';
import { SnapshotStatResponseDto } from '../dto/character-response.dto';
import { TalentRankDto } from '../dto/evaluate-talent-allocation.dto';
import {
  MarginalLadderEntryResponseDto,
  MarginalLadderResponseDto,
} from '../dto/marginal-ladder-response.dto';
import {
  FilterPresetListResponseDto,
  FilterPresetResponseDto,
} from '../dto/filter-preset-response.dto';
import { RespecProjectionResponseDto } from '../dto/respec-projection-response.dto';
import { TalentEvaluationResponseDto } from '../dto/talent-evaluation-response.dto';
import {
  TalentNodeEffectResponseDto,
  TalentNodeResponseDto,
  TalentTreeResponseDto,
} from '../dto/talent-tree-response.dto';
import { ImportedBuildResponseDto } from '../dto/import-build-code.dto';
import { NodeScoreResponseDto, TreeScoreResponseDto } from '../dto/tree-score-response.dto';

/**
 * Domain/use-case result → response DTO, in `entry-point/http/mapper/` rather than a static `from()`
 * on the DTO (architecture-api.md, OpenAPI). Doc 17 flagged the DTO-factory pattern as drift; this
 * slice does not add a third way of doing it.
 */

export function toTalentTreeResponse(catalog: TalentTreeCatalogType): TalentTreeResponseDto {
  const dto = new TalentTreeResponseDto();
  dto.vocation = catalog.vocation;
  dto.fullCost = catalog.fullCost;
  dto.nodes = catalog.nodes.map((node) => {
    const nodeDto = new TalentNodeResponseDto();
    nodeDto.gameKey = node.gameKey;
    nodeDto.name = node.name;
    nodeDto.tier = node.tier;
    nodeDto.col = node.col;
    nodeDto.kind = node.kind as TalentNodeKind;
    nodeDto.cost = node.cost;
    nodeDto.maxRank = node.maxRank;
    nodeDto.requires = [...node.requires];
    nodeDto.effects = node.effects.map((effect) => {
      const effectDto = new TalentNodeEffectResponseDto();
      effectDto.effectKey = effect.effectKey;
      effectDto.value = effect.value;
      effectDto.isPerRank = effect.isPerRank;

      return effectDto;
    });

    return nodeDto;
  });

  return dto;
}

export function toTalentEvaluationResponse(
  evaluation: TalentEvaluationType,
): TalentEvaluationResponseDto {
  const dto = new TalentEvaluationResponseDto();
  dto.vocation = evaluation.vocation;
  dto.level = evaluation.level;
  dto.budget = evaluation.budget;
  dto.spent = evaluation.spent;
  dto.unspent = evaluation.unspent;
  dto.buildCode = evaluation.buildCode;
  dto.stats = evaluation.stats.map((entry) => {
    const statDto = new SnapshotStatResponseDto();
    statDto.statKey = entry.statKey;
    statDto.value = entry.value;
    statDto.source = entry.source;

    return statDto;
  });

  return dto;
}

/**
 * Request DTO → the domain's rank map. A repeated node key is a malformed request, not a silent
 * last-one-wins: the caller is told which key it sent twice.
 */
export function toTalentRanks(ranks: ReadonlyArray<TalentRankDto>): TalentRanksType {
  const map: Record<string, number> = {};

  for (const entry of ranks) {
    if (entry.nodeGameKey in map) {
      throw new BadRequestException(`"${entry.nodeGameKey}" is listed twice in ranks`);
    }

    map[entry.nodeGameKey] = entry.rank;
  }

  return map;
}

export function toMarginalLadderResponse(
  result: MarginalLadderResultType,
): MarginalLadderResponseDto {
  const { ladder, context } = result;
  const dto = new MarginalLadderResponseDto();

  dto.objective = ladder.objective;
  dto.targetKey = context.targetKey;
  dto.targetName = context.targetName;
  dto.spent = result.spent;
  dto.budgetRemaining = ladder.budgetRemaining;
  dto.unverifiedFields = [...ladder.unverifiedFields];
  dto.calibratedFields = [...ladder.calibratedFields];
  dto.isUncertain = ladder.isUncertain;
  dto.entries = ladder.entries.map((entry) => {
    const entryDto = new MarginalLadderEntryResponseDto();
    entryDto.nodeGameKey = entry.nodeGameKey;
    entryDto.nodeName = entry.nodeName;
    entryDto.nextRank = entry.nextRank;
    entryDto.pointCost = entry.pointCost;
    // `undefined` becomes `null` here and nowhere else: the domain says "nothing scores it", the
    // wire says null, and the two vocabularies stay separate.
    entryDto.scorePerPoint = entry.scorePerPoint ?? null;
    entryDto.statDelta = entry.statDelta.map((stat) => {
      const statDto = new SnapshotStatResponseDto();
      statDto.statKey = stat.statKey;
      statDto.value = stat.value;
      statDto.source = stat.source;

      return statDto;
    });

    return entryDto;
  });

  return dto;
}

function toStatDtos(entries: ReadonlyArray<StatEntryType>): SnapshotStatResponseDto[] {
  return entries.map((entry) => {
    const dto = new SnapshotStatResponseDto();
    dto.statKey = entry.statKey;
    dto.value = entry.value;
    dto.source = entry.source;

    return dto;
  });
}

export function toRespecProjectionResponse(
  projection: RespecProjection,
): RespecProjectionResponseDto {
  const dto = new RespecProjectionResponseDto();

  dto.pointsFreed = projection.pointsFreed;
  dto.proposedCost = projection.proposedCost;
  dto.budget = projection.budget;
  dto.unspentAfter = projection.unspentAfter;
  dto.statDelta = toStatDtos(projection.statDelta);
  dto.unverifiedFields = [...projection.unverifiedFields];
  dto.isUncertain = projection.isUncertain;

  return dto;
}

/**
 * The filters a vocation's tree can be ranked under. Wrapped in an object rather than returned as a
 * bare array so the response can gain a field without breaking the generated client.
 */
export function toFilterPresetListResponse(
  presets: ReadonlyArray<FilterPresetSummaryType>,
): FilterPresetListResponseDto {
  const dto = new FilterPresetListResponseDto();
  dto.presets = presets.map((preset) => {
    const presetDto = new FilterPresetResponseDto();
    presetDto.key = preset.key;
    presetDto.name = preset.name;
    presetDto.description = preset.description;
    presetDto.objective = preset.objective;
    presetDto.emphasis = preset.emphasis;
    presetDto.isPassThrough = preset.isPassThrough;
    presetDto.isVocationSpecific = preset.isVocationSpecific;
    return presetDto;
  });

  return dto;
}

/**
 * The scored tree.
 *
 * `undefined` becomes `null` on the wire deliberately: JSON drops an undefined key, and a missing
 * `statScore` would be indistinguishable from a client that forgot to read it. An explicit null is
 * the API saying *unrated*, which is a claim the screen has to render differently from a low score.
 *
 * The two scales stay in separate fields and no field carries their sum — there is no measured
 * conversion between them.
 */
export function toTreeScoreResponse(result: TreeScoreResultType): TreeScoreResponseDto {
  const dto = new TreeScoreResponseDto();
  dto.filterKey = result.score.filterKey;
  dto.filterName = result.filter.name;
  dto.targetName = result.context.targetName;
  dto.spent = result.spent;
  dto.budgetRemaining = result.score.budgetRemaining;
  dto.unverifiedFields = [...result.score.unverifiedFields];
  dto.calibratedFields = [...result.score.calibratedFields];
  dto.nodes = result.score.nodes.map((node) => {
    const nodeDto = new NodeScoreResponseDto();
    nodeDto.nodeGameKey = node.nodeGameKey;
    nodeDto.nodeName = node.nodeName;
    nodeDto.heldRank = node.heldRank;
    nodeDto.nextRank = node.nextRank ?? null;
    nodeDto.pointCost = node.pointCost;
    nodeDto.unlockCost = node.unlockCost;
    nodeDto.pathCost = node.pathCost;
    nodeDto.statScore = node.statScore ?? null;
    nodeDto.statTier = node.statTier ?? null;
    nodeDto.statIntensity = node.statIntensity ?? null;
    nodeDto.specialScore = node.specialScore ?? null;
    nodeDto.specialTier = node.specialTier ?? null;
    nodeDto.specialIntensity = node.specialIntensity ?? null;
    nodeDto.specialUnratedReason = node.specialUnratedReason ?? null;
    nodeDto.affordability = node.affordability;
    return nodeDto;
  });

  return dto;
}

/**
 * A decoded build code.
 *
 * `level` crosses the wire as a **string** on purpose: the code's level field is either decimal
 * digits or the literal `F`, and coercing `F` into a number would silently turn "every point
 * unlocked" into `NaN`. The number a caller can actually spend is `budget`, which the tree resolved.
 */
export function toImportedBuildResponse(build: ImportedBuildType): ImportedBuildResponseDto {
  const dto = new ImportedBuildResponseDto();
  dto.vocation = build.vocation;
  dto.level = String(build.level);
  dto.budget = build.budget;
  dto.ranks = Object.entries(build.ranks).map(([nodeGameKey, rank]) => {
    const rankDto = new TalentRankDto();
    rankDto.nodeGameKey = nodeGameKey;
    rankDto.rank = rank;
    return rankDto;
  });

  return dto;
}
