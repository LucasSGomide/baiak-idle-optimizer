import type { TalentNode } from '../types/talent-planner.type';

/**
 * Geometry for the talent graph. **Presentation only** — nothing here encodes a game rule.
 *
 * Non-negotiable 9 draws the line at rule-shaped calculation: cost, rank, legality and ranking are
 * all API answers. Turning a `col`/`tier` pair into pixels is not one of those — the API labels both
 * fields "presentation only" and hands them over precisely so the client can lay them out.
 *
 * Sizes and spacing come from the scraped simulator (`baiakidle.com/#/build`, 2026-07-31): a
 * 616×936 absolute wrapper, smalls at 25px and notables at 45px, one `<line class="bsim-edge">` per
 * prerequisite. No graph library is involved there and none is involved here.
 */

/** Diameter in pixels, by node kind. Straight off the scraped simulator. */
export const NODE_DIAMETER: Readonly<Record<string, number>> = {
  small: 25,
  notable: 45,
  capstone: 45,
};

const DEFAULT_DIAMETER = 25;

/** Distance between adjacent grid columns and tiers, centre to centre. */
const COL_SPACING = 68;
const TIER_SPACING = 104;

/** Breathing room so the largest node is not clipped at the edges of the wrapper. */
const PADDING = 40;

export type NodePositionType = {
  gameKey: string;
  /** Centre of the node, in wrapper coordinates. */
  centreX: number;
  centreY: number;
  diameter: number;
};

export type EdgeType = {
  /** `${fromGameKey}->${toGameKey}` — stable, so React keys do not shuffle on re-render. */
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

export type GraphLayoutType = {
  width: number;
  height: number;
  positions: NodePositionType[];
  edges: EdgeType[];
};

function diameterFor(kind: string): number {
  return NODE_DIAMETER[kind] ?? DEFAULT_DIAMETER;
}

/**
 * Positions every node and every prerequisite edge.
 *
 * Edges are trimmed to stop at each node's radius rather than running to its centre, so a line does
 * not draw across the button it points at. An edge naming a node the tree does not carry is dropped:
 * a dangling line is worse than a missing one.
 */
export function layoutGraph(nodes: ReadonlyArray<TalentNode>): GraphLayoutType {
  const positions = nodes.map((node) => ({
    gameKey: node.gameKey,
    centreX: PADDING + node.col * COL_SPACING,
    centreY: PADDING + node.tier * TIER_SPACING,
    diameter: diameterFor(node.kind),
  }));

  const byGameKey = new Map(positions.map((position) => [position.gameKey, position]));

  const edges = nodes.flatMap((node) =>
    node.requires.flatMap((requiredKey) => {
      const from = byGameKey.get(requiredKey);
      const to = byGameKey.get(node.gameKey);

      if (from === undefined || to === undefined) return [];

      return [{ id: `${requiredKey}->${node.gameKey}`, ...trimToRadius(from, to) }];
    }),
  );

  const width = Math.max(...positions.map((position) => position.centreX + PADDING), PADDING * 2);
  const height = Math.max(...positions.map((position) => position.centreY + PADDING), PADDING * 2);

  return { width, height, positions, edges };
}

/** Pulls both ends of a segment in by the respective node radius. */
function trimToRadius(
  from: NodePositionType,
  to: NodePositionType,
): { x1: number; y1: number; x2: number; y2: number } {
  const deltaX = to.centreX - from.centreX;
  const deltaY = to.centreY - from.centreY;
  const distance = Math.hypot(deltaX, deltaY);

  // Two nodes stacked on the same point have no direction to trim along; draw nothing rather than
  // dividing by zero.
  if (distance === 0) {
    return { x1: from.centreX, y1: from.centreY, x2: to.centreX, y2: to.centreY };
  }

  const unitX = deltaX / distance;
  const unitY = deltaY / distance;

  return {
    x1: from.centreX + unitX * (from.diameter / 2),
    y1: from.centreY + unitY * (from.diameter / 2),
    x2: to.centreX - unitX * (to.diameter / 2),
    y2: to.centreY - unitY * (to.diameter / 2),
  };
}
