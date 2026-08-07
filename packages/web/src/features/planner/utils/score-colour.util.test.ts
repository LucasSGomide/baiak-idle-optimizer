import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { aNodeScore } from '../mocks/talent-planner.mock';
import { nodeFillClass, nodeScaleOf, unratedReasonText } from './score-colour.util';

describe('nodeFillClass', () => {
  it('should colour an additive node on the stat ramp', () => {
    const fill = nodeFillClass(aNodeScore({ statTier: 'excellent' }));

    expect(fill).toContain('score-stat');
  });

  it('should colour a special node on the special ramp', () => {
    const fill = nodeFillClass(
      aNodeScore({ statTier: null, statScore: null, specialTier: 'strong', specialScore: 1.2 }),
    );

    expect(fill).toContain('score-special');
  });

  it('should leave an unrated node with no ramp colour at all', () => {
    // Dark green means "bad pick". Unrated is a different claim and must not borrow that shade.
    const fill = nodeFillClass(
      aNodeScore({ statTier: null, statScore: null, specialTier: null, specialScore: null }),
    );

    expect(fill).not.toContain('score-stat');
    expect(fill).not.toContain('score-special');
  });

  it('should leave a node with no score yet uncoloured', () => {
    expect(nodeFillClass(undefined)).not.toContain('score-stat');
  });

  it('should darken as the tier drops, within one ramp', () => {
    const best = nodeFillClass(aNodeScore({ statTier: 'excellent' }));
    const worst = nodeFillClass(aNodeScore({ statTier: 'negligible' }));

    expect(best).not.toBe(worst);
    expect(best).toContain('score-stat');
    expect(worst).toContain('score-stat');
  });
});

describe('nodeScaleOf', () => {
  it('should report which scale coloured the node', () => {
    expect(nodeScaleOf(aNodeScore({ statTier: 'fair' }))).toBe('stat');
    expect(nodeScaleOf(aNodeScore({ statTier: null, specialTier: 'fair' }))).toBe('special');
    expect(nodeScaleOf(aNodeScore({ statTier: null, specialTier: null }))).toBe('none');
  });
});

describe('unratedReasonText', () => {
  it('should put each refusal in plain words', () => {
    expect(unratedReasonText(aNodeScore({ specialUnratedReason: 'undocumented' }))).toMatch(
      /undocumented/i,
    );
    expect(unratedReasonText(aNodeScore({ specialUnratedReason: 'not_collected' }))).toMatch(
      /not recorded/i,
    );
  });

  it('should say nothing for a node that carries a score', () => {
    expect(unratedReasonText(aNodeScore({ specialUnratedReason: null }))).toBeUndefined();
  });
});

describe('the colouring rule', () => {
  it('should map a tier the API decided, never derive one', () => {
    const source = readFileSync(join(__dirname, 'score-colour.util.ts'), 'utf8');

    // Non-negotiable 9: no normalising, bucketing or min/max over scores in this package. A crude
    // grep, deliberately — the rule is absolute rather than nuanced.
    expect(source).not.toMatch(/Math\.(max|min)/);
    expect(source).not.toMatch(/\.sort\(/);
    expect(source).not.toMatch(/statScore\s*[*/><]/);
  });
});
