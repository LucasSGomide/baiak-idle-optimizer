import { CombatEventKind } from '../../domain/value-object/combat-event-kind.enum';
import type { CombatlogEntryType } from './combatlog-frame.util';
import type { FxCastType, FxHealType, FxLevelupType, LevelupLogType } from './fx-frame.util';
import {
  MemberResolution,
  resolveRoster,
  voteHealTargets,
  voteLevelupNames,
  voteSlotVocations,
} from './member-resolution.util';

const T0 = 1784940243616;

function at(offsetMs: number): Date {
  return new Date(T0 + offsetMs);
}

function cast(slot: number, offsetMs: number, words = 'exori dir san'): FxCastType {
  return { slot, words, cdMs: 4000, gcdMs: 2000, group: 'attack', at: at(offsetMs) };
}

function entry(
  vocation: string,
  offsetMs: number,
  overrides?: Partial<CombatlogEntryType>,
): CombatlogEntryType {
  return {
    kind: CombatEventKind.DEALT,
    vocation,
    targetName: undefined,
    foeName: 'Glooth Bandit',
    element: 'holy',
    amount: 247,
    hp: undefined,
    mana: undefined,
    crit: false,
    fatal: false,
    killed: false,
    at: at(offsetMs),
    ...overrides,
  };
}

function healEntry(targetName: string, offsetMs: number, amount: number): CombatlogEntryType {
  return entry('druid', offsetMs, {
    kind: CombatEventKind.HEAL_OTHER,
    targetName,
    amount,
    foeName: undefined,
  });
}

function heal(targetId: number, offsetMs: number, amount: number): FxHealType {
  return { targetId, amount, at: at(offsetMs) };
}

function levelup(memberId: number, offsetMs: number): FxLevelupType {
  return { memberId, at: at(offsetMs) };
}

function levelupLog(name: string, offsetMs: number, level = 180): LevelupLogType {
  return { name, level, at: at(offsetMs) };
}

/** The reference captures' party: member 0 = Finório (paladin), member 1 = Finéco (druid). */
function makeSut() {
  const mockCasts = [cast(0, 0), cast(0, 1_000), cast(1, 5_000, 'exura sio')];
  const mockEntries = [entry('paladin', 10), entry('paladin', 1_010), entry('druid', 5_020)];

  return { sut: resolveRoster, mockCasts, mockEntries };
}

describe('member-resolution.util', () => {
  describe('voteSlotVocations', () => {
    it('should vote each slot onto the vocation acting at the same instant', () => {
      const { mockCasts, mockEntries } = makeSut();

      const votes = voteSlotVocations(mockCasts, mockEntries);

      expect(votes.get(0)).toEqual(new Map([['paladin', 2]]));
      expect(votes.get(1)).toEqual(new Map([['druid', 1]]));
    });

    it('should cast no vote when two members acted in the same instant', () => {
      const votes = voteSlotVocations([cast(0, 0)], [entry('paladin', 5), entry('druid', 10)]);

      expect(votes.size).toBe(0);
    });

    it('should cast no vote when nothing was co-timed with the cast', () => {
      const votes = voteSlotVocations([cast(0, 0)], [entry('paladin', 10_000)]);

      expect(votes.size).toBe(0);
    });
  });

  describe('voteHealTargets', () => {
    it('should map a heal target id to the healed character name', () => {
      const votes = voteHealTargets(
        [heal(0, 0, 498), heal(0, 3_000, 451)],
        [healEntry('Finório', 5, 498), healEntry('Finório', 3_005, 451)],
      );

      expect(votes.get(0)).toEqual(new Map([['Finório', 2]]));
    });

    it('should not vote when a co-timed heal of a different amount is the only candidate', () => {
      const votes = voteHealTargets([heal(0, 0, 498)], [healEntry('Finório', 5, 123)]);

      expect(votes.size).toBe(0);
    });
  });

  describe('voteLevelupNames', () => {
    it('should map a levelup member id to the co-timed log name', () => {
      const votes = voteLevelupNames([levelup(1, 0)], [levelupLog('Finéco', 0, 160)]);

      expect(votes.get(1)).toEqual(new Map([['Finéco', 1]]));
    });
  });

  describe('resolveRoster', () => {
    it('should resolve members from the cast vote, recording the signal and its strength', () => {
      const { sut, mockCasts, mockEntries } = makeSut();

      const { members } = sut({
        casts: mockCasts,
        heals: [],
        levelups: [],
        levelupLogs: [],
        entries: mockEntries,
      });

      expect(members).toEqual([
        {
          memberId: 0,
          vocation: 'paladin',
          resolvedBy: MemberResolution.CAST_VOTE,
          voteCount: 2,
        },
        { memberId: 1, vocation: 'druid', resolvedBy: MemberResolution.CAST_VOTE, voteCount: 1 },
      ]);
    });

    it('should keep the strongest signal when several resolve the same member', () => {
      const { sut, mockCasts, mockEntries } = makeSut();

      const { members } = sut({
        casts: mockCasts,
        heals: [],
        // One levelup against two cast votes — the vote wins on volume.
        levelups: [levelup(0, 20_000)],
        levelupLogs: [levelupLog('Finório', 20_000)],
        entries: mockEntries,
      });

      expect(members[0]).toEqual(
        expect.objectContaining({ memberId: 0, resolvedBy: MemberResolution.CAST_VOTE }),
      );
    });

    it('should report a disagreement when the two name-yielding signals contradict', () => {
      const { sut } = makeSut();

      const { disagreements } = sut({
        casts: [],
        heals: [heal(0, 0, 498)],
        levelups: [levelup(0, 10_000)],
        // The heal says Finório, the levelup says somebody else.
        levelupLogs: [levelupLog('Finéco', 10_000)],
        entries: [healEntry('Finório', 5, 498)],
      });

      expect(disagreements).toEqual([expect.objectContaining({ memberId: 0 })]);
    });

    it('should not report a disagreement when the name signals agree', () => {
      const { sut } = makeSut();

      const { disagreements } = sut({
        casts: [],
        heals: [heal(0, 0, 498)],
        levelups: [levelup(0, 10_000)],
        levelupLogs: [levelupLog('Finório', 10_000)],
        entries: [healEntry('Finório', 5, 498)],
      });

      expect(disagreements).toEqual([]);
    });

    it('should leave a member unresolved rather than guessing when no signal reaches it', () => {
      const { sut } = makeSut();

      const { members } = sut({
        // Slot 1 casts, but nothing is co-timed with it, so no signal reaches member 1.
        casts: [cast(0, 0), cast(1, 60_000)],
        heals: [],
        levelups: [],
        levelupLogs: [],
        entries: [entry('paladin', 5)],
      });

      expect(members.map((member) => member.memberId)).toEqual([0]);
    });

    it('should resolve nobody from an empty capture without failing', () => {
      const { sut } = makeSut();

      expect(sut({ casts: [], heals: [], levelups: [], levelupLogs: [], entries: [] })).toEqual({
        members: [],
        disagreements: [],
      });
    });
  });
});
