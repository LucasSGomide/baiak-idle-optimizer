import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { aNodeScore, aTalentNode } from '../mocks/talent-planner.mock';
import type { NodeScore, TalentNode } from '../types/talent-planner.type';
import { NodeTooltip } from './node-tooltip.component';

function renderTooltip(
  overrides: { node?: Partial<TalentNode>; score?: NodeScore | undefined; rank?: number } = {},
) {
  const node = aTalentNode({
    name: 'Crusader',
    kind: 'small',
    cost: 3,
    maxRank: 4,
    requires: ['p_might'],
    effects: [{ effectKey: 'dmg_holy', value: 1.5, isPerRank: true }],
    ...overrides.node,
  });

  render(
    <NodeTooltip
      node={node}
      rank={overrides.rank ?? 2}
      score={'score' in overrides ? overrides.score : aNodeScore()}
      violations={[]}
      nameOf={(gameKey) => (gameKey === 'p_might' ? 'Might' : gameKey)}
    />,
  );
}

describe('NodeTooltip', () => {
  it('should name the node, its kind and the rank held', () => {
    renderTooltip();

    expect(screen.getByText('Crusader')).toBeInTheDocument();
    expect(screen.getByText(/small · rank 2\/4/)).toBeInTheDocument();
  });

  it('should say what the next rank costs, and what unlocking it costs on top', () => {
    renderTooltip({ score: aNodeScore({ pointCost: 9, unlockCost: 4 }) });

    expect(screen.getByText(/Next rank costs/)).toHaveTextContent('9');
    expect(screen.getByText(/unlocking it first costs 4/)).toBeInTheDocument();
  });

  it('should not mention an unlock cost for a node that is already open', () => {
    renderTooltip({ score: aNodeScore({ pointCost: 9, unlockCost: 0 }) });

    expect(screen.queryByText(/unlocking it first/)).not.toBeInTheDocument();
  });

  it('should list what the node actually does, per rank', () => {
    renderTooltip();

    // The game's own name for the stat, not the save-data key.
    expect(screen.getByText(/\+1\.5% Holy Damage per rank/)).toBeInTheDocument();
  });

  it('should mark a one-off effect as such rather than implying it scales', () => {
    renderTooltip({
      node: { effects: [{ effectKey: 'critChance', value: 5, isPerRank: false }] },
    });

    expect(screen.getByText(/\+5% Crit Chance \(once\)/)).toBeInTheDocument();
  });

  it('should name prerequisites by their display name, not their game key', () => {
    renderTooltip();

    expect(screen.getByText(/Needs any of: Might/)).toBeInTheDocument();
  });

  it('should say whether the node can be bought right now', () => {
    renderTooltip({ score: aNodeScore({ affordability: 'unaffordable' }) });

    expect(screen.getByText(/Costs more than the points you have left/)).toBeInTheDocument();
  });

  it('should hedge the score as a ranking rather than a damage figure', () => {
    renderTooltip({ score: aNodeScore({ statTier: 'strong' }) });

    expect(screen.getByText(/Strong on the stat scale/)).toBeInTheDocument();
    expect(screen.getByText(/not a damage figure/)).toBeInTheDocument();
  });

  it('should say the special scale is not comparable when that is what coloured the node', () => {
    renderTooltip({
      score: aNodeScore({ statTier: null, statScore: null, specialTier: 'fair', specialScore: 1 }),
    });

    expect(screen.getByText(/Fair on the special scale/)).toBeInTheDocument();
    expect(screen.getByText(/not comparable to the stat scale/)).toBeInTheDocument();
  });

  it('should give the plain-words reason a special carries no score', () => {
    renderTooltip({
      score: aNodeScore({
        statTier: null,
        statScore: null,
        specialUnratedReason: 'not_collected',
      }),
    });

    expect(screen.getByText(/not recorded anywhere/)).toBeInTheDocument();
  });

  it('should still describe the node before any score has arrived', () => {
    renderTooltip({ score: undefined });

    expect(screen.getByText('Crusader')).toBeInTheDocument();
    // The game's own name for the stat, not the save-data key.
    expect(screen.getByText(/\+1\.5% Holy Damage per rank/)).toBeInTheDocument();
  });
});
