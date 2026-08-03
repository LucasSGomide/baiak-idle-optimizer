import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';
import { useGraphViewport } from '../hooks/use-graph-viewport.hook';
import type {
  Allocation,
  NodeScore,
  TalentNode,
  TalentViolation,
} from '../types/talent-planner.type';
import { nodeFillClass, nodeScaleOf, unratedReasonText } from '../utils/score-colour.util';
import { layoutGraph, type NodePositionType } from '../utils/talent-graph-layout.util';
import { violationsForNode } from '../utils/talent-violation.util';
import { NodeTooltip } from './node-tooltip.component';

interface TalentTreeProps {
  /** Straight from the API — the tree never holds node data of its own. */
  nodes: TalentNode[];
  allocation: Allocation;
  violations: TalentViolation[];
  /** Per-node scoring, keyed by game key. Absent while the score query is in flight. */
  scores?: ReadonlyMap<string, NodeScore> | undefined;
  onRankChange: (nodeGameKey: string, rank: number) => void;
  onReset: () => void;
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
 * The whole thing is drawn once at its natural size and moved by a CSS transform, so it fits the
 * viewport on load and zooms without the layout being recomputed — see `use-graph-viewport.hook.ts`.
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
  onReset,
}: TalentTreeProps) {
  const { width, height, positions, edges } = layoutGraph(nodes);
  const nodesByGameKey = new Map(nodes.map((node) => [node.gameKey, node]));
  const nameOf = (gameKey: string) => nodesByGameKey.get(gameKey)?.name ?? gameKey;

  const {
    containerRef,
    viewport,
    isPanning,
    fit,
    zoomIn,
    zoomOut,
    onPointerDown,
    onPointerMove,
    endPan,
  } = useGraphViewport({ width, height });

  return (
    // `h-full` + a flex column so the viewport can take whatever height the row gives it: the
    // sidebar beside it is the taller column, and a short tree box next to a tall one reads as a
    // mistake rather than a choice.
    <Card className="flex h-full flex-col">
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle>Tree</CardTitle>
        <div className="flex items-center gap-1">
          <Button type="button" size="sm" variant="outline" aria-label="Zoom out" onClick={zoomOut}>
            −
          </Button>
          <Button type="button" size="sm" variant="outline" aria-label="Zoom in" onClick={zoomIn}>
            +
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={fit}>
            Fit
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={onReset}>
            Reset tree
          </Button>
        </div>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col">
        <div
          ref={containerRef}
          data-testid="talent-viewport"
          className={`relative min-h-80 flex-1 overflow-hidden rounded-md border ${
            isPanning ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endPan}
          onPointerCancel={endPan}
        >
          <div
            className="absolute origin-top-left"
            style={{
              width,
              height,
              transform: `translate(${viewport.offsetX}px, ${viewport.offsetY}px) scale(${viewport.scale})`,
            }}
            data-testid="talent-graph"
            data-scale={viewport.scale}
          >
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
                  nameOf={nameOf}
                  onRankChange={onRankChange}
                />
              );
            })}
          </div>
        </div>

        <p className="text-muted-foreground mt-2 text-xs">
          Click a node to add a rank, right-click to remove one. Scroll to zoom, drag to pan.
        </p>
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
  nameOf: (gameKey: string) => string;
  onRankChange: (nodeGameKey: string, rank: number) => void;
}

function TalentNodeButton({
  node,
  position,
  rank,
  score,
  violations,
  nameOf,
  onRankChange,
}: TalentNodeButtonProps) {
  const isBroken = violations.length > 0;
  // Lock state is the API's word, never a local ANY-of check over `requires`.
  const isLocked = score?.affordability === 'locked';
  const isUnaffordable = score?.affordability === 'unaffordable';
  const isMaxed = rank >= node.maxRank;
  /**
   * A locked node cannot be bought — its prerequisites are unmet, and the API said so. Blocking the
   * click here is enforcing an answer, not deriving one: without it the screen happily allocated a
   * rank the evaluation endpoint then rejected, so the build broke on a click the tree had invited.
   *
   * `aria-disabled` rather than `disabled`: a disabled button takes no pointer events, which would
   * take the tooltip with it — and the tooltip is the only place the unlock cost is written down,
   * which is exactly what someone clicking a locked node wants to know.
   */
  const isBuyable = !isLocked && !isMaxed;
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
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid={`node-${node.gameKey}`}
            data-kind={node.kind}
            data-locked={isLocked}
            data-affordability={score?.affordability ?? 'unknown'}
            data-scale={scale}
            data-tier={score?.statTier ?? score?.specialTier ?? 'unrated'}
            aria-disabled={!isBuyable}
            className={[
              'flex items-center justify-center rounded-full border-2 text-xs font-semibold transition',
              isBroken ? 'border-destructive' : 'border-border',
              // A locked node keeps its colour: it is the thing you are working *towards*, and
              // dimming it hid the one signal that says whether the detour is worth taking. The
              // dotted edge and the cursor carry "not yet" instead.
              isLocked ? 'cursor-not-allowed border-dotted' : '',
              // Affordability is shown independently of colour: the cheap smalls never run out, so a
              // top-tier node the budget cannot reach still has to read as out of reach.
              isUnaffordable ? 'border-dashed opacity-70' : '',
              rank > 0 ? 'ring-primary ring-2' : '',
              fill,
            ].join(' ')}
            style={{ width: position.diameter, height: position.diameter }}
            aria-label={`${node.name}, rank ${rank} of ${node.maxRank}`}
            onClick={() => {
              if (!isBuyable) return;

              onRankChange(node.gameKey, rank + 1);
            }}
            onContextMenu={(event) => {
              // Right-click removes a rank; there is no room for a −/+ pair inside a 25px node.
              event.preventDefault();
              onRankChange(node.gameKey, Math.max(rank - 1, 0));
            }}
          >
            <span data-testid={`rank-${node.gameKey}`}>
              {rank}/{node.maxRank}
            </span>

            {/* The tooltip is where the detail lives, but it is hover/focus only — a screen reader
                on the button itself still needs the reason it cannot be bought. */}
            {unratedReason !== undefined && <span className="sr-only">{unratedReason}</span>}
            {violations.map((violation) => (
              <span key={violation.rule} className="sr-only">
                {violation.message}
              </span>
            ))}
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">
          <NodeTooltip
            node={node}
            rank={rank}
            score={score}
            violations={violations}
            nameOf={nameOf}
          />
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
