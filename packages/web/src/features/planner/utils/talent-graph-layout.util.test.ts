import { describe, expect, it } from 'vitest';

import { aTalentNode } from '../mocks/talent-planner.mock';
import type { TalentNode } from '../types/talent-planner.type';
import type { TalentNodeKind } from '@/api/generated/model';
import { layoutGraph, NODE_DIAMETER } from './talent-graph-layout.util';

/**
 * The grid every real tree occupies: 7 columns by 12 tiers. Verified against the seeded data — all
 * five vocations span `col 0..6` and `tier 0..11` exactly, with no gaps at the extremes.
 */
function aFullGrid(kind: TalentNodeKind = 'small'): TalentNode[] {
  return [0, 1, 2, 3, 4, 5, 6].flatMap((col) =>
    [0, 11].map((tier) => aTalentNode({ gameKey: `n_${col}_${tier}`, col, tier, kind })),
  );
}

describe('layoutGraph', () => {
  describe('proportions', () => {
    it('should size the canvas like the simulator does', () => {
      const { width, height } = layoutGraph(aFullGrid());

      // The scraped reference (`baiakidle.com/#/build`, 2026-07-31) is a 616×936 wrapper over this
      // grid. Spacing is derived from that rather than chosen, so the tree reads at the proportions
      // players already know.
      expect(width).toBeGreaterThan(600);
      expect(width).toBeLessThan(630);
      expect(height).toBeGreaterThan(920);
      expect(height).toBeLessThan(950);
    });

    it('should keep the canvas aspect close to the simulator’s', () => {
      const { width, height } = layoutGraph(aFullGrid());

      // A canvas too narrow for its height is what shrank every tree: the graph is fitted to a
      // container wider than it is tall, so the narrow side decided the scale and left dead space.
      expect(width / height).toBeCloseTo(616 / 936, 1);
    });
  });

  describe('consistency across vocations', () => {
    it('should give every tree on the same grid an identical canvas', () => {
      // All five real trees occupy the same 7×12 grid, so none of them may render at a different
      // scale — a node cannot be smaller on one vocation than another.
      const knightish = layoutGraph([
        ...aFullGrid(),
        aTalentNode({ gameKey: 'extra', col: 3, tier: 5 }),
      ]);
      const druidish = layoutGraph(aFullGrid());

      expect(knightish.width).toBe(druidish.width);
      expect(knightish.height).toBe(druidish.height);
    });

    it('should size a node from its kind alone, never from the tree it sits in', () => {
      const dense = layoutGraph([...aFullGrid(), ...aFullGrid('notable')]);
      const sparse = layoutGraph([aTalentNode({ gameKey: 'only', col: 0, tier: 0 })]);

      const denseSmall = dense.positions.find((p) => p.gameKey === 'n_0_0')?.diameter;
      const sparseSmall = sparse.positions.find((p) => p.gameKey === 'only')?.diameter;

      expect(denseSmall).toBe(sparseSmall);
      expect(denseSmall).toBe(NODE_DIAMETER['small']);
    });

    it('should draw a notable larger than a small, and only those two sizes', () => {
      const { positions } = layoutGraph([
        aTalentNode({ gameKey: 'a', col: 0, tier: 0, kind: 'small' }),
        aTalentNode({ gameKey: 'b', col: 1, tier: 0, kind: 'notable' }),
      ]);

      const diameters = positions.map((position) => position.diameter);

      expect(diameters).toEqual([NODE_DIAMETER['small'], NODE_DIAMETER['notable']]);
      expect(NODE_DIAMETER['notable']).toBeGreaterThan(NODE_DIAMETER['small'] as number);
    });

    it('should fall back to the small diameter for a kind it does not know', () => {
      const { positions } = layoutGraph([
        // The contract only declares `small` and `notable`; a future kind must not blow up the
        // layout, and the cast is how a test reaches past the type to check that.
        aTalentNode({ gameKey: 'a', col: 0, tier: 0, kind: 'something_new' as TalentNodeKind }),
      ]);

      expect(positions[0]?.diameter).toBe(NODE_DIAMETER['small']);
    });
  });

  describe('spacing', () => {
    it('should space columns wider than tiers, as the grid is wider than it is deep per step', () => {
      const { positions } = layoutGraph([
        aTalentNode({ gameKey: 'origin', col: 0, tier: 0 }),
        aTalentNode({ gameKey: 'right', col: 1, tier: 0 }),
        aTalentNode({ gameKey: 'below', col: 0, tier: 1 }),
      ]);

      const origin = positions.find((p) => p.gameKey === 'origin');
      const right = positions.find((p) => p.gameKey === 'right');
      const below = positions.find((p) => p.gameKey === 'below');

      const columnStep = (right?.centreX ?? 0) - (origin?.centreX ?? 0);
      const tierStep = (below?.centreY ?? 0) - (origin?.centreY ?? 0);

      expect(columnStep).toBeGreaterThan(tierStep);
    });
  });
});
