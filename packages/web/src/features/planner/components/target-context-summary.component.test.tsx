import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { aTargetContext, anUnverifiedTargetContext } from '../mocks/target-context.mock';
import { TargetContextSummary } from './target-context-summary.component';

describe('TargetContextSummary', () => {
  it('renders every figure exactly as the API returned it', () => {
    const context = aTargetContext();

    render(<TargetContextSummary context={context} />);

    expect(screen.getByText('200')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('2.2s')).toBeInTheDocument();
    expect(screen.getByText('8.8s')).toBeInTheDocument();
    // 1,636.36…/h rounded for display; the value itself is never recomputed.
    expect(screen.getByText('1,636/h')).toBeInTheDocument();
  });

  it('carries the sign of a resistance rather than clamping it', () => {
    render(<TargetContextSummary context={aTargetContext()} />);

    expect(screen.getByText('+20%')).toBeInTheDocument();
    expect(screen.getByText('+10%')).toBeInTheDocument();
    // Earth and death are both −10: a vulnerability keeps its sign, it is not clamped to zero.
    expect(screen.getAllByText('-10%')).toHaveLength(2);
  });

  it('renders all seven elements of each profile, zeroes included', () => {
    render(<TargetContextSummary context={aTargetContext()} />);

    expect(screen.getAllByText('0%')).toHaveLength(3);
    expect(screen.getByText('100.0%')).toBeInTheDocument();
    expect(screen.getAllByText('0.0%')).toHaveLength(6);
  });

  it('derives nothing — no total, no average and no rescaled figure appears', () => {
    render(<TargetContextSummary context={aTargetContext()} />);

    // The resistances sum to 10 and the mix sums to 1; neither is a number the API sent, so
    // neither may be on screen (non-negotiable 9).
    expect(screen.queryByText(/total/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/average/i)).not.toBeInTheDocument();
  });

  it('renders an unknown figure as an em dash rather than as zero', () => {
    render(<TargetContextSummary context={anUnverifiedTargetContext()} />);

    // Spawn cadence, kill ceiling, expected fight and the absent stage boss are all unknown.
    expect(screen.getAllByText('—')).toHaveLength(4);
    expect(screen.queryByText('0/h')).not.toBeInTheDocument();
  });

  it('names the unverified fields instead of publishing them as measured', () => {
    render(<TargetContextSummary context={anUnverifiedTargetContext()} />);

    expect(screen.getByText('unverified')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'expectedFightDurationMs, effectiveHp, incomingDamageMix',
    );
  });

  it('explains each term on hover, so "kill ceiling" is not a word you either know or don’t', async () => {
    render(<TargetContextSummary context={aTargetContext()} />);

    await userEvent.hover(screen.getByRole('button', { name: 'Kill ceiling' }));

    expect(
      await screen.findByText(/the most kills an hour this hunt can supply/),
    ).toBeInTheDocument();
  });

  it('reaches the same explanation by keyboard, not only by pointer', async () => {
    render(<TargetContextSummary context={aTargetContext()} />);

    screen.getByRole('button', { name: 'Effective HP' }).focus();

    expect(await screen.findByText(/after the server’s variant multiplier/)).toBeInTheDocument();
  });

  it('names the kind in words rather than in the wire value', () => {
    render(<TargetContextSummary context={aTargetContext()} />);

    expect(screen.getByText('Hunt trash')).toBeInTheDocument();
    expect(screen.queryByText('hunt')).not.toBeInTheDocument();
  });

  it('says nothing about uncertainty when every number is derivable', () => {
    render(<TargetContextSummary context={aTargetContext()} />);

    expect(screen.queryByText('unverified')).not.toBeInTheDocument();
  });
});
