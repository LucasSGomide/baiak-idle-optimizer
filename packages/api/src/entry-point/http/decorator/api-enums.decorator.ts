import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';

import { CharacterPresence } from '../../../application/read/character-presence.enum';
import { BossRarity } from '../../../domain/value-object/boss-rarity.enum';
import { CaptureKind } from '../../../domain/value-object/capture-kind.enum';
import { CaptureSegment } from '../../../domain/value-object/capture-segment.enum';
import {
  ComparabilityReason,
  ComparabilityWarning,
} from '../../../domain/value-object/comparability-reason.enum';
import { Element } from '../../../domain/value-object/element.enum';
import { EquipSlot } from '../../../domain/value-object/equip-slot.enum';
import { HeterogeneityReason } from '../../../domain/value-object/heterogeneity-reason.enum';
import { ImbuementTier } from '../../../domain/value-object/imbuement-tier.enum';
import { ItemType } from '../../../domain/value-object/item-type.enum';
import { NodeAffordability } from '../../../domain/value-object/node-affordability.enum';
import { PlannerObjective } from '../../../domain/value-object/planner-objective.enum';
import { ScoreTier } from '../../../domain/value-object/score-tier.enum';
import { SpecialUnratedReason } from '../../../domain/value-object/special-unrated-reason.enum';
import { StatSource } from '../../../domain/value-object/stat-source.enum';
import { TalentNodeKind } from '../../../domain/value-object/talent-node-kind.enum';
import { TalentViolationRule } from '../../../domain/value-object/talent-violation-rule.enum';
import { TargetContextKind } from '../../../domain/value-object/target-context-kind.enum';
import { TargetVariant } from '../../../domain/value-object/target-variant.enum';
import { Tier } from '../../../domain/value-object/tier.enum';
import { Vocation } from '../../../domain/value-object/vocation.enum';

/**
 * Every exposed enum is wrapped exactly once, so `enumName` (gotcha #2) can never drift between
 * usage sites — DTOs use these wrappers, never a raw `@ApiProperty({ enum })`. The names match the
 * Postgres enum type names in `enums.schema.ts`, keeping one type per concept end to end.
 */

/**
 * What a call site may vary without touching `enum` or `enumName` — nullability and a description.
 * The wrapper stays the single declaration of the name, so gotcha #2 holds even where the same enum
 * is required on one DTO and nullable on another.
 */
type ApiEnumOptions = { nullable?: boolean; description?: string };

export const ApiVocationProperty = (options: ApiEnumOptions = {}) =>
  applyDecorators(
    ApiProperty({ enum: Vocation, enumName: 'Vocation', ...options }),
    IsEnum(Vocation),
  );

/** A list of vocations: an item is usable by some of the five, or by all of them and states none. */
export const ApiVocationArrayProperty = (options: ApiEnumOptions = {}) =>
  applyDecorators(
    ApiProperty({ enum: Vocation, enumName: 'Vocation', isArray: true, ...options }),
    IsEnum(Vocation, { each: true }),
  );

/**
 * What an item is, as a list: a `wt=wand` a druid and a sorcerer can both hold is a wand *and* a
 * rod. Never empty — an item nothing classifies is an item no filter can reach.
 */
export const ApiItemTypeArrayProperty = (options: ApiEnumOptions = {}) =>
  applyDecorators(
    ApiProperty({ enum: ItemType, enumName: 'ItemType', isArray: true, ...options }),
    IsEnum(ItemType, { each: true }),
  );

export const ApiEquipSlotProperty = (options: ApiEnumOptions = {}) =>
  applyDecorators(
    ApiProperty({ enum: EquipSlot, enumName: 'EquipSlot', ...options }),
    IsEnum(EquipSlot),
  );

export const ApiTierProperty = (options: ApiEnumOptions = {}) =>
  applyDecorators(ApiProperty({ enum: Tier, enumName: 'Tier', ...options }), IsEnum(Tier));

export const ApiImbuementTierProperty = () =>
  applyDecorators(
    ApiProperty({ enum: ImbuementTier, enumName: 'ImbuementTier' }),
    IsEnum(ImbuementTier),
  );

export const ApiStatSourceProperty = () =>
  applyDecorators(ApiProperty({ enum: StatSource, enumName: 'StatSource' }), IsEnum(StatSource));

export const ApiCaptureSegmentProperty = () =>
  applyDecorators(
    ApiProperty({
      enum: CaptureSegment,
      enumName: 'CaptureSegment',
      description: 'Boss and trash are reported side by side; `all` is their sum',
    }),
    IsEnum(CaptureSegment),
  );

export const ApiCaptureKindProperty = () =>
  applyDecorators(
    ApiProperty({
      enum: CaptureKind,
      enumName: 'CaptureKind',
      description:
        'What the file recorded. A `boss_run` was fought outside every hunt, so it names none ' +
        'and its combat is attributed to one phase rather than to waves',
    }),
    IsEnum(CaptureKind),
  );

export const ApiCharacterPresenceProperty = () =>
  applyDecorators(
    ApiProperty({
      enum: CharacterPresence,
      enumName: 'CharacterPresence',
      description:
        'Whether the character was measured on both sides of the diff, or added or removed. ' +
        'One side only means the deltas are null — not a change against zero',
    }),
    IsEnum(CharacterPresence),
  );

