import type {
  MarginalLadderEntryResponseDto,
  NodeScoreResponseDto,
  MarginalLadderResponseDto,
  SnapshotStatResponseDto,
  TalentEvaluationErrorResponseDto,
  TalentEvaluationResponseDto,
  CharacterResponseDto,
  FilterPresetResponseDto,
  ImportedBuildResponseDto,
  TargetOptionResponseDto,
  TalentNodeResponseDto,
  TalentTreeResponseDto,
  TreeScoreResponseDto,
  TalentViolationResponseDto,
  Vocation,
} from '@/api/generated/model';

/**
 * Same reasoning as the target-context types: components render from props and may not import the
 * generated client themselves (architecture-web.md, Enforced rules 2). Aliasing the contract here
 * keeps the screen typed by the API, so a contract change fails the typecheck rather than the tests.
 */
export type TalentTree = TalentTreeResponseDto;
export type TalentNode = TalentNodeResponseDto;
export type TalentEvaluation = TalentEvaluationResponseDto;
export type TalentEvaluationError = TalentEvaluationErrorResponseDto;
export type TalentViolation = TalentViolationResponseDto;
export type MarginalLadder = MarginalLadderResponseDto;
export type MarginalLadderEntry = MarginalLadderEntryResponseDto;
export type StatEntry = SnapshotStatResponseDto;
export type TreeScore = TreeScoreResponseDto;
export type NodeScore = NodeScoreResponseDto;
export type FilterPreset = FilterPresetResponseDto;
export type TargetOption = TargetOptionResponseDto;
export type ImportedBuild = ImportedBuildResponseDto;
export type PlannerCharacter = CharacterResponseDto;
export type PlannerVocation = Vocation;

/** Node game key → held rank. The screen's only piece of state; a build round-trips as its code. */
export type Allocation = Readonly<Record<string, number>>;
