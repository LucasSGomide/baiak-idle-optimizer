import { ComparabilityReason, ComparabilityWarning } from './comparability-reason.enum';
import { TalentAllocation, type NodeRankChangeType } from './talent-allocation.vo';

/** One capture reduced to the facts that decide whether it can be paired with another. */
export type RunSidePropsType = {
  captureId: number;
  huntId: number | null;
  gameSnapshotId: number;
  startSnapshotId: number | null;
  /** Character ids in the capture's roster. Order is irrelevant; the set is what matters. */
  memberCharacterIds: ReadonlyArray<number>;
  /** Level per character id, read from each member's snapshot at the start of the run. */
  levelByCharacterId: Readonly<Record<number, number>>;
  /** Talent ranks per character id at the start of the run. */
  ranksByCharacterId: Readonly<Record<number, Readonly<Record<string, number>>>>;
  isHeterogeneous: boolean;
};

export type ComparabilityProblemType = {
  reason: ComparabilityReason;
  /** Plain-language detail naming what actually differed — ids, node keys, hunt ids. */
  detail: string;
};

export type ComparabilityWarningType = {
  warning: ComparabilityWarning;
  detail: string;
};

/** The node under test, and how its rank moved. Present only when exactly one node differs. */
export type IndependentVariableType = NodeRankChangeType & {
  characterId: number;
};

/**
 * Whether two captures can be read as one experiment, and if so what the single difference between
 * them was.
 *
 * **This is the deliverable, not the damage number.** The first two attempts at an A/B run both
 * produced clean-looking captures whose respec no snapshot ever recorded, and a comparison that
 * trusted the operator would have reported a difference and credited it to the wrong cause. So the
 * refusal comes first and the delta is almost a by-product.
 *
 * Every problem is collected, never just the first: an operator repairing a run wants the whole
 * list, and "different hunt" found before "roster changed" would send them out to re-record twice.
 */
export class RunPairComparability {
  private constructor(
    public readonly problems: ReadonlyArray<ComparabilityProblemType>,
    public readonly warnings: ReadonlyArray<ComparabilityWarningType>,
    /** The one node that differs, or undefined whenever the pair is not comparable. */
    public readonly independentVariable: IndependentVariableType | undefined,
  ) {}

  static between(before: RunSidePropsType, after: RunSidePropsType): RunPairComparability {
    const problems: ComparabilityProblemType[] = [
      ...huntProblems(before, after),
      ...gameSnapshotProblems(before, after),
      ...rosterProblems(before, after),
      ...snapshotProblems(before, after),
    ];

    const changes = allocationChanges(before, after);

    problems.push(...nodeProblems(changes, before, after));

    return new RunPairComparability(
      Object.freeze(problems),
      Object.freeze([...levelWarnings(before, after), ...segmentWarnings(before, after)]),
      problems.length === 0 ? changes[0] : undefined,
    );
  }

  get isComparable(): boolean {
    return this.problems.length === 0;
  }
}

function huntProblems(
  before: RunSidePropsType,
  after: RunSidePropsType,
): ComparabilityProblemType[] {
  if (before.huntId === after.huntId) return [];

  return [
    {
      reason: ComparabilityReason.DIFFERENT_HUNT,
      detail: `Captures ran different hunts (${before.huntId ?? 'unknown'} and ${after.huntId ?? 'unknown'})`,
    },
  ];
}

/**
 * A game deploy can retune monsters, drops and the tree itself, so two runs either side of one are
 * not measuring the same world however identical the builds are.
 */
function gameSnapshotProblems(
  before: RunSidePropsType,
  after: RunSidePropsType,
): ComparabilityProblemType[] {
  if (before.gameSnapshotId === after.gameSnapshotId) return [];

  return [
    {
      reason: ComparabilityReason.DIFFERENT_GAME_SNAPSHOT,
      detail: `Captures ran against different game snapshots (${before.gameSnapshotId} and ${after.gameSnapshotId})`,
    },
  ];
}

function rosterProblems(
  before: RunSidePropsType,
  after: RunSidePropsType,
): ComparabilityProblemType[] {
  const beforeIds = [...before.memberCharacterIds].sort((left, right) => left - right);
  const afterIds = [...after.memberCharacterIds].sort((left, right) => left - right);

  if (beforeIds.join(',') === afterIds.join(',')) return [];

  return [
    {
      reason: ComparabilityReason.DIFFERENT_ROSTER,
      detail: `Captures had different party members ([${beforeIds.join(', ')}] and [${afterIds.join(', ')}])`,
    },
  ];
}

