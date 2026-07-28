import { CaptureSegment } from '../../domain/value-object/capture-segment.enum';
import { CharacterPresence } from './character-presence.enum';
import { aCaptureReport, aDruid, aPaladin, aSegment } from './capture-diff.mock';
import { DURATION_MISMATCH_THRESHOLD, diffCaptureReports } from './capture-diff.util';

/**
 * These cases came from `packages/web`'s `capture-diff.util.test.ts`, which was the specification
 * for the move. Every rule it pinned is pinned here — the util is pure, so it is proven directly.
 */
describe('diffCaptureReports', () => {
  it('should compare boss against boss and trash against trash, never across segments', () => {
    const before = aCaptureReport({
      segments: [
        aSegment(CaptureSegment.BOSS, { characters: [aPaladin({ damageShare: 0.5 })] }),
        aSegment(CaptureSegment.TRASH, { characters: [aPaladin({ damageShare: 0.9 })] }),
        aSegment(CaptureSegment.ALL),
      ],
    });
    const after = aCaptureReport({
      segments: [
        aSegment(CaptureSegment.BOSS, { characters: [aPaladin({ damageShare: 0.6 })] }),
        aSegment(CaptureSegment.TRASH, { characters: [aPaladin({ damageShare: 0.8 })] }),
        aSegment(CaptureSegment.ALL),
      ],
    });

    const diff = diffCaptureReports(before, after);

    expect(diff.segments.map((segment) => segment.segment)).toEqual(['boss', 'trash']);
    expect(diff.segments[0]?.characters[0]?.damageShare.delta).toBeCloseTo(0.1, 10);
    expect(diff.segments[1]?.characters[0]?.damageShare.delta).toBeCloseTo(-0.1, 10);
  });

  it('should compare damage as a rate, so a longer capture does not read as an improvement', () => {
    const before = aCaptureReport({
      segments: [
        aSegment(CaptureSegment.BOSS, {
          durationMs: 3_600_000,
          characters: [aPaladin({ damage: 1000 })],
        }),
        aSegment(CaptureSegment.TRASH),
        aSegment(CaptureSegment.ALL, { durationMs: 3_600_000 }),
      ],
    });
    const after = aCaptureReport({
      segments: [
        // Twice the window, twice the damage — the same output per hour, so the delta is zero.
        aSegment(CaptureSegment.BOSS, {
          durationMs: 7_200_000,
          characters: [aPaladin({ damage: 2000 })],
        }),
        aSegment(CaptureSegment.TRASH),
        aSegment(CaptureSegment.ALL, { durationMs: 7_200_000 }),
      ],
    });

    const boss = diffCaptureReports(before, after).segments[0];

    expect(boss?.characters[0]?.damagePerHour.before).toBeCloseTo(1000, 6);
    expect(boss?.characters[0]?.damagePerHour.after).toBeCloseTo(1000, 6);
    expect(boss?.characters[0]?.damagePerHour.delta).toBeCloseTo(0, 6);
  });

  it('should mark a character present on one side only as added or removed', () => {
    const before = aCaptureReport({
      segments: [
        aSegment(CaptureSegment.BOSS, { characters: [aPaladin(), aDruid({ damageShare: 0.25 })] }),
        aSegment(CaptureSegment.TRASH),
        aSegment(CaptureSegment.ALL, { characters: [aPaladin(), aDruid()] }),
      ],
    });
    const after = aCaptureReport({
      segments: [
        aSegment(CaptureSegment.BOSS, { characters: [aPaladin()] }),
        aSegment(CaptureSegment.TRASH),
        aSegment(CaptureSegment.ALL, { characters: [aPaladin()] }),
      ],
    });

    const boss = diffCaptureReports(before, after).segments[0];
    const druid = boss?.characters.find((each) => each.name === 'Nihilus');

    expect(druid?.presence).toBe(CharacterPresence.REMOVED);
    // Not a delta against zero: the druid was not measured, they did not do nothing.
    expect(druid?.damageShare.delta).toBeNull();
    expect(druid?.damageShare.before).toBeCloseTo(0.25, 10);
  });

  it('should mark a character only on the after side as added', () => {
    const before = aCaptureReport({
      segments: [
        aSegment(CaptureSegment.BOSS, { characters: [aPaladin()] }),
        aSegment(CaptureSegment.TRASH),
        aSegment(CaptureSegment.ALL, { characters: [aPaladin()] }),
      ],
    });
    const after = aCaptureReport({
      segments: [
        aSegment(CaptureSegment.BOSS, { characters: [aPaladin(), aDruid()] }),
        aSegment(CaptureSegment.TRASH),
        aSegment(CaptureSegment.ALL, { characters: [aPaladin(), aDruid()] }),
      ],
    });

    const druid = diffCaptureReports(before, after).segments[0]?.characters.find(
      (each) => each.name === 'Nihilus',
    );

    expect(druid?.presence).toBe(CharacterPresence.ADDED);
    expect(druid?.damageShare.delta).toBeNull();
  });

  it('should leave a delta unknown when either side is unknown', () => {
    const before = aCaptureReport({
      segments: [
        aSegment(CaptureSegment.BOSS, {
          characters: [aPaladin({ critRate: null })],
          xpPerHour: null,
        }),
        aSegment(CaptureSegment.TRASH),
        aSegment(CaptureSegment.ALL),
      ],
    });
    const after = aCaptureReport();

    const boss = diffCaptureReports(before, after).segments[0];

    expect(boss?.characters[0]?.critRate.delta).toBeNull();
    expect(boss?.xpPerHour.delta).toBeNull();
  });

  it('should keep the disputed-crit flag when either side carries it', () => {
    const diff = diffCaptureReports(
      aCaptureReport({ critRateIsDisputed: false }),
      aCaptureReport({ critRateIsDisputed: true }),
    );

    expect(diff.critRateIsDisputed).toBe(true);
  });

  it('should carry both capture ids, so a response identifies what it compared', () => {
    const diff = diffCaptureReports(aCaptureReport({ id: 4 }), aCaptureReport({ id: 9 }));

    expect({ beforeId: diff.beforeId, afterId: diff.afterId }).toEqual({
      beforeId: 4,
      afterId: 9,
    });
  });

  describe('comparability warnings', () => {
    it('should warn when either capture is flagged heterogeneous', () => {
      const diff = diffCaptureReports(aCaptureReport({ isHeterogeneous: true }), aCaptureReport());

      expect(diff.warnings).toContainEqual(expect.stringContaining('Before capture is flagged'));
    });

    it('should warn when the hunts differ', () => {
      const diff = diffCaptureReports(
        aCaptureReport({ huntName: 'Troll Cave' }),
        aCaptureReport({ huntName: 'Glooth Bandit' }),
      );

      expect(diff.warnings).toContainEqual(expect.stringContaining('Different hunts'));
    });

    it('should warn when the party roster differs', () => {
      const diff = diffCaptureReports(
        aCaptureReport({
          segments: [
            aSegment(CaptureSegment.BOSS),
            aSegment(CaptureSegment.TRASH),
            aSegment(CaptureSegment.ALL, { characters: [aPaladin(), aDruid()] }),
          ],
        }),
        aCaptureReport({
          segments: [
            aSegment(CaptureSegment.BOSS),
            aSegment(CaptureSegment.TRASH),
            aSegment(CaptureSegment.ALL, { characters: [aPaladin()] }),
          ],
        }),
      );

      expect(diff.warnings).toContainEqual(expect.stringContaining('Different party'));
    });

    it('should warn when the windows differ by more than a quarter', () => {
      const diff = diffCaptureReports(
        aCaptureReport({
          segments: [
            aSegment(CaptureSegment.BOSS),
            aSegment(CaptureSegment.TRASH),
            aSegment(CaptureSegment.ALL, { durationMs: 3_600_000 }),
          ],
        }),
        aCaptureReport({
          segments: [
            aSegment(CaptureSegment.BOSS),
            aSegment(CaptureSegment.TRASH),
            aSegment(CaptureSegment.ALL, { durationMs: 900_000 }),
          ],
        }),
      );

      expect(diff.warnings).toContainEqual(expect.stringContaining('Window lengths differ'));
    });

    it('should stay quiet just inside the mismatch threshold, and warn just outside it', () => {
      const withDuration = (durationMs: number) =>
        aCaptureReport({
          segments: [
            aSegment(CaptureSegment.BOSS),
            aSegment(CaptureSegment.TRASH),
            aSegment(CaptureSegment.ALL, { durationMs }),
          ],
        });
      const base = 3_600_000;
      const inside = base * (1 + DURATION_MISMATCH_THRESHOLD);
      const outside = base * (1 + DURATION_MISMATCH_THRESHOLD) + 1;

      // The boundary itself is comparable — the rule is "more than", not "at least".
      expect(diffCaptureReports(withDuration(base), withDuration(inside)).warnings).toEqual([]);
      expect(diffCaptureReports(withDuration(base), withDuration(outside)).warnings).toContainEqual(
        expect.stringContaining('Window lengths differ'),
      );
    });

    it('should stay quiet when the two captures really are comparable', () => {
      expect(diffCaptureReports(aCaptureReport(), aCaptureReport({ id: 2 })).warnings).toEqual([]);
    });
  });
});
