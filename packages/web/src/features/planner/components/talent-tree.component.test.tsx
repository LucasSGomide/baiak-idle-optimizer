import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { aNodeScore, aTalentNode } from '../mocks/talent-planner.mock';
import type { NodeScore, TalentNode } from '../types/talent-planner.type';
import { TalentTree } from './talent-tree.component';

/**
 * A four-node tree with a real edge in it: `p_rapid` is gated behind `p_might`, `p_zealot` behind
 * two nodes at once, and `p_aim` behind nothing.
 */
function makeNodes(): TalentNode[] {
  return [
    aTalentNode({ gameKey: 'p_might', name: 'Might', tier: 0, col: 0 }),
    aTalentNode({ gameKey: 'p_aim', name: 'Keen Aim', tier: 0, col: 2 }),
    aTalentNode({
      gameKey: 'p_rapid',
      name: 'Rapid Fire',
      tier: 1,
      col: 1,
      requires: ['p_might'],
    }),
    aTalentNode({
      gameKey: 'p_zealot',
      name: 'Zealot',
      tier: 2,
      col: 1,
      kind: 'notable',
      cost: 40,
      maxRank: 1,
      requires: ['p_might', 'p_aim'],
    }),
  ];
}

function renderTree(
  overrides: {
    nodes?: TalentNode[];
    allocation?: Record<string, number>;
    scores?: NodeScore[];
    onRankChange?: (gameKey: string, rank: number) => void;
  } = {},
) {
  const onRankChange = overrides.onRankChange ?? vi.fn();
  const scores = overrides.scores;

  render(
    <TalentTree
      nodes={overrides.nodes ?? makeNodes()}
      allocation={overrides.allocation ?? {}}
      violations={[]}
      scores={scores === undefined ? undefined : new Map(scores.map((s) => [s.nodeGameKey, s]))}
      onRankChange={onRankChange}
    />,
  );

  return { onRankChange };
}

describe('TalentTree', () => {
  describe('geometry', () => {
    it('should position a node from its col and tier', () => {
      renderTree();

      const might = screen.getByTestId('node-p_might').parentElement;
      const aim = screen.getByTestId('node-p_aim').parentElement;
      const rapid = screen.getByTestId('node-p_rapid').parentElement;

      // Same tier, different column → different horizontal position, same vertical one.
      expect(might?.style.left).not.toBe(aim?.style.left);
      expect(might?.style.top).toBe(aim?.style.top);
      // Different tier → different vertical position.
      expect(rapid?.style.top).not.toBe(might?.style.top);
    });

    it('should size a notable larger than a small', () => {
      renderTree();

      const small = screen.getByTestId('node-p_might');
      const notable = screen.getByTestId('node-p_zealot');

      expect(Number.parseInt(notable.style.width, 10)).toBeGreaterThan(
        Number.parseInt(small.style.width, 10),
      );
    });
  });

  describe('edges', () => {
    it('should draw one line per requires entry', () => {
      renderTree();

      // `p_rapid` names one prerequisite and `p_zealot` names two — three edges, and `p_might`
      // and `p_aim` name none.
      expect(screen.getAllByTestId('talent-edge')).toHaveLength(3);
    });

    it('should draw nothing for a tree whose nodes have no prerequisites', () => {
      renderTree({
        nodes: [
          aTalentNode({ gameKey: 'p_might', tier: 0, col: 0 }),
          aTalentNode({ gameKey: 'p_aim', tier: 0, col: 2 }),
        ],
      });

      expect(screen.queryAllByTestId('talent-edge')).toHaveLength(0);
    });

    it('should drop an edge naming a node the tree does not carry rather than dangling it', () => {
      renderTree({
        nodes: [aTalentNode({ gameKey: 'p_zealot', requires: ['p_not_here'], tier: 1, col: 0 })],
      });

      expect(screen.queryAllByTestId('talent-edge')).toHaveLength(0);
    });

    it('should stop an edge short of the node it points at', () => {
      renderTree();

      const [edge] = screen.getAllByTestId('talent-edge');
      const y1 = Number(edge?.getAttribute('y1'));
      const y2 = Number(edge?.getAttribute('y2'));

      // Trimmed at both ends, so the span is shorter than the full centre-to-centre distance.
      expect(y2 - y1).toBeGreaterThan(0);
      expect(y2 - y1).toBeLessThan(104);
    });
  });

  describe('node state', () => {
    it('should carry the kind as a data attribute', () => {
      renderTree();

      expect(screen.getByTestId('node-p_might')).toHaveAttribute('data-kind', 'small');
      expect(screen.getByTestId('node-p_zealot')).toHaveAttribute('data-kind', 'notable');
    });

    it('should take lock state from the API rather than deriving it from requires', () => {
      renderTree({
        scores: [
          aNodeScore({ nodeGameKey: 'p_might', affordability: 'affordable' }),
          // `p_zealot` has unmet prerequisites in this fixture, but the component is told so — it
          // never runs the ANY-of rule itself.
          aNodeScore({ nodeGameKey: 'p_zealot', affordability: 'locked' }),
        ],
      });

      expect(screen.getByTestId('node-p_zealot')).toHaveAttribute('data-locked', 'true');
      expect(screen.getByTestId('node-p_might')).toHaveAttribute('data-locked', 'false');
    });

    it('should render a locked node and keep it focusable', () => {
      renderTree({
        scores: [aNodeScore({ nodeGameKey: 'p_zealot', affordability: 'locked' })],
      });

      const locked = screen.getByTestId('node-p_zealot');

      expect(locked).toBeInTheDocument();
      expect(locked).not.toBeDisabled();
    });

    it('should mark an unaffordable node separately from a locked one', () => {
      renderTree({
        scores: [aNodeScore({ nodeGameKey: 'p_zealot', affordability: 'unaffordable' })],
      });

      expect(screen.getByTestId('node-p_zealot')).toHaveAttribute(
        'data-affordability',
        'unaffordable',
      );
    });

    it('should show a held/max rank counter on every node', () => {
      renderTree({ allocation: { p_might: 3 } });

      expect(within(screen.getByTestId('node-p_might')).getByText('3/10')).toBeInTheDocument();
      expect(within(screen.getByTestId('node-p_zealot')).getByText('0/1')).toBeInTheDocument();
    });
  });

  describe('ranking', () => {
    it('should raise a rank on click', async () => {
      const { onRankChange } = renderTree({ allocation: { p_might: 2 } });

      await userEvent.click(screen.getByTestId('node-p_might'));

      expect(onRankChange).toHaveBeenCalledWith('p_might', 3);
    });

    it('should not raise a rank past the node max', async () => {
      const { onRankChange } = renderTree({ allocation: { p_zealot: 1 } });

      await userEvent.click(screen.getByTestId('node-p_zealot'));

      expect(onRankChange).toHaveBeenCalledWith('p_zealot', 1);
    });

    it('should lower a rank on right-click, stopping at zero', async () => {
      const { onRankChange } = renderTree();

      await userEvent.pointer({ keys: '[MouseRight]', target: screen.getByTestId('node-p_might') });

      expect(onRankChange).toHaveBeenCalledWith('p_might', 0);
    });
  });
});
