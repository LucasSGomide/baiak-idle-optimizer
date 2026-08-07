import { Capture } from '../../domain/aggregate/capture.aggregate';
import { Wave } from '../../domain/entity/wave.entity';
import { CaptureKind } from '../../domain/value-object/capture-kind.enum';
import { captureRowCounts } from './capture-row-counts.util';

const START = new Date('2026-01-01T00:00:00.000Z');

function makeSut(waves: Wave[] = []) {
  return Capture.create({
    fileSha256: 'a'.repeat(64),
    kind: CaptureKind.HUNT,
    name: 'Glooth Bandit - 1',
    filePath: '/any-capture-root/aaaa.ndjson',
    userscriptVersion: '1.3.0',
    recorderFxDrop: undefined,
    huntGameKey: 'glooth-cave',
    huntName: undefined,
    startedAt: START,
    endedAt: undefined,
    waves,
  });
}

describe('captureRowCounts', () => {
  it('should count the waves the aggregate carries', () => {
    const waves = [
      Wave.create({ cycle: 1, waveNo: 1, isBoss: false, startedAt: START, endedAt: undefined }),
      Wave.create({
        cycle: 1,
        waveNo: 2,
        isBoss: false,
        startedAt: new Date(START.getTime() + 1_000),
        endedAt: undefined,
      }),
    ];

    expect(captureRowCounts(makeSut(waves)).waveCount).toBe(2);
  });

  it('should report zero for everything a capture with nothing in it carries', () => {
    expect(captureRowCounts(makeSut())).toEqual({
      waveCount: 0,
      combatEventCount: 0,
      castCount: 0,
      attackTickCount: 0,
      yieldCount: 0,
      levelupCount: 0,
      memberCount: 0,
    });
  });

  it('should report no members rather than failing when no roster was derived', () => {
    const sut = makeSut();

    expect(sut.roster).toBeUndefined();
    expect(captureRowCounts(sut).memberCount).toBe(0);
  });
});
