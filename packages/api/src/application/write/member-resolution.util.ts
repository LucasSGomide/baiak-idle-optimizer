import type { CombatlogEntryType } from './combatlog-frame.util';
import type { FxCastType, FxHealType, FxLevelupType, LevelupLogType } from './fx-frame.util';

/**
 * How a member was resolved. Twin of the `MemberResolution` Postgres enum — values byte-identical,
 * declarations separate (gotcha #3).
 */
export enum MemberResolution {
  CAST_VOTE = 'cast_vote',
  HEAL_TARGET = 'heal_target',
  LEVELUP = 'levelup',
}

/**
 * Two frames are treated as describing the same action when they land within this window. The
 * reference captures put co-timed frames on the *same millisecond*, so this is generous; ±50ms was
 * measured to give 1894/0 and 2056/0 clean votes with no contrary evidence at all.
 */
export const CO_TIMED_WINDOW_MS = 50;

export interface ResolvedMemberType {
  memberId: number;
  /** Set by the vote signal, which resolves to a vocation. */
  vocation?: string;
  /** Set by the heal-target and levelup signals, which resolve to a literal character name. */
  name?: string;
  resolvedBy: MemberResolution;
  voteCount: number;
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

/**
 * Signal 1 — the primary. `fx.cd {slot}` fires within milliseconds of the `combatlog` entry for the
 * same action, and `combatlog` names the actor's vocation. Windows where two members acted in the
 * same instant are ambiguous and cast no vote; on the reference captures the surviving votes were
 * unanimous (slot 0 → paladin 1894/0, slot 1 → druid 2056/0).
 */
export function voteSlotVocations(
  casts: FxCastType[],
  entries: CombatlogEntryType[],
): Map<number, Map<string, number>> {
  const sortedEntries = byTime(entries);
  const votes = new Map<number, Map<string, number>>();

  for (const cast of casts) {
    const vocations = new Set(
      coTimed(sortedEntries, cast.at, CO_TIMED_WINDOW_MS).map((entry) => entry.vocation),
    );

    // Ambiguous — two members acted in the same instant, so this window proves nothing.
    if (vocations.size !== 1) continue;

    const [vocation] = [...vocations];
    const tally = votes.get(cast.slot) ?? new Map<string, number>();

    tally.set(vocation as string, (tally.get(vocation as string) ?? 0) + 1);
    votes.set(cast.slot, tally);
  }

  return votes;
}

/**
 * Signal 2 — corroboration, and the only signal that yields a character *name* in bulk.
 * `fx.heal {targetId, amount}` matches the co-timed `healOther {target, amount}`; matching on the
 * amount as well as the instant is what keeps a simultaneous second heal from cross-contaminating.
 */
export function voteHealTargets(
  heals: FxHealType[],
  entries: CombatlogEntryType[],
): Map<number, Map<string, number>> {
  const healOthers = byTime(entries.filter((entry) => entry.targetName !== undefined));
  const votes = new Map<number, Map<string, number>>();

  for (const heal of heals) {
    const names = new Set(
      coTimed(healOthers, heal.at, CO_TIMED_WINDOW_MS)
        .filter((entry) => heal.amount === undefined || entry.amount === heal.amount)
        .map((entry) => entry.targetName as string),
    );

    if (names.size !== 1) continue;

    const [name] = [...names];
    const tally = votes.get(heal.targetId) ?? new Map<string, number>();

    tally.set(name as string, (tally.get(name as string) ?? 0) + 1);
    votes.set(heal.targetId, tally);
  }

  return votes;
}

/**
 * Signal 3 — exact but rare. `fx.levelup {memberId}` is co-timed to the millisecond with a `log`
 * frame naming the character. Only 8 events in a 123-minute capture, which is why it cannot be the
 * primary signal.
 */
export function voteLevelupNames(
  levelups: FxLevelupType[],
  logs: LevelupLogType[],
): Map<number, Map<string, number>> {
  const sortedLogs = byTime(logs);
  const votes = new Map<number, Map<string, number>>();

  for (const levelup of levelups) {
    const names = new Set(
      coTimed(sortedLogs, levelup.at, CO_TIMED_WINDOW_MS).map((log) => log.name),
    );

    if (names.size !== 1) continue;

    const [name] = [...names];
    const tally = votes.get(levelup.memberId) ?? new Map<string, number>();

    tally.set(name as string, (tally.get(name as string) ?? 0) + 1);
    votes.set(levelup.memberId, tally);
  }

  return votes;
}

export interface ResolveRosterInputType {
  casts: FxCastType[];
  heals: FxHealType[];
  levelups: FxLevelupType[];
  levelupLogs: LevelupLogType[];
  entries: CombatlogEntryType[];
}

export interface RosterDisagreementType {
  memberId: number;
  /** What each signal claimed, for the warning's structured context. */
  claims: { resolvedBy: MemberResolution; value: string; votes: number }[];
}

export interface ResolvedRosterType {
  members: ResolvedMemberType[];
  disagreements: RosterDisagreementType[];
}

/**
 * Combines the three signals into one roster.
 *
 * The cast vote wins on volume when signals disagree — it carries thousands of votes against the
 * levelup signal's handful — but a disagreement is reported so it can be logged rather than
 * silently absorbed. A member no signal resolved is simply absent: its `fx` rows get a null
 * `character_id` instead of a guess, because misattributing a cast is worse than not attributing it.
 */
export function resolveRoster(input: ResolveRosterInputType): ResolvedRosterType {
  const castVotes = voteSlotVocations(input.casts, input.entries);
  const healVotes = voteHealTargets(input.heals, input.entries);
  const levelupVotes = voteLevelupNames(input.levelups, input.levelupLogs);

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

    members.push({
      memberId,
      ...(winner.resolvedBy === MemberResolution.CAST_VOTE
        ? { vocation: winner.value }
        : { name: winner.value }),
      resolvedBy: winner.resolvedBy,
      voteCount: winner.votes,
    });
  }

  return { members, disagreements };
}
