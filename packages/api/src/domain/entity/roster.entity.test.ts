import { BadRequestException } from '@nestjs/common';

import { MemberResolution } from '../value-object/member-resolution.enum';
import {
  Roster,
  type ActionSignalType,
  type CastSignalType,
  type HealSignalType,
  type LevelupLogSignalType,
  type LevelupSignalType,
  type RosterSignalsType,
} from './roster.entity';

const T0 = 1784940243616;

function at(offsetMs: number): Date {
  return new Date(T0 + offsetMs);
}

function cast(memberId: number, offsetMs: number): CastSignalType {
  return { memberId, at: at(offsetMs) };
}

function action(vocation: string, offsetMs: number, overrides?: Partial<ActionSignalType>) {
  return {
    vocation,
    targetName: undefined,
    amount: 247,
    at: at(offsetMs),
    ...overrides,
  } satisfies ActionSignalType;
}

function healAction(targetName: string, offsetMs: number, amount: number): ActionSignalType {
  return action('druid', offsetMs, { targetName, amount });
}

function heal(memberId: number, offsetMs: number, amount: number): HealSignalType {
  return { memberId, amount, at: at(offsetMs) };
}

function levelup(memberId: number, offsetMs: number): LevelupSignalType {
  return { memberId, at: at(offsetMs) };
}

function levelupLog(name: string, offsetMs: number): LevelupLogSignalType {
  return { name, at: at(offsetMs) };
}

function signals(overrides?: Partial<RosterSignalsType>): RosterSignalsType {
  return {
    casts: [],
    actions: [],
    heals: [],
    levelups: [],
    levelupLogs: [],
    ...overrides,
  };
}

/** The reference captures' party: member 0 = Finório (paladin), member 1 = Finéco (druid). */
function makeSut() {
  return {
    sut: Roster,
    mockCasts: [cast(0, 0), cast(0, 1_000), cast(1, 5_000)],
    mockActions: [action('paladin', 10), action('paladin', 1_010), action('druid', 5_020)],
  };
}

