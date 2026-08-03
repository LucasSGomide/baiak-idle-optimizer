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

/**
 * Diameter in pixels, by node kind — the simulator's 25/45 at **1.5×**.
 *
 * Scaling the nodes *and* the spacing together would be invisible: the graph is fitted to its
 * container, so a uniformly larger canvas comes back to the same on-screen size. Only the ratio of
 * node to gap is real, and this is that ratio deliberately traded away from the simulator's — its
 * nodes are small enough that a rank counter inside one is hard to read at fit scale.
 *
 * The cost is air: two stacked notables now sit ~10px apart rather than ~33px. That is the ceiling —
 * a further step would have them touching, and past that the spacing has to grow too, which buys
 * nothing back.
 */
export const NODE_DIAMETER: Readonly<Record<string, number>> = {
  small: 38,
  notable: 68,
  capstone: 68,
};

const DEFAULT_DIAMETER = 38;

/**
 * Distance between adjacent grid columns and tiers, centre to centre — **derived from the
 * simulator, not chosen.**
 *
 * The scraped reference wrapper is 616×936 over a 7-column, 12-tier grid, which is 89px and 78px
 * once the padding is taken off. Earlier values of 68 and 72 were guesses, and they made the canvas
 * 488×872: the right height but **21% too narrow**. Because the graph is fitted to its container and
 * the container is wider than it is tall, that narrowness is what decided the scale — every tree
 * rendered smaller than it needed to, with dead space either side.
 */
const COL_SPACING = 89;
const TIER_SPACING = 78;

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
