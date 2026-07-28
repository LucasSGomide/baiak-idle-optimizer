import { BadRequestException } from '@nestjs/common';

import { MemberResolution } from '../value-object/member-resolution.enum';

/**
 * Two frames are treated as describing the same action when they land within this window. The
 * reference captures put co-timed frames on the *same millisecond*, so this is generous; ±50ms was
 * measured to give 1894/0 (slot 0 → paladin) and 2056/0 (slot 1 → druid) clean votes with no
 * contrary evidence at all. Widening or narrowing it re-opens that tuning.
 */
export const CO_TIMED_WINDOW_MS = 50;

/** `fx.cd` — a member used a spell. Which member is exactly what the roster is trying to learn. */
export interface CastSignalType {
  memberId: number;
  at: Date;
}

/** A combatlog line. It names the actor's *vocation*, which is what the cast vote is voting on. */
export interface ActionSignalType {
  vocation: string;
  /** `healOther`'s beneficiary — a literal character name, and the heal signal's evidence. */
  targetName: string | undefined;
  amount: number | undefined;
  at: Date;
}

/** `fx.heal` — matched to a co-timed `healOther` by amount as well as instant. */
export interface HealSignalType {
  memberId: number;
  amount: number | undefined;
  at: Date;
}

/** `fx.levelup` — exact but rare, ~8 events in a two-hour capture. */
export interface LevelupSignalType {
  memberId: number;
  at: Date;
}

/** The `log` frame co-timed with `fx.levelup`, naming the character that levelled. */
export interface LevelupLogSignalType {
  name: string;
  at: Date;
}

export interface RosterSignalsType {
  casts: CastSignalType[];
  actions: ActionSignalType[];
  heals: HealSignalType[];
  levelups: LevelupSignalType[];
  levelupLogs: LevelupLogSignalType[];
}

export interface ResolvedMemberType {
  memberId: number;
  /** Set by the cast vote, which resolves to a vocation. */
  vocation: string | undefined;
  /** Set by the heal-target and levelup signals, which resolve to a literal character name. */
  name: string | undefined;
  resolvedBy: MemberResolution;
  voteCount: number;
}

export interface RosterDisagreementType {
  memberId: number;
  /** What each signal claimed, for the warning's structured context. */
  claims: { resolvedBy: MemberResolution; value: string; votes: number }[];
}

interface TimedType {
  at: Date;
}

/** Binary search over a time-sorted list for everything inside the co-timing window. */
function coTimed<T extends TimedType>(sorted: T[], at: Date, windowMs: number): T[] {
  const target = at.getTime();
  let low = 0;
  let high = sorted.length;

  while (low < high) {
    const mid = (low + high) >>> 1;
    if ((sorted[mid] as T).at.getTime() < target - windowMs) low = mid + 1;
    else high = mid;
  }

  const found: T[] = [];

  for (let index = low; index < sorted.length; index += 1) {
    const candidate = sorted[index] as T;

    if (candidate.at.getTime() > target + windowMs) break;

    found.push(candidate);
  }

  return found;
}

function byTime<T extends TimedType>(items: T[]): T[] {
  return [...items].sort((left, right) => left.at.getTime() - right.at.getTime());
}

function strongest(tally: Map<string, number>): { key: string; count: number } | undefined {
  let best: { key: string; count: number } | undefined;

  for (const [key, count] of tally) {
    if (best === undefined || count > best.count) best = { key, count };
  }

  return best;
}

function addVote(votes: Map<number, Map<string, number>>, memberId: number, value: string): void {
  const tally = votes.get(memberId) ?? new Map<string, number>();

  tally.set(value, (tally.get(value) ?? 0) + 1);
  votes.set(memberId, tally);
}

/**
 * The party a capture was recorded with, derived from the capture itself.
 *
 * The game never names who is in which member slot, so the roster is *voted* on from three
 * independent signals. The party's central invariant — one character per vocation — is what makes
 * that possible at all: a combatlog line names only a vocation, and attribution by `voc` alone is
 * unambiguous precisely because no two party members share one. The same invariant is enforced here,
 * so a capture that would place two members on one vocation is rejected rather than half-attributed.
 *
 * Encapsulation is the payoff: the vote tallies stay private. A caller sees the members that were
 * resolved and the disagreements worth logging, never the arithmetic that produced them.
 */
export class Roster {
  private constructor(
    private readonly resolved: ResolvedMemberType[],
    private readonly disagreed: RosterDisagreementType[],
  ) {}

