import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import type {
  Allocation,
  NodeScore,
  TalentNode,
  TalentViolation,
} from '../types/talent-planner.type';
import { nodeFillClass, nodeScaleOf, unratedReasonText } from '../utils/score-colour.util';
import { layoutGraph, type NodePositionType } from '../utils/talent-graph-layout.util';
import { violationsForNode } from '../utils/talent-violation.util';

interface TalentTreeProps {
  /** Straight from the API — the tree never holds node data of its own. */
  nodes: TalentNode[];
  allocation: Allocation;
  violations: TalentViolation[];
  /** Per-node scoring, keyed by game key. Absent while the score query is in flight. */
  scores?: ReadonlyMap<string, NodeScore> | undefined;
  onRankChange: (nodeGameKey: string, rank: number) => void;
}

/**
 * The tree as the game draws it: a positioned graph, not six unrelated lists.
 *
 * The old screen rendered every node as a card in a flat per-tier list and **threw away the `col`
 * and `requires` data the API hands it**, so a 41-node tree read as six lists and the shape of the
 * tree — which is most of what a talent tree communicates — was invisible.
 *
 * One absolutely-positioned wrapper, one `<svg>` behind the buttons holding a `<line>` per
 * prerequisite edge, and one button per node on top. That is the same structure the simulator uses
 * (`baiakidle.com/#/build`: 616×936 wrapper, one svg, 66 edges, 43 buttons) and it involves **no
 * graph library**.
 *
 * **It still computes nothing.** Position comes from `col`/`tier`, which the API labels presentation
 * data; cost, legality, the ranking and lock state are all API answers (non-negotiable 9), and
 * `planner-calculation.architecture.test.ts` fails the build for a slip. In particular *"are this
 * node's prerequisites met"* is an ANY-of game rule, so it arrives as `affordability` on the score
 * response rather than being recomputed here.
 */
export function TalentTree({
  nodes,
  allocation,
  violations,
  scores,
  onRankChange,
}: TalentTreeProps) {
  const { width, height, positions, edges } = layoutGraph(nodes);
  const nodesByGameKey = new Map(nodes.map((node) => [node.gameKey, node]));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tree</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <div className="relative" style={{ width, height }} data-testid="talent-graph">
            <svg
              className="absolute inset-0"
              width={width}
              height={height}
              aria-hidden="true"
              focusable="false"
            >
              {edges.map((edge) => (
                <line
                  key={edge.id}
                  data-testid="talent-edge"
                  x1={edge.x1}
                  y1={edge.y1}
                  x2={edge.x2}
                  y2={edge.y2}
                  className="stroke-border"
                  strokeWidth={2}
                />
              ))}
            </svg>

            {positions.map((position) => {
              const node = nodesByGameKey.get(position.gameKey);

              if (node === undefined) return null;

              return (
                <TalentNodeButton
                  key={node.gameKey}
                  node={node}
                  position={position}
                  rank={allocation[node.gameKey] ?? 0}
                  score={scores?.get(node.gameKey)}
                  violations={violationsForNode(violations, node.gameKey)}
                  onRankChange={onRankChange}
                />
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

interface TalentNodeButtonProps {
  node: TalentNode;
  position: NodePositionType;
  rank: number;
  score: NodeScore | undefined;
  violations: TalentViolation[];
  onRankChange: (nodeGameKey: string, rank: number) => void;
}

function TalentNodeButton({
  node,
  position,
  rank,
  score,
  violations,
  onRankChange,
}: TalentNodeButtonProps) {
  const isBroken = violations.length > 0;
  // Lock state is the API's word, never a local ANY-of check over `requires`.
  const isLocked = score?.affordability === 'locked';
  const isUnaffordable = score?.affordability === 'unaffordable';
  // The API decides the band; this only maps band → class (non-negotiable 9).
  const fill = nodeFillClass(score);
  const scale = nodeScaleOf(score);
  const unratedReason = unratedReasonText(score);

  return (
    <div
      className="absolute"
      style={{
        left: position.centreX - position.diameter / 2,
        top: position.centreY - position.diameter / 2,
      }}
    >
      <button
        type="button"
        data-testid={`node-${node.gameKey}`}
        data-kind={node.kind}
        data-locked={isLocked}
        data-affordability={score?.affordability ?? 'unknown'}
        data-scale={scale}
        data-tier={score?.statTier ?? score?.specialTier ?? 'unrated'}
        // The class vocabulary the simulator uses, kept as data attributes plus utilities so a
        // test can assert on state without depending on which Tailwind classes are in fashion.
        className={[
          'flex items-center justify-center rounded-full border-2 text-[10px] font-medium transition',
          isBroken ? 'border-destructive' : 'border-border',
          isLocked ? 'opacity-50' : '',
          // Affordability is shown independently of colour: the cheap smalls never run out, so a
          // top-tier node the budget cannot reach still has to read as out of reach.
          isUnaffordable ? 'border-dashed opacity-70' : '',
          rank > 0 ? 'ring-primary ring-2' : '',
          fill,
        ].join(' ')}
        style={{ width: position.diameter, height: position.diameter }}
        title={[
          `${node.name} — ${node.kind}, ${node.cost}/rank`,
          unratedReason,
          ...violations.map((violation) => violation.message),
        ]
          .filter((line) => line !== undefined)
          .join('\n')}
        aria-label={`${node.name}, rank ${rank} of ${node.maxRank}`}
        onClick={() => onRankChange(node.gameKey, Math.min(rank + 1, node.maxRank))}
        onContextMenu={(event) => {
          // Right-click removes a rank; there is no room for a −/+ pair inside a 25px node.
          event.preventDefault();
          onRankChange(node.gameKey, Math.max(rank - 1, 0));
        }}
      >
        <span data-testid={`rank-${node.gameKey}`}>
          {rank}/{node.maxRank}
        </span>

        {/*
          A 25px circle has no room for a message, so the text lives in the tooltip and here for
          screen readers. The page-level summary is what announces violations out loud — an
          `alert` inside a button would fight the button's own label.
        */}
        {violations.map((violation) => (
          <span key={violation.rule} className="sr-only">
            {violation.message}
          </span>
        ))}
      </button>
    </div>
  );
}
