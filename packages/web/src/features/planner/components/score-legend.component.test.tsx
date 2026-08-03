import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { aTreeScore } from '../mocks/talent-planner.mock';
import { ScoreLegend } from './score-legend.component';

describe('ScoreLegend', () => {
  it('should state that the two scales are not comparable', () => {
    render(<ScoreLegend score={aTreeScore()} />);

    expect(screen.getByText(/Green and blue are not comparable/i)).toBeInTheDocument();
  });

  it('should name the unrated specials and say why they are unrated', () => {
    render(<ScoreLegend score={aTreeScore()} />);

    // The phrase is inside a <strong>; the sentence that names the specials is its paragraph.
    const text = screen.getByText(/Uncoloured means unrated/i).closest('p')?.textContent ?? '';

    expect(text).toMatch(/Battle Tactics/);
    expect(text).toMatch(/Momentum/);
    expect(text).toMatch(/Gift of Life/);
    expect(text).toMatch(/undocumented/i);
  });

  it('should say the score is a ranking rather than a damage figure', () => {
    render(<ScoreLegend score={aTreeScore()} />);

    expect(screen.getByText(/ranking, not a damage figure/i)).toBeInTheDocument();
    expect(screen.getByText(/does not predict dps/i)).toBeInTheDocument();
  });

  // There is no target picker on this screen, so the reader has no other way to learn that the
  // ranking ignores resistance — and `explorations/07` measured resistance moving real damage by an
  // order of magnitude, which is far too large to leave unsaid.
  it('should say the ranking is target-agnostic, and how much resistance swings it', () => {
    render(<ScoreLegend score={aTreeScore()} />);

    expect(screen.getByText(/nothing here is scored against a target/i)).toBeInTheDocument();
    expect(screen.getByText(/a tenth of what a 0%-resistant one does/i)).toBeInTheDocument();
  });

  it('should surface what the ranking leans on rather than dropping it', () => {
    render(<ScoreLegend score={aTreeScore({ unverifiedFields: ['damageModel', 'atkPct'] })} />);

    // `damageModel` is not a stat — it is the name of a gap in the model, so it reads as prose.
    expect(screen.getByText(/how stats turn into damage, Weapon Attack/)).toBeInTheDocument();
  });

  it('should still explain the colours before any score has arrived', () => {
    render(<ScoreLegend score={undefined} />);

    expect(screen.getByText(/Green and blue are not comparable/i)).toBeInTheDocument();
  });
});
