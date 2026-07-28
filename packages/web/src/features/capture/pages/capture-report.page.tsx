import { Link, useParams } from '@tanstack/react-router';

import { useCaptureControllerReport } from '@/api/generated/captures/captures';
import { formatCaptureInstant, heterogeneityReasonLabel } from '../utils/capture-format.util';
import type { CaptureReport } from '../types/capture-report.type';
import { ReportSegmentPanel } from '../components/report-segment.component';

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
    return <p className="text-sm text-neutral-400">Loading report…</p>;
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
      <p role="alert" className="mt-4 text-sm text-red-400">
        No report for this capture: {error instanceof Error ? error.message : 'unknown error'}
      </p>
      <Link to="/captures" className="mt-4 inline-block text-sm text-sky-400 underline">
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
      <header className="flex flex-wrap items-baseline gap-x-3">
        <h1 className="text-xl font-semibold">{report.huntName ?? 'Unknown hunt'}</h1>
        <p className="text-sm text-neutral-400">started {formatCaptureInstant(report.startedAt)}</p>
        <Link
          to="/captures/compare"
          search={{ before: report.id }}
          className="ml-auto text-sm text-sky-400 underline"
        >
          Compare with…
        </Link>
      </header>

      {report.isHeterogeneous && <HeterogeneityWarning report={report} />}

      {report.critRateIsDisputed && (
        <output className="mt-4 block rounded border border-amber-900/60 bg-amber-950/40 px-3 py-2 text-sm text-amber-200">
          Crit rate is disputed: the game&apos;s bonuses panel disagrees with the measured 3.19%.
          Every crit figure below is what was measured, unadjusted.
        </output>
      )}

      {/* Two columns, never one blended number. */}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {boss !== undefined && (
          <ReportSegmentPanel segment={boss} critRateIsDisputed={report.critRateIsDisputed} />
        )}
        {trash !== undefined && (
          <ReportSegmentPanel segment={trash} critRateIsDisputed={report.critRateIsDisputed} />
        )}
      </div>

      {all !== undefined && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm text-neutral-400">
            Whole capture, boss and trash blended — read the split above first
          </summary>
          <div className="mt-3">
            <ReportSegmentPanel segment={all} critRateIsDisputed={report.critRateIsDisputed} />
          </div>
        </details>
      )}
    </section>
  );
}

function HeterogeneityWarning({ report }: { report: CaptureReport }) {
  const changedAt =
    report.heterogeneousAt === null ? null : formatCaptureInstant(report.heterogeneousAt);

  return (
    <output className="mt-4 block rounded border border-amber-900/60 bg-amber-950/40 px-3 py-2 text-sm text-amber-200">
      State changed mid-capture
      {report.reason !== null && <> — {heterogeneityReasonLabel(report.reason)}</>}
      {changedAt !== null && <> at {changedAt}</>}. These numbers span a build change and are not
      safe to read as one configuration.
    </output>
  );
}
