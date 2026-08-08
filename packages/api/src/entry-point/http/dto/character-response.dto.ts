import { ApiProperty } from '@nestjs/swagger';

import type {
  CharacterReadModel,
  CharacterSnapshotReadModel,
  SnapshotEquipmentAttributeReadModel,
  SnapshotEquipmentReadModel,
  SnapshotImbuementReadModel,
  SnapshotStatReadModel,
  SnapshotTalentReadModel,
} from '../../../application/dao/character.dao';
import type { EquipSlot } from '../../../domain/value-object/equip-slot.enum';
import type { ImbuementTier } from '../../../domain/value-object/imbuement-tier.enum';
import type { StatSource } from '../../../domain/value-object/stat-source.enum';
import type { Tier } from '../../../domain/value-object/tier.enum';
import type { Vocation } from '../../../domain/value-object/vocation.enum';
import {
  ApiEquipSlotProperty,
  ApiImbuementTierProperty,
  ApiStatSourceProperty,
  ApiTierProperty,
  ApiVocationProperty,
} from '../decorator/api-enums.decorator';

export class SnapshotTalentResponseDto {
  @ApiProperty({ example: 'p_might' })
  nodeGameKey!: string;

  @ApiProperty({ example: 'Might' })
  nodeName!: string;

  @ApiProperty({ example: 10 })
  rank!: number;

  static from(readModel: SnapshotTalentReadModel): SnapshotTalentResponseDto {
    const dto = new SnapshotTalentResponseDto();
    dto.nodeGameKey = readModel.nodeGameKey;
    dto.nodeName = readModel.nodeName;
    dto.rank = readModel.rank;
    return dto;
  }
}

export class SnapshotEquipmentAttributeResponseDto {
  @ApiProperty({ example: 5, description: "The game's numeric rarity attribute id" })
  attributeGameId!: number;

  @ApiProperty({ example: 'Crit Chance' })
  name!: string;

  @ApiProperty({ example: 3 })
  level!: number;

  static from(
    readModel: SnapshotEquipmentAttributeReadModel,
  ): SnapshotEquipmentAttributeResponseDto {
    const dto = new SnapshotEquipmentAttributeResponseDto();
    dto.attributeGameId = readModel.attributeGameId;
    dto.name = readModel.name;
    dto.level = readModel.level;
    return dto;
  }
}

export class SnapshotImbuementResponseDto {
  @ApiProperty({ example: 'vampirism' })
  imbuementGameId!: string;

  @ApiImbuementTierProperty()
  tier!: ImbuementTier;

  @ApiProperty({
    example: 3_600_000,
    description: 'Hunt time remaining in milliseconds — decays only while hunting',
  })
  msRemaining!: number;

  static from(readModel: SnapshotImbuementReadModel): SnapshotImbuementResponseDto {
    const dto = new SnapshotImbuementResponseDto();
    dto.imbuementGameId = readModel.imbuementGameId;
    dto.tier = readModel.tier;
    dto.msRemaining = readModel.msRemaining;
    return dto;
  }
}

export class SnapshotEquipmentResponseDto {
  @ApiEquipSlotProperty()
  slot!: EquipSlot;

  @ApiProperty({ example: 'falcon bow' })
  itemGameKey!: string;

  @ApiTierProperty()
  tier!: Tier;

  @ApiProperty({ type: [SnapshotEquipmentAttributeResponseDto] })
  attributes!: SnapshotEquipmentAttributeResponseDto[];

  @ApiProperty({
    type: [SnapshotImbuementResponseDto],
    description: 'Empty means "none applied" — slot capacity is unknown to this endpoint',
  })
  imbuements!: SnapshotImbuementResponseDto[];

  static from(readModel: SnapshotEquipmentReadModel): SnapshotEquipmentResponseDto {
    const dto = new SnapshotEquipmentResponseDto();
    dto.slot = readModel.slot;
    dto.itemGameKey = readModel.itemGameKey;
    dto.tier = readModel.tier;
    dto.attributes = readModel.attributes.map((attribute) =>
      SnapshotEquipmentAttributeResponseDto.from(attribute),
    );
    dto.imbuements = readModel.imbuements.map((applied) =>
      SnapshotImbuementResponseDto.from(applied),
    );
    return dto;
  }
}

export class SnapshotStatResponseDto {
  @ApiProperty({ example: 'critChance' })
  statKey!: string;

  @ApiProperty({ example: 1.05 })
  value!: number;

  @ApiStatSourceProperty()
  source!: StatSource;

  static from(readModel: SnapshotStatReadModel): SnapshotStatResponseDto {
    const dto = new SnapshotStatResponseDto();
    dto.statKey = readModel.statKey;
    dto.value = readModel.value;
    dto.source = readModel.source;
    return dto;
  }
}

export class CharacterSnapshotResponseDto {
  @ApiProperty({
    example: '2026-01-01T00:00:00.000Z',
    description: 'Frozen: when this build was first seen. Capture links resolve against it',
  })
  capturedAt!: Date;

  @ApiProperty({
    example: '2026-01-01T00:00:00.000Z',
    description: 'When this build was last observed — moves every time it is re-snapshotted',
  })
  lastSeenAt!: Date;

  @ApiProperty({ example: 120 })
  level!: number;

  @ApiProperty({
    type: 'object',
    // Without `additionalProperties` the spec says "object" and Orval emits `unknown` values, so
    // the web side would have to cast to render a skill level.
    additionalProperties: { type: 'number' },
    example: { magic: 22, distance: 95 },
    description: 'Skill levels as reported by the game',
  })
  skills!: Record<string, number>;

  @ApiProperty({ type: [SnapshotTalentResponseDto] })
  talents!: SnapshotTalentResponseDto[];

  @ApiProperty({ type: [SnapshotEquipmentResponseDto] })
  equipment!: SnapshotEquipmentResponseDto[];

  @ApiProperty({
    type: [SnapshotStatResponseDto],
    description: 'The flattened stat vector — every entry names its source',
  })
  stats!: SnapshotStatResponseDto[];

  static from(readModel: CharacterSnapshotReadModel): CharacterSnapshotResponseDto {
    const dto = new CharacterSnapshotResponseDto();
    dto.capturedAt = readModel.capturedAt;
    dto.lastSeenAt = readModel.lastSeenAt;
    dto.level = readModel.level;
    dto.skills = readModel.skills;
    dto.talents = readModel.talents.map((talent) => SnapshotTalentResponseDto.from(talent));
    dto.equipment = readModel.equipment.map((piece) => SnapshotEquipmentResponseDto.from(piece));
    dto.stats = readModel.stats.map((stat) => SnapshotStatResponseDto.from(stat));
    return dto;
  }
}

export class CharacterResponseDto {
  @ApiProperty({ example: '42' })
  gameId!: string;

  @ApiProperty({ example: 'Finorio' })
  name!: string;

  @ApiVocationProperty()
  vocation!: Vocation;

  @ApiProperty({
    type: CharacterSnapshotResponseDto,
    nullable: true,
    description: 'Null when the character has never been snapshotted',
  })
  snapshot!: CharacterSnapshotResponseDto | null;

  static from(readModel: CharacterReadModel): CharacterResponseDto {
    const dto = new CharacterResponseDto();
    dto.gameId = readModel.gameId;
    dto.name = readModel.name;
    dto.vocation = readModel.vocation;
    dto.snapshot =
      readModel.snapshot === null ? null : CharacterSnapshotResponseDto.from(readModel.snapshot);
    return dto;
  }
}
