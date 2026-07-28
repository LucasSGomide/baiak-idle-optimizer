import { Link } from '@tanstack/react-router';

import { useCaptureControllerList } from '@/api/generated/captures/captures';
import { CaptureRow } from '../components/capture-row.component';

/**
 * The only read surface roadmap 04 owns: which captures exist, what they cover, and which ones are
 * unsafe to compare. The query lives here, not in the row, so a later detail screen can reuse the
 * row with a capture it already holds.
 */
export function CapturesPage() {
  const { data: captures, isPending, isError, error } = useCaptureControllerList();

  return (
    <section>
      <h1 className="text-xl font-semibold">Captures</h1>
      <p className="mt-1 text-sm text-neutral-400">
        Every loaded capture, newest first. A flagged capture had its party state move mid-run.
      </p>

      <div className="mt-6 space-y-4">
        {isPending && <p className="text-sm text-neutral-400">Loading captures…</p>}

        {isError && (
          <p role="alert" className="text-sm text-red-400">
            Could not load captures: {error instanceof Error ? error.message : 'unknown error'}
          </p>
        )}

        {captures?.length === 0 && (
          <p className="text-sm text-neutral-400">No captures have been loaded yet.</p>
        )}

        {/*
          The link lives here rather than inside the row: a row renders from props and stays
          router-free, so a component test can pass it a capture without mounting a route tree
          (architecture-web.md, Data access).
        */}
        {captures?.map((capture) => (
          <Link
            key={capture.id}
            to="/captures/$captureId"
            params={{ captureId: String(capture.id) }}
            className="block rounded-lg outline-offset-2 hover:bg-neutral-900/30"
          >
            <CaptureRow capture={capture} />
          </Link>
        ))}
      </div>
    </section>
  );
}
