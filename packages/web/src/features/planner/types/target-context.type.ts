import type {
  ElementValueResponseDto,
  PlannerObjective,
  TargetContextKind,
  TargetCatalogResponseDto,
  TargetContextResponseDto,
  TargetOptionResponseDto,
  TargetVariant,
} from '@/api/generated/model';

/**
 * Same reasoning as the capture feature's type files: the picker renders from props and may not
 * import the generated client itself (architecture-web.md, Enforced rules 2). Aliasing the contract
 * here keeps it typed by the API, so a contract change fails the typecheck rather than the tests.
 */
export type TargetCatalog = TargetCatalogResponseDto;
export type TargetOption = TargetOptionResponseDto;
export type TargetContext = TargetContextResponseDto;
export type ElementValue = ElementValueResponseDto;
export type Objective = PlannerObjective;
export type Variant = TargetVariant;
export type Kind = TargetContextKind;

/**
 * What the picker emits. A hunt is picked by its id; a stage boss is a *monster* target, which is
 * why the two are not one field — the API has a route each, and collapsing them here would put the
 * discrimination back in the front-end.
 */
export type TargetSelection =
  { kind: 'hunt'; huntId: number } | { kind: 'monster'; monsterId: number };

export type ContextSelection = {
  target: TargetSelection;
  variant: Variant;
  objective: Objective;
};
