import type { CombatAttributionReportType } from '../../domain/aggregate/capture.aggregate';
import { Roster } from '../../domain/entity/roster.entity';
import type { Vocation } from '../../domain/value-object/vocation.enum';
import type { PartyMemberReadModel } from '../dao/character.dao';
import type { MissileAbilityReadModel } from '../dao/missile-ability.dao';
import {
  FX_HIT,
  FX_PROJECTILE,
  toCombatEvent,
  type CaptureReadingsType,
} from './capture-frame.mapper';
import { linkHitsToEntries } from './capture-hit-link.util';
import { attributeSources } from './capture-source-attribution.util';

/** What attribution produced, for the caller to log. Both halves are summaries, never per-row. */
export interface CaptureAttributionOutcomeType {
  report: CombatAttributionReportType;
  roster: Roster;
  /** Combat events that came out carrying a source. Zero is the normal result for a melee party. */
  attributedSources: number;
}

/**
 * Attributes one file's readings onto its capture: the roster the signals vote out, every combat
 * entry onto the wave live at its instant, the four `fx` kinds onto theirs, and — from userscript
 * 2.6.0 onward — the ability behind each hit.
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
  missileAbilities: readonly MissileAbilityReadModel[] = [],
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

  // Empty for every capture recorded before the recorder kept `fx.hit`, and for one whose drop list
  // names it — so those load exactly as they did, with a null `foe_instance_id` throughout.
  const hitOf = linkHitsToEntries(readings.entries, readings.hits);
  const sourceOf = attributeIfRecorded(readings, missileAbilities);
  let attributedSources = 0;

  const report = capture.attribute(
    readings.entries.flatMap((entry) => {
      const hit = hitOf.get(entry);
      const source = hit === undefined ? undefined : sourceOf.get(hit);

      if (source !== undefined) attributedSources += 1;

      const event = toCombatEvent(entry, {
        foeInstanceId: hit?.targetId,
        sourceKind: source?.sourceKind,
        abilityId: source?.abilityId,
      });

      return event === undefined ? [] : [{ event, targetName: entry.targetName }];
    }),
    {
      vocations: new Set(party.map((member) => member.vocation as Vocation)),
      names: new Set(party.map((member) => member.name)),
    },
  );

  capture.attributeFx(readings.fx);

  return { report, roster, attributedSources };
}

/**
 * The gate. A capture whose recorder discarded `projectile` or `hit` cannot be attributed, and must
 * load exactly as it does today.
 *
 * It is checked explicitly rather than left to fall out of the empty readings, because the two
 * facts are different and the difference is the reason `recorder_fx_drop` is stored at all: an
 * absent subtype means "the game never sent it" *or* "the recorder dropped it", and only the drop
 * list can say which. A later change that starts inferring a source from something other than these
 * frames has to trip over this line.
 */
function attributeIfRecorded(
  readings: CaptureReadingsType,
  missileAbilities: readonly MissileAbilityReadModel[],
): ReturnType<typeof attributeSources> {
  const dropped = new Set(readings.capture.recorderFxDrop ?? []);

  if (dropped.has(FX_PROJECTILE) || dropped.has(FX_HIT)) return new Map();

  return attributeSources({
    projectiles: readings.projectiles,
    hits: readings.hits,
    casts: readings.casts,
    map: missileAbilities,
  });
}
