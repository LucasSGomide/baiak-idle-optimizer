import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import type { Allocation, TalentNode, TalentViolation } from '../types/talent-planner.type';
import { violationsForNode } from '../utils/talent-violation.util';

interface TalentTreeProps {
  /** Straight from the API — the tree never holds node data of its own. */
  nodes: TalentNode[];
  allocation: Allocation;
  violations: TalentViolation[];
  onRankChange: (nodeGameKey: string, rank: number) => void;
}

/**
 * The tree itself: every node of a vocation, clickable to rank.
 *
 * It renders `cost`, `maxRank` and `requires` as the API states them and **computes nothing** — the
 * point total, legality and the import code all come back from the evaluation endpoint
 * (non-negotiable 9). The tempting exception is a client-side running cost "just for the live
 * counter", which is exactly the calculation that rule exists to keep out.
 */
export function TalentTree({ nodes, allocation, violations, onRankChange }: TalentTreeProps) {
  const tiers = [...new Set(nodes.map((node) => node.tier))].sort((a, b) => a - b);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tree</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {tiers.map((tier) => (
          <div key={tier}>
            <h3 className="text-muted-foreground mb-2 text-xs uppercase tracking-wide">
              Tier {tier}
            </h3>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {nodes
                .filter((node) => node.tier === tier)
                .sort((left, right) => left.col - right.col)
                .map((node) => (
                  <TalentNodeCell
                    key={node.gameKey}
                    node={node}
                    rank={allocation[node.gameKey] ?? 0}
                    violations={violationsForNode(violations, node.gameKey)}
                    onRankChange={onRankChange}
                  />
                ))}
            </ul>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

interface TalentNodeCellProps {
  node: TalentNode;
  rank: number;
  violations: TalentViolation[];
  onRankChange: (nodeGameKey: string, rank: number) => void;
}

function TalentNodeCell({ node, rank, violations, onRankChange }: TalentNodeCellProps) {
  const isBroken = violations.length > 0;

  return (
    <li
      className={`rounded-md border p-3 ${isBroken ? 'border-destructive' : 'border-border'}`}
      data-testid={`node-${node.gameKey}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-medium">{node.name}</p>
          <p className="text-muted-foreground text-xs">
            {node.kind} · {node.cost}/rank · max {node.maxRank}
          </p>
        </div>
        <Badge variant={rank > 0 ? 'default' : 'outline'}>
          {rank}/{node.maxRank}
        </Badge>
      </div>

      {node.requires.length > 0 && (
        <p className="text-muted-foreground mt-2 text-xs">
          Needs any of: {node.requires.join(', ')}
        </p>
      )}

      <div className="mt-3 flex gap-2">
        <Button
          size="sm"
          variant="outline"
          aria-label={`Remove a rank from ${node.name}`}
          disabled={rank === 0}
          onClick={() => onRankChange(node.gameKey, rank - 1)}
        >
          −
        </Button>
        <Button
          size="sm"
          aria-label={`Add a rank to ${node.name}`}
          disabled={rank >= node.maxRank}
          onClick={() => onRankChange(node.gameKey, rank + 1)}
        >
          +
        </Button>
      </div>

      {violations.map((violation) => (
        <p key={violation.rule} role="alert" className="text-destructive mt-2 text-xs">
          {violation.message}
        </p>
      ))}
    </li>
  );
}
