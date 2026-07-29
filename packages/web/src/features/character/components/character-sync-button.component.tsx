import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import type { SnapshotCharactersResult } from '../types/character.type';

interface CharacterSyncButtonProps {
  onSync: () => void;
  isPending: boolean;
  /** The API's own counts. Rendered as given — the front-end derives nothing (non-negotiable 9). */
  result: SnapshotCharactersResult | undefined;
  failureMessage: string | undefined;
}

/**
 * Renders from props and emits a callback, so the page above it owns the mutation — that is what
 * keeps the generated client out of a `.component.tsx` (gotcha #5).
 *
 * Disabled while in flight on purpose: the press reaches a third-party API that nothing throttles
 * server-side, so not being able to hold it down is the whole mitigation.
 */
export function CharacterSyncButton({
  onSync,
  isPending,
  result,
  failureMessage,
}: CharacterSyncButtonProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Button onClick={onSync} disabled={isPending}>
        {isPending ? 'Syncing…' : 'Sync from game'}
      </Button>

      {result !== undefined && failureMessage === undefined && (
        <p className="flex flex-wrap items-center gap-2" aria-live="polite">
          <Badge variant="outline">{result.seen} seen</Badge>
          <Badge variant="success">{result.inserted} inserted</Badge>
          <Badge variant="secondary">{result.deduplicated} unchanged</Badge>
        </p>
      )}

      {failureMessage !== undefined && (
        <p role="alert" className="text-destructive">
          {failureMessage}
        </p>
      )}
    </div>
  );
}