export const ApiComparabilityReasonProperty = () =>
  applyDecorators(
    ApiProperty({
      enum: ComparabilityReason,
      enumName: 'ComparabilityReason',
      description:
        'Why the pair cannot be read as one experiment. `sharedStartSnapshot` is distinct from ' +
        '`noNodeDiffers` on purpose — the first means the respec went unrecorded, the second ' +
        'means there was none',
    }),
    IsEnum(ComparabilityReason),
  );

export const ApiComparabilityWarningProperty = () =>
  applyDecorators(
    ApiProperty({
      enum: ComparabilityWarning,
      enumName: 'ComparabilityWarning',
      description: 'A fact to weigh that does not disqualify the pair on its own',
    }),
    IsEnum(ComparabilityWarning),
  );

export const ApiElementProperty = () =>
  applyDecorators(ApiProperty({ enum: Element, enumName: 'Element' }), IsEnum(Element));

/** A list of elements rather than a value per element — a boss deals in some of the seven, not all. */
export const ApiElementArrayProperty = () =>
  applyDecorators(
    ApiProperty({
      enum: Element,
      enumName: 'Element',
      isArray: true,
      description: 'The elements the target deals damage in. `healing` is not one and is excluded',
    }),
    IsEnum(Element, { each: true }),
  );

export const ApiBossRarityProperty = () =>
  applyDecorators(
    ApiProperty({
      enum: BossRarity,
      enumName: 'BossRarity',
      description: 'How rare the game states the boss is — 78 archfoe, 14 nemesis, 4 bane',
    }),
    IsEnum(BossRarity),
  );

export const ApiTargetContextKindProperty = () =>
  applyDecorators(
    ApiProperty({
      enum: TargetContextKind,
      enumName: 'TargetContextKind',
      description:
        'What the planner is pointed at. `stage_boss` and `boss_run` carry a stated uncertainty ' +
        'rather than a fabricated number; `pvp` has no builder yet',
    }),
    IsEnum(TargetContextKind),
  );

export const ApiTargetVariantProperty = () =>
  applyDecorators(
    ApiProperty({
      enum: TargetVariant,
      enumName: 'TargetVariant',
      description: 'Which server multiplier table the creature is fought under',
    }),
    IsEnum(TargetVariant),
  );

/** Exposed as a list so the picker offers every variant without hardcoding one. */
export const ApiTargetVariantArrayProperty = () =>
  applyDecorators(
    ApiProperty({ enum: TargetVariant, enumName: 'TargetVariant', isArray: true }),
    IsEnum(TargetVariant, { each: true }),
  );

export const ApiPlannerObjectiveProperty = () =>
  applyDecorators(
    ApiProperty({
      enum: PlannerObjective,
      enumName: 'PlannerObjective',
      description: 'What the ranking optimises for',
    }),
    IsEnum(PlannerObjective),
  );

/**
 * On the contract before anything consumes it, deliberately: a planner added later must not have
 * to change the shape to say what it is optimising for.
 */
export const ApiPlannerObjectiveArrayProperty = () =>
  applyDecorators(
    ApiProperty({ enum: PlannerObjective, enumName: 'PlannerObjective', isArray: true }),
    IsEnum(PlannerObjective, { each: true }),
  );

export const ApiTalentNodeKindProperty = () =>
  applyDecorators(
    ApiProperty({
      enum: TalentNodeKind,
      enumName: 'TalentNodeKind',
      description:
        'A small is multi-rank and its cost accumulates per rank; a notable is single-rank and flat',
    }),
    IsEnum(TalentNodeKind),
  );

export const ApiTalentViolationRuleProperty = () =>
  applyDecorators(
    ApiProperty({
      enum: TalentViolationRule,
      enumName: 'TalentViolationRule',
      description:
        'Which rule the allocation broke. A caller repairs from this, so the set is closed and ' +
        'never widened into free prose',
    }),
    IsEnum(TalentViolationRule),
  );

/** Nullable: a capture whose state held still carries no reason at all. */
export const ApiHeterogeneityReasonProperty = () =>
  applyDecorators(
    ApiProperty({
      enum: HeterogeneityReason,
      enumName: 'HeterogeneityReason',
      nullable: true,
      description: 'Null exactly when the capture is not flagged',
    }),
    IsEnum(HeterogeneityReason),
  );

/**
 * The colour band a scored node falls in. **Nullable on purpose**: a node the filter values at
 * nothing is *unrated* and carries no tier at all. Dark green means "bad pick", and unrated is a
 * different claim — the screen renders it uncoloured.
 */
export const ApiScoreTierProperty = () =>
  applyDecorators(
    ApiProperty({
      enum: ScoreTier,
      enumName: 'ScoreTier',
      nullable: true,
      description: 'Null when the node is unrated on this scale — not the same as a low band',
    }),
    IsEnum(ScoreTier),
  );

/** Why a `special_*` node carries no blue score. Null when it carries one, or has no special. */
export const ApiSpecialUnratedReasonProperty = () =>
  applyDecorators(
    ApiProperty({
      enum: SpecialUnratedReason,
      enumName: 'SpecialUnratedReason',
      nullable: true,
      description: 'Each value is a refusal to guess, and each has a different fix',
    }),
    IsEnum(SpecialUnratedReason),
  );

/** Whether a node can be bought right now, decided independently of what it is worth. */
export const ApiNodeAffordabilityProperty = () =>
  applyDecorators(
    ApiProperty({
      enum: NodeAffordability,
      enumName: 'NodeAffordability',
      description:
        'Shown rather than inferred from colour: the cheap smalls never run out, so a top-tier ' +
        'node the budget cannot reach has to read as such',
    }),
    IsEnum(NodeAffordability),
  );
