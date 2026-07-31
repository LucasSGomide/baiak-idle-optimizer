import { useState } from 'react';

import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import type { TalentEvaluation, TalentViolation } from '../types/talent-planner.type';

interface AllocationSummaryProps {
  /** Undefined while the current allocation is illegal — there is nothing to summarise. */
  evaluation: TalentEvaluation | undefined;
  /** Violations that belong to the allocation as a whole rather than to one node. */
  allocationViolations: TalentViolation[];
  isPending: boolean;
}

/**
 * Points and the import code. Every number is the API's — `spent`, `unspent` and `buildCode` are
 * read straight off the evaluation, never recomputed here (non-negotiable 9).
 */
export function AllocationSummary({
  evaluation,
  allocationViolations,
  isPending,
}: AllocationSummaryProps) {
  const [copied, setCopied] = useState(false);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Points</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {allocationViolations.map((violation) => (
          <p key={violation.rule} role="alert" className="text-destructive text-sm">
            {violation.message}
          </p>
        ))}

        {evaluation === undefined ? (
          <p className="text-muted-foreground text-sm">
            {isPending ? 'Checking the allocation…' : 'Fix the allocation to see its cost.'}
          </p>
        ) : (
          <>
            <dl className="grid grid-cols-3 gap-2 text-sm">
              <div>
                <dt className="text-muted-foreground text-xs">Spent</dt>
                <dd className="font-medium">{evaluation.spent}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">Unspent</dt>
                <dd className="font-medium">{evaluation.unspent}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">Budget</dt>
                <dd className="font-medium">{evaluation.budget}</dd>
              </div>
            </dl>

            <div>
              <p className="text-muted-foreground text-xs">Import code</p>
              <code
                className="bg-muted mt-1 block break-all rounded p-2 text-xs"
                data-testid="build-code"
              >
                {evaluation.buildCode}
              </code>
              <Button
                size="sm"
                variant="outline"
                className="mt-2"
                onClick={() => {
                  void navigator.clipboard.writeText(evaluation.buildCode).then(() => {
                    setCopied(true);
                  });
                }}
              >
                {copied ? 'Copied' : 'Copy code'}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
