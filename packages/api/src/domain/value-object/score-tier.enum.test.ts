import { ScoreTier, tierFor } from './score-tier.enum';

describe('tierFor', () => {
  it('should band the best score itself at the top', () => {
    expect(tierFor(2.34, 2.34)).toBe(ScoreTier.EXCELLENT);
  });

  it('should refuse to band when there is nothing to compare against', () => {
    // Uncoloured is the honest answer; `negligible` would be a judgement nothing supports.
    expect(tierFor(1, 0)).toBeUndefined();
    expect(tierFor(0, 1)).toBeUndefined();
  });

  it('should keep the top band exclusive to nodes close to the best', () => {
    expect(tierFor(0.79, 1)).not.toBe(ScoreTier.EXCELLENT);
    expect(tierFor(0.81, 1)).toBe(ScoreTier.EXCELLENT);
  });

  it('should spread a tree whose best node is several times the runner-up', () => {
    // The real failure this banding exists to fix: the seeded Paladin tree at level 100 under `dps`
    // scores Might at 2.34 and nothing else above 0.64. Evenly-spaced floors put every one of those
    // in `negligible`, so the gradient told the player nothing beyond "Might".
    const best = 2.34;
    const rest = [0.635, 0.39, 0.333, 0.312, 0.188, 0.125].map((score) => tierFor(score, best));

    expect(new Set(rest).size).toBeGreaterThan(1);
    expect(rest).not.toContain(undefined);
  });

  it('should stay monotonic — a higher score never lands in a worse band', () => {
    const order = [
      ScoreTier.NEGLIGIBLE,
      ScoreTier.WEAK,
      ScoreTier.FAIR,
      ScoreTier.STRONG,
      ScoreTier.EXCELLENT,
    ];
    const scores = [0.01, 0.05, 0.1, 0.2, 0.3, 0.45, 0.5, 0.7, 0.8, 0.95, 1];

    const ranks = scores.map((score) => order.indexOf(tierFor(score, 1) as ScoreTier));

    expect(ranks).toEqual([...ranks].sort((left, right) => left - right));
  });
});
