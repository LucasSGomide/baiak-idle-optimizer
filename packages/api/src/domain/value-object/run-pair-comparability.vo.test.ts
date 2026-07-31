import { ComparabilityReason, ComparabilityWarning } from './comparability-reason.enum';
import { mockRunSide, mockRunSideWithTactics } from './run-pair-comparability.vo.mock';
import { RunPairComparability, type RunSidePropsType } from './run-pair-comparability.vo';

function makeSut(props?: {
  before?: Partial<RunSidePropsType>;
  after?: Partial<RunSidePropsType>;
}) {
  return RunPairComparability.between(
    mockRunSide(props?.before),
    mockRunSideWithTactics(props?.after),
  );
}

const reasonsOf = (sut: RunPairComparability) => sut.problems.map((problem) => problem.reason);

describe('RunPairComparability', () => {
  describe('between', () => {
    it('should accept a pair differing in exactly one talent node', () => {
      const sut = makeSut();

      expect(sut.isComparable).toBe(true);
      expect(sut.problems).toHaveLength(0);
      expect(sut.independentVariable).toEqual({
        gameKey: 'p_tactics',
        characterId: 1,
        before: 0,
        after: 3,
      });
    });

    it('should refuse a pair run on different hunts and name the mismatch', () => {
      const sut = makeSut({ after: { huntId: 22 } });

      expect(sut.isComparable).toBe(false);
      expect(reasonsOf(sut)).toContain(ComparabilityReason.DIFFERENT_HUNT);
      expect(sut.problems[0]?.detail).toContain('45');
      expect(sut.problems[0]?.detail).toContain('22');
    });

    it('should refuse a pair with different party members and name them', () => {
      const sut = makeSut({ after: { memberCharacterIds: [1, 2] } });

      expect(sut.isComparable).toBe(false);
      expect(reasonsOf(sut)).toContain(ComparabilityReason.DIFFERENT_ROSTER);
      expect(
        sut.problems.find((each) => each.reason === ComparabilityReason.DIFFERENT_ROSTER)?.detail,
      ).toContain('[1, 2, 3]');
    });

    it('should treat a reordered roster as the same roster', () => {
      const sut = makeSut({ after: { memberCharacterIds: [3, 1, 2] } });

      expect(reasonsOf(sut)).not.toContain(ComparabilityReason.DIFFERENT_ROSTER);
    });

    it('should refuse a pair run against different game snapshots', () => {
      const sut = makeSut({ after: { gameSnapshotId: 2 } });

      expect(reasonsOf(sut)).toContain(ComparabilityReason.DIFFERENT_GAME_SNAPSHOT);
    });

    it('should refuse a pair sharing one start snapshot, distinctly from "no node differs"', () => {
      const sut = makeSut({
        // What captures 5/6 and 7-10 both did: the respec was never snapshotted, so both sides
        // carry the same build and the same snapshot id.
        after: { startSnapshotId: 18, ranksByCharacterId: mockRunSide().ranksByCharacterId },
      });

      expect(sut.isComparable).toBe(false);
      expect(reasonsOf(sut)).toContain(ComparabilityReason.SHARED_START_SNAPSHOT);
      expect(reasonsOf(sut)).not.toContain(ComparabilityReason.NO_NODE_DIFFERS);
    });

    it('should refuse a pair whose builds are identical under distinct snapshots', () => {
      const sut = makeSut({ after: { ranksByCharacterId: mockRunSide().ranksByCharacterId } });

      expect(reasonsOf(sut)).toContain(ComparabilityReason.NO_NODE_DIFFERS);
      expect(reasonsOf(sut)).not.toContain(ComparabilityReason.SHARED_START_SNAPSHOT);
    });

    it('should refuse a capture with no build recorded at its start', () => {
      const sut = makeSut({ after: { startSnapshotId: null } });

      expect(reasonsOf(sut)).toContain(ComparabilityReason.MISSING_START_SNAPSHOT);
    });

    it('should refuse a pair differing in two or more nodes and name every one', () => {
      const sut = makeSut({
        after: {
          ranksByCharacterId: {
            1: { p_might: 5, p_spirit: 2, p_zealot: 1, p_tactics: 3 },
            2: {},
            3: {},
          },
        },
      });

      const detail = sut.problems.find(
        (each) => each.reason === ComparabilityReason.MULTIPLE_NODES_DIFFER,
      )?.detail;

      expect(sut.isComparable).toBe(false);
      expect(detail).toContain('p_might 4→5');
      expect(detail).toContain('p_tactics 0→3');
      expect(sut.independentVariable).toBeUndefined();
    });

    it('should count a node change on any party member, not just the first', () => {
      const sut = makeSut({
        after: {
          ranksByCharacterId: {
            1: { ...mockRunSide().ranksByCharacterId[1] },
            2: { d_tactics: 3 },
            3: {},
          },
        },
      });

      expect(sut.isComparable).toBe(true);
      expect(sut.independentVariable?.characterId).toBe(2);
      expect(sut.independentVariable?.gameKey).toBe('d_tactics');
    });

    it('should list every problem rather than stopping at the first', () => {
      const sut = makeSut({
        after: {
          huntId: 22,
          gameSnapshotId: 2,
          memberCharacterIds: [1, 2],
          ranksByCharacterId: mockRunSide().ranksByCharacterId,
        },
      });

      expect(reasonsOf(sut)).toEqual(
        expect.arrayContaining([
          ComparabilityReason.DIFFERENT_HUNT,
          ComparabilityReason.DIFFERENT_GAME_SNAPSHOT,
          ComparabilityReason.DIFFERENT_ROSTER,
          ComparabilityReason.NO_NODE_DIFFERS,
        ]),
      );
      expect(sut.problems.length).toBeGreaterThanOrEqual(4);
    });

    it('should never report an independent variable for a pair it refused', () => {
      const sut = makeSut({ after: { huntId: 22 } });

      expect(sut.independentVariable).toBeUndefined();
    });
  });

  describe('warnings', () => {
    it('should warn about a level difference without refusing the pair', () => {
      const sut = makeSut({ after: { levelByCharacterId: { 1: 268, 2: 244, 3: 187 } } });

      expect(sut.isComparable).toBe(true);
      expect(sut.warnings.map((each) => each.warning)).toContain(
        ComparabilityWarning.LEVEL_DIFFERS,
      );
      expect(sut.warnings[0]?.detail).toContain('character 3 was level 184 then 187');
    });

    it('should not warn when every member held their level', () => {
      expect(makeSut().warnings).toHaveLength(0);
    });

    it('should warn when either capture went heterogeneous', () => {
      const sut = makeSut({ after: { isHeterogeneous: true } });

      expect(sut.isComparable).toBe(true);
      expect(sut.warnings.map((each) => each.warning)).toContain(
        ComparabilityWarning.SEGMENT_TRUNCATED,
      );
    });
  });
});
