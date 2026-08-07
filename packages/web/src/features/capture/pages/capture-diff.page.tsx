import { useSearch } from '@tanstack/react-router';
import type { ColumnDef } from '@tanstack/react-table';
import { useMemo, useState } from 'react';

import {
  useCaptureControllerDiff,
  useCaptureControllerList,
} from '@/api/generated/captures/captures';
import { Badge } from '@/shared/ui/badge';
import { Card, CardContent, CardHeader } from '@/shared/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible';
import { DataTable } from '@/shared/ui/data-table.component';
import type { CaptureDiff, CharacterDelta, Delta, SegmentDiff } from '../types/capture-diff.type';
import type { Capture } from '../types/capture.type';
import { formatHuntName } from '../utils/capture-format.util';
import {
  formatPercent,
  formatPerHour,
  segmentLabel,
  UNKNOWN,
} from '../utils/capture-report-format.util';

/** Run order: trash first, boss last. A segment the API adds later sorts after both. */
const SEGMENT_ORDER: ReadonlyArray<SegmentDiff['segment']> = ['trash', 'boss'];

function segmentRank(segment: SegmentDiff['segment']): number {
  const rank = SEGMENT_ORDER.indexOf(segment);

  return rank === -1 ? SEGMENT_ORDER.length : rank;
}

/**
 * Replaces `report.py --diff`: pick two captures and see what moved.
 *
 * The deltas come from `GET /captures/diff`. They used to be computed here, which put a game rule —
 * presence, per-hour normalisation, the mismatch threshold — in the front-end; the screen now
 * formats what it is given (CLAUDE.md non-negotiable 9).
 */
export function CaptureDiffPage() {
  const { before, after } = useSearch({ from: '/captures/compare' });
  const captures = useCaptureControllerList();
  const diff = useCaptureControllerDiff(
    { before: before ?? 0, after: after ?? 0 },
    { query: { enabled: before !== undefined && after !== undefined, retry: false } },
  );

  return (
    <section>
      <h1 className="text-xl font-semibold">Compare captures</h1>
      <p className="text-muted-foreground mt-1">
        Deltas are rates and shares, not raw totals — two captures of different length have
        incomparable sums.
      </p>

      <CaptureChoices captures={captures.data ?? []} before={before} after={after} />

      {(before === undefined || after === undefined) && (
        <p className="text-muted-foreground mt-6">Pick two captures to compare.</p>
      )}

      {diff.isError && (
        <p role="alert" className="text-destructive mt-6">
          Could not load both reports.
        </p>
      )}

      {diff.data !== undefined && <Diff diff={diff.data} />}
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
  captures: { id: number; kind: Capture['kind']; huntName: string | null; startedAt: string }[];
  before: number | undefined;
  after: number | undefined;
}) {
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {captures.map((capture) => {
        const role = capture.id === before ? 'before' : capture.id === after ? 'after' : undefined;

        return (
          <Badge key={capture.id} asChild variant={role === undefined ? 'outline' : 'default'}>
            <a
              href={`/captures/compare?before=${String(before ?? capture.id)}&after=${String(
                before === undefined || before === capture.id ? (after ?? '') : capture.id,
              )}`}
            >
              {formatHuntName(capture)} #{capture.id}
              {role !== undefined && <span>({role})</span>}
            </a>
          </Badge>
        );
      })}
    </div>
  );
}

/**
 * A delta keeps its sign and its direction affordance. The badge is what says improvement or
 * regression — the colour only reinforces a label that is already readable without it.
 */
function DeltaCell({ value, format }: { value: Delta; format: (n: number | null) => string }) {
  if (value.delta === null) {
    return (
      <span
        className="whitespace-nowrap"
        title="Unknown on at least one side — not a delta against zero"
      >
        {format(value.before)} → {format(value.after)} <Badge variant="secondary">{UNKNOWN}</Badge>
      </span>
    );
  }

  const sign = value.delta > 0 ? '+' : '';
  const variant =
    value.delta > 0
      ? ('success' as const)
      : value.delta < 0
        ? ('destructive' as const)
        : ('secondary' as const);

  return (
    <span className="whitespace-nowrap">
      {format(value.before)} → {format(value.after)}{' '}
      <Badge variant={variant}>
        {sign}
        {format(value.delta)}
      </Badge>
    </span>
  );
}

