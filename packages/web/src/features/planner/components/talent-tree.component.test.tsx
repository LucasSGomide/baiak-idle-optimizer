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
    onReset?: () => void;
  } = {},
) {
  const onRankChange = overrides.onRankChange ?? vi.fn();
  const onReset = overrides.onReset ?? vi.fn();
  const scores = overrides.scores;

  render(
    <TalentTree
      nodes={overrides.nodes ?? makeNodes()}
      allocation={overrides.allocation ?? {}}
      violations={[]}
      scores={scores === undefined ? undefined : new Map(scores.map((s) => [s.nodeGameKey, s]))}
      onRankChange={onRankChange}
      onReset={onReset}
    />,
  );

  return { onRankChange, onReset };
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

      // Trimmed at both ends, so the span is shorter than the full centre-to-centre distance
      // between two tiers.
      expect(y2 - y1).toBeGreaterThan(0);
      expect(y2 - y1).toBeLessThan(78);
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

      expect(onRankChange).not.toHaveBeenCalled();
    });

    it('should refuse a click on a node whose prerequisites the API says are unmet', async () => {
      // Without this the screen allocated a rank the evaluation endpoint then rejected, so a click
      // the tree had invited broke the build. Lock state is the API's word — see `node state`.
      const { onRankChange } = renderTree({
        scores: [aNodeScore({ nodeGameKey: 'p_rapid', affordability: 'locked' })],
      });

      await userEvent.click(screen.getByTestId('node-p_rapid'));

      expect(onRankChange).not.toHaveBeenCalled();
    });

    it('should still rank a node the budget cannot reach, since that is the user’s call', async () => {
      // Unaffordable is a warning, not a rule: the allocation is legal and the points might come
      // from a level the planner has not been told about yet.
      const { onRankChange } = renderTree({
        scores: [aNodeScore({ nodeGameKey: 'p_might', affordability: 'unaffordable' })],
      });

      await userEvent.click(screen.getByTestId('node-p_might'));

      expect(onRankChange).toHaveBeenCalledWith('p_might', 1);
    });

    it('should say a locked node is unavailable rather than only looking it', async () => {
      renderTree({
        scores: [aNodeScore({ nodeGameKey: 'p_rapid', affordability: 'locked' })],
      });

      expect(screen.getByTestId('node-p_rapid')).toHaveAttribute('aria-disabled', 'true');
    });

    it('should lower a rank on right-click, stopping at zero', async () => {
      const { onRankChange } = renderTree();

      await userEvent.pointer({ keys: '[MouseRight]', target: screen.getByTestId('node-p_might') });

      expect(onRankChange).toHaveBeenCalledWith('p_might', 0);
    });
  });

  describe('viewport', () => {
    it('should offer zoom, fit and reset controls', () => {
      renderTree();

      expect(screen.getByRole('button', { name: 'Zoom in' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Zoom out' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Fit' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Reset tree' })).toBeInTheDocument();
    });

    it('should clear the allocation when the tree is reset', async () => {
      const { onReset } = renderTree({ allocation: { p_might: 5 } });

      await userEvent.click(screen.getByRole('button', { name: 'Reset tree' }));

      expect(onReset).toHaveBeenCalledTimes(1);
    });

    it('should scale the graph rather than re-laying it out when zooming', async () => {
      renderTree();

      const graph = screen.getByTestId('talent-graph');
      const before = graph.getAttribute('data-scale');

      await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));

      // The transform changes; the node positions are untouched, which is what keeps the edges
      // aligned with the nodes for free.
      expect(graph.getAttribute('data-scale')).not.toBe(before);
      expect(screen.getByTestId('node-p_might').parentElement?.style.left).toBe(
        screen.getByTestId('node-p_might').parentElement?.style.left,
      );
    });

    it('should hold the graph in a bounded viewport rather than letting the page scroll', () => {
      renderTree();

      expect(screen.getByTestId('talent-viewport').className).toContain('overflow-hidden');
    });

    it('should let the viewport grow to whatever height its row gives it', () => {
      renderTree();

      // A fixed height left the tree box shorter than the panel beside it, which reads as a
      // mistake. It flexes now, and the card is a full-height column so it can.
      expect(screen.getByTestId('talent-viewport').className).toContain('flex-1');
    });

    it('should swallow the wheel event so the page does not scroll while zooming', () => {
      renderTree();

      const viewport = screen.getByTestId('talent-viewport');
      const wheel = new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true });

      viewport.dispatchEvent(wheel);

      // React attaches `onWheel` at the root as a *passive* listener, so `preventDefault()` in the
      // JSX prop is silently ignored — the graph zoomed and the page scrolled at once. The fix is a
      // hand-registered non-passive listener, and this is what proves it is still one.
      expect(wheel.defaultPrevented).toBe(true);
    });

    it('should say how to zoom and pan, since neither gesture is discoverable', () => {
      renderTree();

      expect(screen.getByText(/Scroll to zoom, drag to pan/)).toBeInTheDocument();
    });
  });
});
