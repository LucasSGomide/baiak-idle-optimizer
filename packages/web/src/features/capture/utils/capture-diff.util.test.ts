import { describe, expect, it } from 'vitest';

import { diffReports } from './capture-diff.util';
import { aCaptureReport, aDruid, aPaladin, aSegment } from '../mocks/capture-report.mock';

/** The diff is a pure function over two payloads, so it is proven here without rendering anything. */
describe('diffReports', () => {
  it('compares boss against boss and trash against trash, never across segments', () => {
    const before = aCaptureReport({
      segments: [
        aSegment('boss', { characters: [aPaladin({ damageShare: 0.5 })] }),
        aSegment('trash', { characters: [aPaladin({ damageShare: 0.9 })] }),
        aSegment('all'),
      ],
    });
    const after = aCaptureReport({
      segments: [
        aSegment('boss', { characters: [aPaladin({ damageShare: 0.6 })] }),
        aSegment('trash', { characters: [aPaladin({ damageShare: 0.8 })] }),
        aSegment('all'),
      ],
    });

    const diff = diffReports(before, after);

    expect(diff.segments.map((segment) => segment.segment)).toEqual(['boss', 'trash']);
    expect(diff.segments[0]?.characters[0]?.damageShare.delta).toBeCloseTo(0.1, 10);
    expect(diff.segments[1]?.characters[0]?.damageShare.delta).toBeCloseTo(-0.1, 10);
  });

  it('compares damage as a rate, so a longer capture does not read as an improvement', () => {
    const before = aCaptureReport({
      segments: [
        aSegment('boss', { durationMs: 3_600_000, characters: [aPaladin({ damage: 1000 })] }),
        aSegment('trash'),
        aSegment('all', { durationMs: 3_600_000 }),
      ],
    });
    const after = aCaptureReport({
      segments: [
        // Twice the window, twice the damage — the same output per hour, so the delta is zero.
        aSegment('boss', { durationMs: 7_200_000, characters: [aPaladin({ damage: 2000 })] }),
        aSegment('trash'),
        aSegment('all', { durationMs: 7_200_000 }),
      ],
    });

    const boss = diffReports(before, after).segments[0];

    expect(boss?.characters[0]?.damagePerHour.before).toBeCloseTo(1000, 6);
    expect(boss?.characters[0]?.damagePerHour.after).toBeCloseTo(1000, 6);
    expect(boss?.characters[0]?.damagePerHour.delta).toBeCloseTo(0, 6);
  });

  it('marks a character present on one side only as added or removed', () => {
    const before = aCaptureReport({
      segments: [
        aSegment('boss', { characters: [aPaladin(), aDruid()] }),
        aSegment('trash'),
        aSegment('all', { characters: [aPaladin(), aDruid()] }),
      ],
    });
    const after = aCaptureReport({
      segments: [
        aSegment('boss', { characters: [aPaladin()] }),
        aSegment('trash'),
        aSegment('all', { characters: [aPaladin()] }),
      ],
    });

    const boss = diffReports(before, after).segments[0];
    const druid = boss?.characters.find((each) => each.name === 'Nihilus');

    expect(druid?.presence).toBe('removed');
    // Not a delta against zero: the druid was not measured, they did not do nothing.
    expect(druid?.damageShare.delta).toBeNull();
    expect(druid?.damageShare.before).toBeCloseTo(0.25, 10);
  });

  it('leaves a delta unknown when either side is unknown', () => {
    const before = aCaptureReport({
      segments: [
        aSegment('boss', { characters: [aPaladin({ critRate: null })], xpPerHour: null }),
        aSegment('trash'),
        aSegment('all'),
      ],
    });
    const after = aCaptureReport();

    const boss = diffReports(before, after).segments[0];

    expect(boss?.characters[0]?.critRate.delta).toBeNull();
    expect(boss?.xpPerHour.delta).toBeNull();
  });

  it('keeps the disputed-crit flag when either side carries it', () => {
    const diff = diffReports(
      aCaptureReport({ critRateIsDisputed: false }),
      aCaptureReport({ critRateIsDisputed: true }),
    );

    expect(diff.critRateIsDisputed).toBe(true);
  });

  describe('comparability warnings', () => {
    it('warns when either capture is flagged heterogeneous', () => {
      const diff = diffReports(aCaptureReport({ isHeterogeneous: true }), aCaptureReport());

      expect(diff.warnings).toContainEqual(expect.stringContaining('Before capture is flagged'));
    });

    it('warns when the hunts differ', () => {
      const diff = diffReports(
        aCaptureReport({ huntName: 'Troll Cave' }),
        aCaptureReport({ huntName: 'Glooth Bandit' }),
      );

      expect(diff.warnings).toContainEqual(expect.stringContaining('Different hunts'));
    });

    it('warns when the party roster differs', () => {
      const diff = diffReports(
        aCaptureReport({
          segments: [
            aSegment('boss'),
            aSegment('trash'),
            aSegment('all', { characters: [aPaladin(), aDruid()] }),
          ],
        }),
        aCaptureReport({
          segments: [
            aSegment('boss'),
            aSegment('trash'),
            aSegment('all', { characters: [aPaladin()] }),
          ],
        }),
      );

      expect(diff.warnings).toContainEqual(expect.stringContaining('Different party'));
    });

    it('warns when the windows differ by more than a quarter', () => {
      const diff = diffReports(
        aCaptureReport({
          segments: [
            aSegment('boss'),
            aSegment('trash'),
            aSegment('all', { durationMs: 3_600_000 }),
          ],
        }),
        aCaptureReport({
          segments: [aSegment('boss'), aSegment('trash'), aSegment('all', { durationMs: 900_000 })],
        }),
      );

      expect(diff.warnings).toContainEqual(expect.stringContaining('Window lengths differ'));
    });

    it('stays quiet when the two captures really are comparable', () => {
      expect(diffReports(aCaptureReport(), aCaptureReport({ id: 2 })).warnings).toEqual([]);
    });
  });
});