/**
 * The observed failure, twice over. Snapshots dedupe on `build_hash`, so two runs with no build
 * change legitimately share a snapshot id — which means sharing one is not evidence of a respec
 * being *absent*, it is evidence of the respec being **unrecorded**. The fix is a hard reload of
 * the game tab before snapshotting; the fix for "no node differs" is to actually respec. Different
 * mistakes, so different reasons.
 */
function snapshotProblems(
  before: RunSidePropsType,
  after: RunSidePropsType,
): ComparabilityProblemType[] {
  const missing = [before, after].filter((side) => side.startSnapshotId === null);

  if (missing.length > 0) {
    return [
      {
        reason: ComparabilityReason.MISSING_START_SNAPSHOT,
        detail: `No build was recorded at the start of capture ${missing
          .map((side) => side.captureId)
          .join(' and ')}`,
      },
    ];
  }

  if (before.startSnapshotId !== after.startSnapshotId) return [];

  return [
    {
      reason: ComparabilityReason.SHARED_START_SNAPSHOT,
      detail:
        `Both captures link start snapshot ${before.startSnapshotId}, so no respec between them ` +
        'was recorded — reload the game tab before snapshotting, then re-run the pair',
    },
  ];
}

/** Diffs every character's allocation, so a change on any party member is the pair's variable. */
function allocationChanges(
  before: RunSidePropsType,
  after: RunSidePropsType,
): IndependentVariableType[] {
  const characterIds = new Set([
    ...Object.keys(before.ranksByCharacterId),
    ...Object.keys(after.ranksByCharacterId),
  ]);

  return [...characterIds].flatMap((key) => {
    const characterId = Number(key);
    const beforeAllocation = TalentAllocation.create(before.ranksByCharacterId[characterId] ?? {});
    const afterAllocation = TalentAllocation.create(after.ranksByCharacterId[characterId] ?? {});

    return afterAllocation
      .differencesFrom(beforeAllocation)
      .map((change) => ({ ...change, characterId }));
  });
}

function nodeProblems(
  changes: IndependentVariableType[],
  before: RunSidePropsType,
  after: RunSidePropsType,
): ComparabilityProblemType[] {
  // A pair that shares a snapshot has already been refused for that, and every allocation would
  // then trivially match — saying "no node differs" on top would blame the wrong thing.
  if (before.startSnapshotId !== null && before.startSnapshotId === after.startSnapshotId)
    return [];

  if (changes.length === 1) return [];

  if (changes.length === 0) {
    return [
      {
        reason: ComparabilityReason.NO_NODE_DIFFERS,
        detail: 'The two builds are identical, so the pair has no independent variable',
      },
    ];
  }

  return [
    {
      reason: ComparabilityReason.MULTIPLE_NODES_DIFFER,
      detail: `${changes.length} nodes differ, so no single cause can be attributed: ${changes
        .map(
          (each) => `${each.gameKey} ${each.before}→${each.after} (character ${each.characterId})`,
        )
        .join(', ')}`,
    },
  ];
}

function levelWarnings(
  before: RunSidePropsType,
  after: RunSidePropsType,
): ComparabilityWarningType[] {
  const characterIds = new Set([
    ...Object.keys(before.levelByCharacterId),
    ...Object.keys(after.levelByCharacterId),
  ]);

  const gaps = [...characterIds]
    .map((key) => {
      const characterId = Number(key);

      return {
        characterId,
        before: before.levelByCharacterId[characterId],
        after: after.levelByCharacterId[characterId],
      };
    })
    .filter((gap) => gap.before !== gap.after);

  if (gaps.length === 0) return [];

  return [
    {
      warning: ComparabilityWarning.LEVEL_DIFFERS,
      detail: gaps
        .map(
          (gap) =>
            `character ${gap.characterId} was level ${gap.before ?? 'unknown'} then ${gap.after ?? 'unknown'}`,
        )
        .join(', '),
    },
  ];
}

function segmentWarnings(
  before: RunSidePropsType,
  after: RunSidePropsType,
): ComparabilityWarningType[] {
  const truncated = [before, after].filter((side) => side.isHeterogeneous);

  if (truncated.length === 0) return [];

  return [
    {
      warning: ComparabilityWarning.SEGMENT_TRUNCATED,
      detail: `Capture ${truncated
        .map((side) => side.captureId)
        .join(' and ')} went heterogeneous, so the rate rests on part of the run`,
    },
  ];
}