describe('Roster', () => {
  describe('resolve', () => {
    it('should resolve a member from the cast vote, recording the signal and its strength', () => {
      const { sut, mockCasts, mockActions } = makeSut();

      const roster = sut.resolve(signals({ casts: mockCasts, actions: mockActions }));

      expect(roster.members).toEqual([
        {
          memberId: 0,
          vocation: 'paladin',
          name: undefined,
          resolvedBy: MemberResolution.CAST_VOTE,
          voteCount: 2,
        },
        {
          memberId: 1,
          vocation: 'druid',
          name: undefined,
          resolvedBy: MemberResolution.CAST_VOTE,
          voteCount: 1,
        },
      ]);
    });

    it('should resolve a member from the heal target, which yields a character name', () => {
      const { sut } = makeSut();

      const roster = sut.resolve(
        signals({ heals: [heal(0, 0, 498)], actions: [healAction('Finório', 5, 498)] }),
      );

      expect(roster.members).toEqual([
        expect.objectContaining({
          memberId: 0,
          name: 'Finório',
          vocation: undefined,
          resolvedBy: MemberResolution.HEAL_TARGET,
        }),
      ]);
    });

    it('should resolve a member from the levelup signal and its co-timed log', () => {
      const { sut } = makeSut();

      const roster = sut.resolve(
        signals({ levelups: [levelup(1, 0)], levelupLogs: [levelupLog('Finéco', 0)] }),
      );

      expect(roster.members).toEqual([
        expect.objectContaining({
          memberId: 1,
          name: 'Finéco',
          resolvedBy: MemberResolution.LEVELUP,
        }),
      ]);
    });

    it('should keep the strongest claim when several signals resolve the same member', () => {
      const { sut, mockCasts, mockActions } = makeSut();

      const roster = sut.resolve(
        signals({
          casts: mockCasts,
          actions: mockActions,
          // One levelup against two cast votes — the vote wins on volume.
          levelups: [levelup(0, 20_000)],
          levelupLogs: [levelupLog('Finório', 20_000)],
        }),
      );

      expect(roster.members[0]).toEqual(
        expect.objectContaining({ memberId: 0, resolvedBy: MemberResolution.CAST_VOTE }),
      );
    });

    it('should report a disagreement when the two name-yielding signals contradict', () => {
      const { sut } = makeSut();

      const roster = sut.resolve(
        signals({
          heals: [heal(0, 0, 498)],
          levelups: [levelup(0, 10_000)],
          // The heal says Finório, the levelup says somebody else.
          levelupLogs: [levelupLog('Finéco', 10_000)],
          actions: [healAction('Finório', 5, 498)],
        }),
      );

      expect(roster.disagreements).toEqual([expect.objectContaining({ memberId: 0 })]);
    });

    it('should not report a disagreement when the name signals agree', () => {
      const { sut } = makeSut();

      const roster = sut.resolve(
        signals({
          heals: [heal(0, 0, 498)],
          levelups: [levelup(0, 10_000)],
          levelupLogs: [levelupLog('Finório', 10_000)],
          actions: [healAction('Finório', 5, 498)],
        }),
      );

      expect(roster.disagreements).toEqual([]);
    });

    it('should reject a roster that would place two members on the same vocation', () => {
      const { sut } = makeSut();

      expect(() =>
        sut.resolve(
          signals({
            casts: [cast(0, 0), cast(1, 5_000)],
            actions: [action('paladin', 5), action('paladin', 5_005)],
          }),
        ),
      ).toThrow(BadRequestException);
    });

    it('should leave a member unresolved rather than guessing when no signal reaches it', () => {
      const { sut } = makeSut();

      const roster = sut.resolve(
        signals({
          // Member 1 casts, but nothing is co-timed with it, so no signal reaches it.
          casts: [cast(0, 0), cast(1, 60_000)],
          actions: [action('paladin', 5)],
        }),
      );

      expect(roster.members.map((member) => member.memberId)).toEqual([0]);
    });

    it('should cast no vote when two members acted in the same instant', () => {
      const { sut } = makeSut();

      const roster = sut.resolve(
        signals({ casts: [cast(0, 0)], actions: [action('paladin', 5), action('druid', 10)] }),
      );

      expect(roster.members).toEqual([]);
    });

    it('should not vote a heal onto a co-timed heal of a different amount', () => {
      const { sut } = makeSut();

      const roster = sut.resolve(
        signals({ heals: [heal(0, 0, 498)], actions: [healAction('Finório', 5, 123)] }),
      );

      expect(roster.members).toEqual([]);
    });

    it('should resolve nobody from an empty capture without failing', () => {
      const { sut } = makeSut();

      const roster = sut.resolve(signals());

      expect(roster.members).toEqual([]);
      expect(roster.disagreements).toEqual([]);
    });
  });

  /**
   * The window is tuned, not arbitrary: ±50ms is what gave 1894/0 (slot 0 → paladin) and 2056/0
   * (slot 1 → druid) clean votes on the reference capture. That file is 37 MB and gitignored, so
   * the tuning is pinned here by its boundary instead — widening or narrowing the window fails
   * these two.
   */
  describe('the 50ms co-timing window', () => {
    it('should match a signal at either edge of the window', () => {
      const { sut } = makeSut();

      const roster = sut.resolve(
        signals({
          casts: [cast(0, 0), cast(1, 10_000)],
          actions: [action('paladin', 50), action('druid', 9_950)],
        }),
      );

      expect(roster.members.map((member) => member.vocation)).toEqual(['paladin', 'druid']);
    });

    it('should not match a signal one millisecond outside the window', () => {
      const { sut } = makeSut();

      const roster = sut.resolve(
        signals({
          casts: [cast(0, 0), cast(1, 10_000)],
          actions: [action('paladin', 51), action('druid', 9_949)],
        }),
      );

      expect(roster.members).toEqual([]);
    });
  });
});
