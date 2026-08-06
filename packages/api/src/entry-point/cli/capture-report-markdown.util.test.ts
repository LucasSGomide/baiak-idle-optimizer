import { mockCaptureReportDaoFactory } from '../../application/dao/capture-report.dao.mock';
import { toCaptureReport } from '../../application/read/capture-report.util';
import { HeterogeneityReason } from '../../domain/value-object/heterogeneity-reason.enum';
import { toMeasurementMarkdown } from './capture-report-markdown.util';

/**
 * The rendering these assertions cover used to be exercised through `capture:report`. The command
 * is gone — recording writes straight into the API now — but the rendered markdown is still the
 * human-readable record of every run, so the renderer that produces it keeps its own spec until
 * roadmap 20 puts it behind a screen.
 */
function makeSut(overrides?: Partial<ReturnType<typeof toCaptureReport>>) {
  const { mockCaptureReportReadModel } = mockCaptureReportDaoFactory();

  return { sut: { ...toCaptureReport(mockCaptureReportReadModel), ...overrides } };
}

describe('toMeasurementMarkdown', () => {
  it('should title the measurement with the hunt and the capture it came from', () => {
    const { sut } = makeSut();

    const markdown = toMeasurementMarkdown(sut);

    expect(markdown).toContain(`# Combat log report — ${sut.huntName ?? ''}`);
    expect(markdown).toContain(`Capture ${sut.id} ·`);
  });

  it('should report boss and trash side by side, never blended', () => {
    const { sut } = makeSut();

    const markdown = toMeasurementMarkdown(sut);

    expect(markdown).toContain('## boss');
    expect(markdown).toContain('## trash');
  });

  it('should carry every section the numbers are read from', () => {
    const { sut } = makeSut();

    const markdown = toMeasurementMarkdown(sut);

    expect(markdown).toContain('### Damage by actor');
    expect(markdown).toContain('### Damage by element per actor');
    expect(markdown).toContain('### Sustain and damage taken');
  });

  it('should group damage figures so a six-digit number is readable', () => {
    const { sut } = makeSut();

    const markdown = toMeasurementMarkdown(sut);

    expect(markdown).toContain('12,929');
  });

  it('should publish no crit figure without the caveat that travels with it', () => {
    const { sut } = makeSut();

    const markdown = toMeasurementMarkdown(sut);

    expect(markdown).toContain('Crit rate is disputed');
  });

  it('should render an unknown ratio as an em dash rather than as zero', () => {
    const { sut } = makeSut();
    // A character who never fought has an unknown crit rate, not a 0% one.
    const [segment] = sut.segments;
    const [character] = segment?.characters ?? [];

    if (segment === undefined || character === undefined) {
      throw new Error('Expected the mock report to carry a segment with a character');
    }

    segment.characters = [{ ...character, hits: 0, crits: 0, critRate: null }];

    expect(toMeasurementMarkdown(sut)).toContain('| — |');
  });

  it('should warn at the top when the party build did not hold still', () => {
    const { sut } = makeSut({
      isHeterogeneous: true,
      reason: HeterogeneityReason.LEVELUP,
      heterogeneousAt: new Date('2026-07-25T01:00:00.000Z'),
    });

    const markdown = toMeasurementMarkdown(sut);

    expect(markdown).toContain('did not hold still');
    expect(markdown).toContain('levelup');
    expect(markdown).toContain('2026-07-25T01:00:00.000Z');
  });
});