  /**
   * Combines the three signals into one roster.
   *
   * The cast vote wins on volume when signals disagree — it carries thousands of votes against the
   * levelup signal's handful — but a disagreement is reported so it can be logged rather than
   * silently absorbed. A member no signal resolved is simply absent: its `fx` rows get a null
   * `character_id` instead of a guess, because misattributing a cast is worse than not attributing
   * it.
   */
  static resolve(signals: RosterSignalsType): Roster {
    const castVotes = Roster.voteSlotVocations(signals.casts, signals.actions);
    const healVotes = Roster.voteHealTargets(signals.heals, signals.actions);
    const levelupVotes = Roster.voteLevelupNames(signals.levelups, signals.levelupLogs);

    const memberIds = new Set([...castVotes.keys(), ...healVotes.keys(), ...levelupVotes.keys()]);
    const members: ResolvedMemberType[] = [];
    const disagreements: RosterDisagreementType[] = [];

    for (const memberId of [...memberIds].sort((left, right) => left - right)) {
      const byCast = strongest(castVotes.get(memberId) ?? new Map());
      const byHeal = strongest(healVotes.get(memberId) ?? new Map());
      const byLevelup = strongest(levelupVotes.get(memberId) ?? new Map());

      const claims = [
        byCast === undefined
          ? undefined
          : { resolvedBy: MemberResolution.CAST_VOTE, value: byCast.key, votes: byCast.count },
        byHeal === undefined
          ? undefined
          : { resolvedBy: MemberResolution.HEAL_TARGET, value: byHeal.key, votes: byHeal.count },
        byLevelup === undefined
          ? undefined
          : { resolvedBy: MemberResolution.LEVELUP, value: byLevelup.key, votes: byLevelup.count },
      ].filter((claim) => claim !== undefined);

      // The two name-yielding signals are directly comparable; the vote signal names a vocation, so
      // it can never contradict them textually and is only checked against itself.
      const named = claims.filter((claim) => claim.resolvedBy !== MemberResolution.CAST_VOTE);

      if (new Set(named.map((claim) => claim.value)).size > 1) {
        disagreements.push({ memberId, claims });
      }

      const winner = [...claims].sort((left, right) => right.votes - left.votes)[0];

      if (winner === undefined) continue;

      const isVocation = winner.resolvedBy === MemberResolution.CAST_VOTE;

      members.push({
        memberId,
        vocation: isVocation ? winner.value : undefined,
        name: isVocation ? undefined : winner.value,
        resolvedBy: winner.resolvedBy,
        voteCount: winner.votes,
      });
    }

    Roster.rejectDuplicateVocations(members);

    return new Roster(members, disagreements);
  }

  /** The members the signals resolved, ascending by member id. Never a guess. */
  get members(): readonly ResolvedMemberType[] {
    return this.resolved;
  }

  /** Members whose name-yielding signals contradicted each other, for the caller to log. */
  get disagreements(): readonly RosterDisagreementType[] {
    return this.disagreed;
  }

  /**
   * One character per vocation is the party invariant this whole derivation rests on. Two members
   * voted onto the same vocation means the votes are not trustworthy, and attributing by `voc`
   * downstream would silently merge two characters.
   */
  private static rejectDuplicateVocations(members: ResolvedMemberType[]): void {
    const seen = new Set<string>();

    for (const member of members) {
      if (member.vocation === undefined) continue;

      if (seen.has(member.vocation)) {
        throw new BadRequestException(
          `Roster resolved two capture members onto the vocation "${member.vocation}" — a party holds one character per vocation`,
        );
      }

      seen.add(member.vocation);
    }
  }

  /**
   * Signal 1 — the primary. `fx.cd {slot}` fires within milliseconds of the combatlog entry for the
   * same action, and the entry names the actor's vocation. Windows where two members acted in the
   * same instant are ambiguous and cast no vote; on the reference capture the surviving votes were
   * unanimous (slot 0 → paladin 1894/0, slot 1 → druid 2056/0).
   */
  private static voteSlotVocations(
    casts: CastSignalType[],
    actions: ActionSignalType[],
  ): Map<number, Map<string, number>> {
    const sorted = byTime(actions);
    const votes = new Map<number, Map<string, number>>();

    for (const cast of casts) {
      const vocations = new Set(
        coTimed(sorted, cast.at, CO_TIMED_WINDOW_MS).map((action) => action.vocation),
      );

      // Ambiguous — two members acted in the same instant, so this window proves nothing.
      if (vocations.size !== 1) continue;

      addVote(votes, cast.memberId, [...vocations][0] as string);
    }

    return votes;
  }

  /**
   * Signal 2 — corroboration, and the only signal that yields a character *name* in bulk.
   * `fx.heal {targetId, amount}` matches the co-timed `healOther {target, amount}`; matching on the
   * amount as well as the instant is what keeps a simultaneous second heal from cross-contaminating.
   */
  private static voteHealTargets(
    heals: HealSignalType[],
    actions: ActionSignalType[],
  ): Map<number, Map<string, number>> {
    const healOthers = byTime(actions.filter((action) => action.targetName !== undefined));
    const votes = new Map<number, Map<string, number>>();

    for (const heal of heals) {
      const names = new Set(
        coTimed(healOthers, heal.at, CO_TIMED_WINDOW_MS)
          .filter((action) => heal.amount === undefined || action.amount === heal.amount)
          .map((action) => action.targetName as string),
      );

      if (names.size !== 1) continue;

      addVote(votes, heal.memberId, [...names][0] as string);
    }

    return votes;
  }

  /**
   * Signal 3 — exact but rare. `fx.levelup {memberId}` is co-timed to the millisecond with a `log`
   * frame naming the character. Only 8 events in a 123-minute capture, which is why it cannot be the
   * primary signal.
   */
  private static voteLevelupNames(
    levelups: LevelupSignalType[],
    logs: LevelupLogSignalType[],
  ): Map<number, Map<string, number>> {
    const sorted = byTime(logs);
    const votes = new Map<number, Map<string, number>>();

    for (const levelup of levelups) {
      const names = new Set(coTimed(sorted, levelup.at, CO_TIMED_WINDOW_MS).map((log) => log.name));

      if (names.size !== 1) continue;

      addVote(votes, levelup.memberId, [...names][0] as string);
    }

    return votes;
  }
}
