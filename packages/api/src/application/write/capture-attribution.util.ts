import type { CombatAttributionReportType } from '../../domain/aggregate/capture.aggregate';
import { Roster } from '../../domain/entity/roster.entity';
import type { Vocation } from '../../domain/value-object/vocation.enum';
import type { PartyMemberReadModel } from '../dao/character.dao';
import { toCombatEvent, type CaptureReadingsType } from './capture-frame.mapper';

/** What attribution produced, for the caller to log. Both halves are summaries, never per-row. */
export interface CaptureAttributionOutcomeType {
  report: CombatAttributionReportType;
  roster: Roster;
}

/**
 * Attributes one file's readings onto its capture: the roster the signals vote out, every combat
 * entry onto the wave live at its instant, and the four `fx` kinds onto theirs.
 *
 * Shared by the two commands that read a capture file — the load and the re-load — because the
 * result of loading a file must not depend on which command read it. A use case never imports
 * another use case (gotcha #4); this is the part they genuinely have in common, and it is pure.
 *
 * The wire format calls one index space three things — `slot`, `targetId`, `memberId`. The domain
 * calls it `memberId` throughout, so the rename happens here, at the boundary.
 */
export function attributeCapture(
  readings: CaptureReadingsType,
  party: readonly PartyMemberReadModel[],
): CaptureAttributionOutcomeType {
  const { capture } = readings;

  const roster = Roster.resolve({
    casts: readings.casts.map((cast) => ({ memberId: cast.slot, at: cast.at })),
    actions: readings.entries,
    heals: readings.heals.map((heal) => ({
      memberId: heal.targetId,
      amount: heal.amount,
      at: heal.at,
    })),
    levelups: readings.levelups,
    levelupLogs: readings.levelupLogs,
  });

  capture.assignRoster(roster);

  const report = capture.attribute(
    readings.entries.flatMap((entry) => {
      const event = toCombatEvent(entry);

      return event === undefined ? [] : [{ event, targetName: entry.targetName }];
    }),
    {
      vocations: new Set(party.map((member) => member.vocation as Vocation)),
      names: new Set(party.map((member) => member.name)),
    },
  );

  capture.attributeFx(readings.fx);

  return { report, roster };
}
