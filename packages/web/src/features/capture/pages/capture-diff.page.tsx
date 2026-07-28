import { useSearch } from '@tanstack/react-router';

import {
  useCaptureControllerList,
  useCaptureControllerReport,
} from '@/api/generated/captures/captures';
import {
  formatPercent,
  formatPerHour,
  segmentLabel,
  UNKNOWN,
} from '../utils/capture-report-format.util';
import type { CaptureReport } from '../types/capture-report.type';
import { diffReports, type CharacterDeltaType, type DeltaType } from '../utils/capture-diff.util';

/**
 * Replaces `report.py --diff`: pick two captures and see what moved. **No new endpoint** — both
 * sides come from `GET /captures/:id/report`, keyed per capture id so each report is cached and
 * shared with the single-capture screen, and the deltas are computed client-side.
 */
export function CaptureDiffPage() {
  const { before, after } = useSearch({ from: '/captures/compare' });
  const captures = useCaptureControllerList();
  const beforeReport = useCaptureControllerReport(before ?? 0, {
    query: { enabled: before !== undefined, retry: false },
  });
  const afterReport = useCaptureControllerReport(after ?? 0, {
    query: { enabled: after !== undefined, retry: false },
  });

  return (
    <section>
      <h1 className="text-xl font-semibold">Compare captures</h1>
      <p className="mt-1 text-sm text-neutral-400">
        Deltas are rates and shares, not raw totals — two captures of different length have
        incomparable sums.
      </p>

      <CaptureChoices captures={captures.data ?? []} before={before} after={after} />

      {(before === undefined || after === undefined) && (
        <p className="mt-6 text-sm text-neutral-400">Pick two captures to compare.</p>
      )}

      {(beforeReport.isError || afterReport.isError) && (
        <p role="alert" className="mt-6 text-sm text-red-400">
          Could not load both reports.
        </p>
      )}

      {beforeReport.data !== undefined && afterReport.data !== undefined && (
        <Diff before={beforeReport.data} after={afterReport.data} />
      )}
    </section>
  );
}

/**
 * The entry point from the report screen fills `before`; this picks the other side. Plain links so
 * the choice lives in the URL and a diff can be shared.
 */
function CaptureChoices({
  captures,
  before,
  after,
}: {
  captures: { id: number; huntName: string | null; startedAt: string }[];
  before: number | undefined;
  after: number | undefined;
}) {
  return (
    <div className="mt-4 flex flex-wrap gap-2 text-sm">
      {captures.map((capture) => {
        const role = capture.id === before ? 'before' : capture.id === after ? 'after' : undefined;

        return (
          <a
            key={capture.id}
            href={`/captures/compare?before=${String(before ?? capture.id)}&after=${String(
              before === undefined || before === capture.id ? (after ?? '') : capture.id,
            )}`}
            className={
              role === undefined
                ? 'rounded border border-neutral-800 px-2 py-1 text-neutral-300'
                : 'rounded border border-sky-700 bg-sky-950/40 px-2 py-1 text-sky-200'
            }
          >
            {capture.huntName ?? 'Unknown hunt'} #{capture.id}
            {role !== undefined && <span className="ml-1 text-xs">({role})</span>}
          </a>
        );
      })}
    </div>
  );
}

function DeltaCell({ value, format }: { value: DeltaType; format: (n: number | null) => string }) {
  if (value.delta === null) {
    return (
      <span title="Unknown on at least one side — not a delta against zero">
        {format(value.before)} → {format(value.after)}{' '}
        <span className="text-neutral-500">{UNKNOWN}</span>
      </span>
    );
  }

  const sign = value.delta > 0 ? '+' : '';
  const tone = value.delta > 0 ? 'text-emerald-400' : value.delta < 0 ? 'text-red-400' : '';

  return (
    <span>
      {format(value.before)} → {format(value.after)}{' '}
      <span className={tone}>
        ({sign}
        {format(value.delta)})
      </span>
    </span>
  );
}

function CharacterRow({
  character,
  critRateIsDisputed,
}: {
  character: CharacterDeltaType;
  critRateIsDisputed: boolean;
}) {
  return (
    <tr className="border-t border-neutral-800/70">
      <th scope="row" className="py-2 text-left font-normal">
        {character.name}
        {character.presence !== 'both' && (
          <span className="ml-2 rounded bg-neutral-800 px-1 text-xs uppercase text-neutral-300">
            {character.presence}
          </span>
        )}
      </th>
      <td>
        <DeltaCell value={character.damageShare} format={formatPercent} />
      </td>
      <td>
        <DeltaCell value={character.damagePerHour} format={formatPerHour} />
      </td>
      <td>
        <DeltaCell value={character.critRate} format={formatPercent} />
        {critRateIsDisputed && <span className="ml-1 text-amber-400">(disputed)</span>}
      </td>
      <td>
        <DeltaCell value={character.healShare} format={formatPercent} />
      </td>
    </tr>
  );
}

function Diff({ before, after }: { before: CaptureReport; after: CaptureReport }) {
  const diff = diffReports(before, after);

  return (
    <div className="mt-6">
      {diff.warnings.length > 0 && (
        <output
          aria-label="Comparability warnings"
          className="block rounded border border-amber-900/60 bg-amber-950/40 px-3 py-2 text-sm text-amber-200"
        >
          <p className="font-semibold">These captures may not be comparable</p>
          <ul className="mt-1 list-disc pl-5">
            {diff.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </output>
      )}

      {/* Boss against boss, trash against trash — never one capture's boss against another's blend. */}
      {diff.segments.map((segment) => (
        <section
          key={segment.segment}
          aria-label={`${segmentLabel(segment.segment)} diff`}
          className="mt-6"
        >
          <h2 className="text-lg font-semibold">{segmentLabel(segment.segment)}</h2>

          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:w-96">
            <dt className="text-neutral-400">xp per hour</dt>
            <dd>
              <DeltaCell value={segment.xpPerHour} format={formatPerHour} />
            </dd>
            <dt className="text-neutral-400">gold per hour</dt>
            <dd>
              <DeltaCell value={segment.goldPerHour} format={formatPerHour} />
            </dd>
          </dl>

          <table className="mt-3 w-full text-left text-sm">
            <caption className="sr-only">
              Per-character deltas for {segmentLabel(segment.segment)}
            </caption>
            <thead className="text-xs uppercase text-neutral-500">
              <tr>
                <th scope="col">Character</th>
                <th scope="col">Damage share</th>
                <th scope="col">Damage per hour</th>
                <th scope="col">Crit</th>
                <th scope="col">Heal share</th>
              </tr>
            </thead>
            <tbody>
              {segment.characters.map((character) => (
                <CharacterRow
                  key={character.characterId}
                  character={character}
                  critRateIsDisputed={diff.critRateIsDisputed}
                />
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
