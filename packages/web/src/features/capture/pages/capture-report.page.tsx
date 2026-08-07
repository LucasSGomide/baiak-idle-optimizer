import { Link, useParams } from '@tanstack/react-router';
import { useState } from 'react';

import { useCaptureControllerReport } from '@/api/generated/captures/captures';
import { Badge } from '@/shared/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible';
import { ReportSegmentPanel } from '../components/report-segment.component';
import type { CaptureReport, ReportSegment } from '../types/capture-report.type';
import {
  formatCaptureInstant,
  formatHuntName,
  heterogeneityReasonLabel,
} from '../utils/capture-format.util';

/**
 * One capture, analysed: element split, damage share, crit rate, heal contribution, sustain and
 * xp/gold per hour, with **boss and trash side by side**. The `all` segment is available but is not
 * the default view — boss waves are 15.7% of combat events, and a blended headline hides both.
 */
export function CaptureReportPage() {
  const { captureId } = useParams({ from: '/captures/$captureId' });
  const {
    data: report,
    isPending,
    isError,
    error,
  } = useCaptureControllerReport(Number(captureId), {
    query: { retry: false },
  });

  if (isPending) {
    return <p className="text-muted-foreground">Loading report…</p>;
  }

  if (isError) {
    return <NotFound captureId={captureId} error={error} />;
  }

  return <Report report={report} />;
}

function NotFound({ captureId, error }: { captureId: string; error: unknown }) {
  return (
    <section>
      <h1 className="text-xl font-semibold">Capture {captureId}</h1>
      <p role="alert" className="text-destructive mt-4">
        No report for this capture: {error instanceof Error ? error.message : 'unknown error'}
      </p>
      <Link to="/captures" className="mt-4 inline-block underline underline-offset-4">
        Back to captures
      </Link>
    </section>
  );
}

function Report({ report }: { report: CaptureReport }) {
  const boss = report.segments.find((segment) => segment.segment === 'boss');
  const trash = report.segments.find((segment) => segment.segment === 'trash');
  const all = report.segments.find((segment) => segment.segment === 'all');

  return (
    <section>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="text-xl font-semibold">{formatHuntName(report)}</h1>
        <span className="text-muted-foreground">
          started {formatCaptureInstant(report.startedAt)}
        </span>
        <Link
          to="/captures/compare"
          search={{ before: report.id }}
          className="ml-auto underline underline-offset-4"
        >
          Compare with…
        </Link>
      </header>

      {report.isHeterogeneous && <HeterogeneityWarning report={report} />}

      {report.critRateIsDisputed && (
        <output className="mt-4 flex flex-wrap items-center gap-2">
          <Badge variant="destructive">crit rate disputed</Badge>
          <span className="text-muted-foreground">
            The game&apos;s bonuses panel disagrees with the measured 3.19%. Every crit figure below
            is what was measured, unadjusted.
          </span>
        </output>
      )}

      {/*
        Stacked full-width rows, trash first and boss last — a run reads in the order it happened.
        Side by side read as a comparison of two things, which they are not: they are two parts of
        one capture. Still never one blended number.
      */}
      <div className="mt-6 flex flex-col gap-4">
        {trash !== undefined && (
          <ReportSegmentPanel segment={trash} critRateIsDisputed={report.critRateIsDisputed} />
        )}
        {boss !== undefined && (
          <ReportSegmentPanel segment={boss} critRateIsDisputed={report.critRateIsDisputed} />
        )}
      </div>

      {all !== undefined && (
        <BlendedSegment segment={all} critRateIsDisputed={report.critRateIsDisputed} />
      )}
    </section>
  );
}

/**
 * The blended segment stays reachable but out of the way: it is the number that hides the split,
 * so it is never on screen until the split above it has been read past.
 */
function BlendedSegment({
  segment,
  critRateIsDisputed,
}: {
  segment: ReportSegment;
  critRateIsDisputed: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen} className="mt-4">
      <CollapsibleTrigger className="text-muted-foreground hover:text-foreground rounded underline-offset-4 hover:underline">
        Whole capture, boss and trash blended — read the split above first
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-3">
        <ReportSegmentPanel segment={segment} critRateIsDisputed={critRateIsDisputed} />
      </CollapsibleContent>
    </Collapsible>
  );
}

function HeterogeneityWarning({ report }: { report: CaptureReport }) {
  const changedAt =
    report.heterogeneousAt === null ? null : formatCaptureInstant(report.heterogeneousAt);

  return (
    <output className="mt-4 flex flex-wrap items-center gap-2">
      <Badge variant="destructive">
        {report.reason === null
          ? 'state changed mid-capture'
          : heterogeneityReasonLabel(report.reason)}
      </Badge>
      <span className="text-muted-foreground">
        {changedAt !== null && <>at {changedAt}. </>}
        These numbers span a build change and are not safe to read as one configuration.
      </span>
    </output>
  );
}
