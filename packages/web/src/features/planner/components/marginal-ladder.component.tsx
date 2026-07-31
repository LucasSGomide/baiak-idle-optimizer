import { Badge } from '@/shared/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import type { MarginalLadder } from '../types/talent-planner.type';

interface MarginalLadderPanelProps {
  ladder: MarginalLadder | undefined;
  isPending: boolean;
}

/**
 * Where the next point goes, as the API ranks it.
 *
 * The uncertainty banner is not decoration. `scorePerPoint` is a **relative ranking, not a damage
 * figure** — the game's base damage roll is unmodelled — so the screen states that wherever the
 * ladder is shown rather than letting a number read as dps.
 */
export function MarginalLadderPanel({ ladder, isPending }: MarginalLadderPanelProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Next point</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {isPending && <p className="text-muted-foreground text-sm">Ranking…</p>}

        {ladder !== undefined && (
          <>
            <p className="text-muted-foreground text-sm">
              Against {ladder.targetName} · {ladder.budgetRemaining} point
              {ladder.budgetRemaining === 1 ? '' : 's'} to place
            </p>

            {ladder.isUncertain && (
              <p role="note" className="text-muted-foreground text-xs">
                Ranking only — not damage. The base damage roll is not modelled, so these scores
                order the options without predicting a number. Unverified:{' '}
                {ladder.unverifiedFields.join(', ')}
              </p>
            )}

            {ladder.entries.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                No point is affordable — every spare point is already placed.
              </p>
            ) : (
              <ol className="space-y-2">
                {ladder.entries.slice(0, 10).map((entry) => (
                  <li
                    key={entry.nodeGameKey}
                    className="flex items-center justify-between gap-2 text-sm"
                    data-testid={`ladder-${entry.nodeGameKey}`}
                  >
                    <span>
                      {entry.nodeName}{' '}
                      <span className="text-muted-foreground text-xs">
                        → rank {entry.nextRank} for {entry.pointCost}
                      </span>
                    </span>
                    <Badge variant="outline">
                      {entry.scorePerPoint === null ? '—' : entry.scorePerPoint.toFixed(2)}
                    </Badge>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