/** Five fixed columns, repeated per segment — the case `@tanstack/react-table` is here for. */
function deltaColumns(critRateIsDisputed: boolean): ColumnDef<CharacterDelta, unknown>[] {
  return [
    {
      id: 'character',
      header: 'Character',
      cell: ({ row }) => (
        <span className="flex items-center gap-2">
          {row.original.name}
          {row.original.presence !== 'both' && (
            <Badge variant="secondary">{row.original.presence}</Badge>
          )}
        </span>
      ),
    },
    {
      id: 'damageShare',
      header: 'Damage share',
      cell: ({ row }) => <DeltaCell value={row.original.damageShare} format={formatPercent} />,
    },
    {
      id: 'damagePerHour',
      header: 'Damage per hour',
      cell: ({ row }) => <DeltaCell value={row.original.damagePerHour} format={formatPerHour} />,
    },
    {
      id: 'crit',
      header: 'Crit',
      cell: ({ row }) => (
        <span className="whitespace-nowrap">
          <DeltaCell value={row.original.critRate} format={formatPercent} />
          {critRateIsDisputed && <span className="ml-1 text-amber-400">(disputed)</span>}
        </span>
      ),
    },
    {
      id: 'healShare',
      header: 'Heal share',
      cell: ({ row }) => <DeltaCell value={row.original.healShare} format={formatPercent} />,
    },
  ];
}

function Diff({ diff }: { diff: CaptureDiff }) {
  return (
    <div className="mt-6 space-y-4">
      {diff.warnings.length > 0 && (
        <output aria-label="Comparability warnings" className="block">
          <p className="flex items-center gap-2 font-semibold">
            <Badge variant="destructive">not comparable</Badge>
            These captures may not be comparable
          </p>
          <ul className="text-muted-foreground mt-1 list-disc pl-5">
            {diff.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </output>
      )}

      {/*
        Boss against boss, trash against trash — never one capture's boss against another's blend.
        The API sends boss first; the run order is trash then boss, and that is a render decision,
        so it is made here rather than by reshaping the response.
      */}
      {[...diff.segments]
        .sort((left, right) => segmentRank(left.segment) - segmentRank(right.segment))
        .map((segment) => (
          <SegmentDiff
            key={segment.segment}
            segment={segment}
            critRateIsDisputed={diff.critRateIsDisputed}
          />
        ))}
    </div>
  );
}

/**
 * The segment's rate deltas stay on screen; the per-character rows open. Five columns of
 * `before → after (delta)` is the row that broke lines, and it now scrolls inside its own table
 * rather than widening the page.
 */
function SegmentDiff({
  segment,
  critRateIsDisputed,
}: {
  segment: SegmentDiff;
  critRateIsDisputed: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const label = segmentLabel(segment.segment);
  const columns = useMemo(() => deltaColumns(critRateIsDisputed), [critRateIsDisputed]);

  return (
    <Card asChild>
      <section aria-label={`${label} diff`}>
        <Collapsible open={isOpen} onOpenChange={setIsOpen}>
          <CardHeader>
            <h2 className="text-base/6 font-semibold">{label}</h2>

            <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-[max-content_1fr] sm:w-fit">
              <dt className="text-muted-foreground">xp per hour</dt>
              <dd>
                <DeltaCell value={segment.xpPerHour} format={formatPerHour} />
              </dd>
              <dt className="text-muted-foreground">gold per hour</dt>
              <dd>
                <DeltaCell value={segment.goldPerHour} format={formatPerHour} />
              </dd>
            </dl>

            <CollapsibleTrigger className="text-muted-foreground hover:text-foreground mt-2 self-start rounded underline-offset-4 hover:underline">
              {isOpen ? `Hide ${label} characters` : `Show ${label} characters`}
            </CollapsibleTrigger>
          </CardHeader>

          <CollapsibleContent>
            <CardContent>
              <DataTable
                columns={columns}
                data={segment.characters}
                emptyMessage="Nobody was measured in these waves."
              />
            </CardContent>
          </CollapsibleContent>
        </Collapsible>
      </section>
    </Card>
  );
}
