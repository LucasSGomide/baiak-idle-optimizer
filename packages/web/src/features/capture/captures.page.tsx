import { useCaptureControllerList } from '@/api/generated/captures/captures';
import { CaptureRow } from './capture-row.component';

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

        {captures?.map((capture) => (
          <CaptureRow key={capture.id} capture={capture} />
        ))}
      </div>
    </section>
  );
}
