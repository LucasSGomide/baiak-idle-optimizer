import type { RunSidePropsType } from './run-pair-comparability.vo';

/**
 * Captures 11 and 12 (`Tactics On` / `Tactics Off`, hunt 45, 2026-07-31) — the first pair that was
 * ever comparable. The two sides differ in `p_tactics` and nothing else.
 */
export const MOCK_RANKS = { p_might: 4, p_spirit: 2, p_zealot: 1 } as const;

export function mockRunSide(overrides?: Partial<RunSidePropsType>): RunSidePropsType {
  return {
    captureId: 12,
    huntId: 45,
    gameSnapshotId: 1,
    startSnapshotId: 18,
    memberCharacterIds: [1, 2, 3],
    levelByCharacterId: { 1: 268, 2: 244, 3: 184 },
    ranksByCharacterId: { 1: { ...MOCK_RANKS }, 2: {}, 3: {} },
    isHeterogeneous: false,
    ...overrides,
  };
}

/** The `Tactics On` side: the same build plus `p_tactics` at rank 3. */
export function mockRunSideWithTactics(overrides?: Partial<RunSidePropsType>): RunSidePropsType {
  return mockRunSide({
    captureId: 11,
    startSnapshotId: 17,
    ranksByCharacterId: { 1: { ...MOCK_RANKS, p_tactics: 3 }, 2: {}, 3: {} },
    ...overrides,
  });
}
