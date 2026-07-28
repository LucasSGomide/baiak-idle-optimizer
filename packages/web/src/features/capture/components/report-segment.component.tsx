import {
  formatCount,
  formatPerHour,
  formatPercent,
  formatWaveTime,
  segmentLabel,
} from '../utils/capture-report-format.util';
import type { ReportCharacter, ReportSegment } from '../types/capture-report.type';

interface ReportSegmentPanelProps {
  segment: ReportSegment;
  /**
   * The game's bonuses panel disagrees with the measured crit rate (roadmap 05, bracketed rather
   * than resolved). When set, **every** crit figure is labelled — no crit number is published bare.
   */
  critRateIsDisputed: boolean;
}

/** Marks a crit figure as measured-but-contested, right where the number is. */
function CritFigure({ children, disputed }: { children: string; disputed: boolean }) {
  if (!disputed) return <>{children}</>;

  return (
    <span title="The game's bonuses panel disagrees with this measured rate">
      {children} <span className="text-amber-400">(disputed)</span>
    </span>
  );
}

function elementSummary(character: ReportCharacter): string {
  const withHits = character.elements.filter((element) => element.hits > 0);

  if (withHits.length === 0) return '—';

  return [...withHits]
    .sort((left, right) => right.damage - left.damage)
    .map((element) => `${element.element} ${formatCount(element.damage)}`)
    .join(' · ');
}

/**
 * One segment of a capture. Boss and trash render as two of these side by side and are never
 * blended: boss waves are 15.7% of all combat events, and averaging them into a single figure is
 * the specific error this screen exists not to commit.
 *
 * Heal contribution and sustain sit in the same table as damage share on purpose — that is what
 * makes a heal-focused build comparable to a damage one instead of looking like an empty column.
 */
export function ReportSegmentPanel({ segment, critRateIsDisputed }: ReportSegmentPanelProps) {
  return (
    <section
      aria-label={segmentLabel(segment.segment)}
      className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-5"
    >
      <header className="flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-lg font-semibold">{segmentLabel(segment.segment)}</h2>
        <p className="text-sm text-neutral-400">{formatWaveTime(segment.durationMs)}</p>
      </header>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <dt className="text-neutral-400">xp</dt>
        <dd>
          {formatCount(segment.xp)}{' '}
          <span className="text-neutral-500">({formatPerHour(segment.xpPerHour)})</span>
        </dd>
        <dt className="text-neutral-400">gold</dt>
        <dd>
          {formatCount(segment.gold)}{' '}
          <span className="text-neutral-500">({formatPerHour(segment.goldPerHour)})</span>
        </dd>
      </dl>

      {segment.characters.length === 0 ? (
        <p className="mt-4 text-sm text-neutral-400">No combat was recorded in these waves.</p>
      ) : (
        <table className="mt-4 w-full text-left text-sm">
          <caption className="sr-only">
            Damage, crit, healing and sustain per character for {segmentLabel(segment.segment)}
          </caption>
          <thead className="text-xs uppercase text-neutral-500">
            <tr>
              <th scope="col">Character</th>
              <th scope="col" className="text-right">
                Damage
              </th>
              <th scope="col" className="text-right">
                Share
              </th>
              <th scope="col" className="text-right">
                Crit
              </th>
              <th scope="col" className="text-right">
                Kills
              </th>
              <th scope="col" className="text-right">
                Healing
              </th>
              <th scope="col" className="text-right">
                Heal share
              </th>
              <th scope="col" className="text-right">
                Mana restored
              </th>
            </tr>
          </thead>
          <tbody>
            {segment.characters.map((character) => (
              <tr key={character.characterId} className="border-t border-neutral-800/70">
                <th scope="row" className="py-2 font-normal">
                  {character.name}
                  <span className="block text-xs text-neutral-500">
                    {elementSummary(character)}
                  </span>
                </th>
                <td className="text-right">{formatCount(character.damage)}</td>
                <td className="text-right">{formatPercent(character.damageShare)}</td>
                <td className="text-right">
                  <CritFigure disputed={critRateIsDisputed}>
                    {formatPercent(character.critRate)}
                  </CritFigure>
                </td>
                <td className="text-right">{formatCount(character.kills)}</td>
                <td className="text-right">{formatCount(character.healingDone)}</td>
                <td className="text-right">{formatPercent(character.healShare)}</td>
                <td className="text-right">{formatCount(character.manaRestored)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <p className="mt-3 text-xs text-neutral-500">
        Damage is damage inflicted, not damage-to-kill — the measured baseline overkills by ~13%.
      </p>
    </section>
  );
}
