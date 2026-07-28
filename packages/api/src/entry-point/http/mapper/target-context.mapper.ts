import type { TargetListItemReadModel } from '../../../application/dao/target-reference.dao';
import { Element } from '../../../domain/value-object/element.enum';
import { PlannerObjective } from '../../../domain/value-object/planner-objective.enum';
import { TargetVariant } from '../../../domain/value-object/target-variant.enum';
import type {
  ElementProfileType,
  TargetContext,
} from '../../../domain/value-object/target-context.vo';
import {
  ElementValueResponseDto,
  TargetCatalogResponseDto,
  TargetConstraintsResponseDto,
  TargetContextResponseDto,
  TargetOptionResponseDto,
} from '../dto/target-context-response.dto';

/**
 * Domain value object → response DTO, in `entry-point/http/mapper/` rather than a static `from()`
 * on the DTO (architecture-api.md, OpenAPI). `undefined` becomes `null` here and nowhere else: the
 * domain says "not derivable", the wire says `null`, and the two vocabularies stay separate.
 */

function toElementValues(profile: ElementProfileType): ElementValueResponseDto[] {
  return Object.values(Element).map((element) => {
    const dto = new ElementValueResponseDto();
    dto.element = element;
    dto.value = profile[element];

    return dto;
  });
}

function toConstraints(context: TargetContext): TargetConstraintsResponseDto {
  const dto = new TargetConstraintsResponseDto();
  dto.vocation = context.constraints.vocation;
  dto.level = context.constraints.level;
  dto.ownedItemKeys = [...context.constraints.ownedItemKeys];

  return dto;
}

export function toTargetContextResponse(context: TargetContext): TargetContextResponseDto {
  const dto = new TargetContextResponseDto();
  dto.kind = context.kind;
  dto.targetKey = context.targetKey;
  dto.targetName = context.targetName;
  dto.resistances = toElementValues(context.resistances);
  dto.effectiveHp = context.effectiveHp;
  dto.incomingDamageMix = toElementValues(context.incomingDamageMix);
  dto.expectedFightDurationMs = context.expectedFightDurationMs ?? null;
  dto.monsterCount = context.monsterCount;
  dto.spawnCadenceMs = context.spawnCadenceMs ?? null;
  dto.maxKillsPerHour = context.maxKillsPerHour ?? null;
  dto.stageBossKey = context.stageBossKey ?? null;
  dto.constraints = toConstraints(context);
  dto.isUncertain = context.isUncertain;
  dto.unverifiedFields = [...context.unverifiedFields];
  dto.snapshotId = context.snapshotId;
  dto.hash = context.hash;

  return dto;
}

function toTargetOption(item: TargetListItemReadModel): TargetOptionResponseDto {
  const dto = new TargetOptionResponseDto();
  dto.huntId = item.huntId;
  dto.huntKey = item.huntKey;
  dto.huntName = item.huntName;
  dto.minLevel = item.minLevel;
  dto.stageBossMonsterId = item.stageBossMonsterId;
  dto.stageBossName = item.stageBossName;

  return dto;
}

/**
 * The enum lists are served rather than shipped in the front-end, so a new variant or objective
 * reaches the picker the moment it exists here.
 */
export function toTargetCatalogResponse(
  items: TargetListItemReadModel[],
): TargetCatalogResponseDto {
  const dto = new TargetCatalogResponseDto();
  dto.targets = items.map(toTargetOption);
  dto.variants = Object.values(TargetVariant);
  dto.objectives = Object.values(PlannerObjective);

  return dto;
}
