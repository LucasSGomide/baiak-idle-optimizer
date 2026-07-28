import type { ColumnDef } from '@tanstack/react-table';
import { useMemo, useState } from 'react';

import { Badge } from '@/shared/ui/badge';
import { Card, CardContent, CardHeader } from '@/shared/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible';
import { DataTable } from '@/shared/ui/data-table.component';
import type { ReportCharacter, ReportSegment } from '../types/capture-report.type';
import {
  formatCount,
  formatPerHour,
  formatPercent,
  formatWaveTime,
  segmentLabel,
} from '../utils/capture-report-format.util';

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
 * The column set is fixed and repeated for every segment, which is what `@tanstack/react-table`
 * buys here — declared once, rendered per segment, rather than eight `<th>`/`<td>` pairs kept in
 * sync by hand.
 */
function characterColumns(critRateIsDisputed: boolean): ColumnDef<ReportCharacter, unknown>[] {
  return [
    {
      id: 'character',
      header: 'Character',
      cell: ({ row }) => (
        <>
          {row.original.name}
          <span className="text-muted-foreground block text-xs/4">
            {elementSummary(row.original)}
          </span>
        </>
      ),
    },
    {
      id: 'damage',
      header: () => <span className="block text-right">Damage</span>,
      cell: ({ row }) => <Figure>{formatCount(row.original.damage)}</Figure>,
    },
    {
      id: 'share',
      header: () => <span className="block text-right">Share</span>,
      cell: ({ row }) => <Figure>{formatPercent(row.original.damageShare)}</Figure>,
    },
    {
      id: 'crit',
      header: () => <span className="block text-right">Crit</span>,
      cell: ({ row }) => (
        <div className="text-right tabular-nums">
          <CritFigure disputed={critRateIsDisputed}>
            {formatPercent(row.original.critRate)}
          </CritFigure>
        </div>
      ),
    },
    {
      id: 'kills',
      header: () => <span className="block text-right">Kills</span>,
      cell: ({ row }) => <Figure>{formatCount(row.original.kills)}</Figure>,
    },
    {
      id: 'healing',
      header: () => <span className="block text-right">Healing</span>,
      cell: ({ row }) => <Figure>{formatCount(row.original.healingDone)}</Figure>,
    },
    {
      id: 'healShare',
      header: () => <span className="block text-right">Heal share</span>,
      cell: ({ row }) => <Figure>{formatPercent(row.original.healShare)}</Figure>,
    },
    {
      id: 'mana',
      header: () => <span className="block text-right">Mana restored</span>,
      cell: ({ row }) => <Figure>{formatCount(row.original.manaRestored)}</Figure>,
    },
  ];
}

function Figure({ children }: { children: string }) {
  return <div className="text-right tabular-nums">{children}</div>;
}

/**
 * One segment of a capture. Boss and trash render as two of these side by side and are never
 * blended: boss waves are 15.7% of all combat events, and averaging them into a single figure is
 * the specific error this screen exists not to commit.
 *
 * The summary — label, wave time, xp/h, gold/h — is always on; the per-character breakdown opens.
 * Heal contribution and sustain sit in the same table as damage share on purpose: that is what
 * makes a heal-focused build comparable to a damage one instead of looking like an empty column.
 */
export function ReportSegmentPanel({ segment, critRateIsDisputed }: ReportSegmentPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const label = segmentLabel(segment.segment);
  const columns = useMemo(() => characterColumns(critRateIsDisputed), [critRateIsDisputed]);

  return (
    <Card asChild>
      <section aria-label={label}>
        <Collapsible open={isOpen} onOpenChange={setIsOpen}>
          <CardHeader>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h2 className="text-base/6 font-semibold">{label}</h2>
              <span className="text-muted-foreground">{formatWaveTime(segment.durationMs)}</span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-2">
              <Badge variant="outline">
                {formatCount(segment.xp)} xp ({formatPerHour(segment.xpPerHour)})
              </Badge>
              <Badge variant="outline">
                {formatCount(segment.gold)} gold ({formatPerHour(segment.goldPerHour)})
              </Badge>
              <CollapsibleTrigger className="text-muted-foreground hover:text-foreground ml-auto rounded underline-offset-4 hover:underline">
                {isOpen ? `Hide ${label} breakdown` : `Show ${label} breakdown`}
              </CollapsibleTrigger>
            </div>
          </CardHeader>

          <CollapsibleContent>
            <CardContent>
              {segment.characters.length === 0 ? (
                <p className="text-muted-foreground">No combat was recorded in these waves.</p>
              ) : (
                // `DataTable` brings the scroll container with it — eight columns scroll here rather
                // than breaking lines or pushing the page body sideways.
                <DataTable columns={columns} data={segment.characters} />
              )}

              <p className="text-muted-foreground mt-3 text-xs/4">
                Damage is damage inflicted, not damage-to-kill — the measured baseline overkills by
                ~13%.
              </p>
            </CardContent>
          </CollapsibleContent>
        </Collapsible>
      </section>
    </Card>
  );
}
