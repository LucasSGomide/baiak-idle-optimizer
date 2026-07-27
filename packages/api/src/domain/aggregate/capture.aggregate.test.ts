import { BadRequestException } from '@nestjs/common';

import { Wave } from '../entity/wave.entity';
import { Capture, type CapturePropsType } from './capture.aggregate';

const START = new Date('2026-01-01T00:00:00.000Z');

type MakeSutPropsType = {
  overrides?: Partial<CapturePropsType>;
};

function makeSut(props?: MakeSutPropsType) {
  const mockWaves = [
    Wave.create({
      cycle: 1,
      waveNo: 1,
      isBoss: false,
      startedAt: START,
      endedAt: new Date('2026-01-01T00:00:14.000Z'),
    }),
    Wave.create({
      cycle: 1,
      waveNo: 2,
      isBoss: false,
      startedAt: new Date('2026-01-01T00:00:14.000Z'),
      endedAt: undefined,
    }),
  ];

  const mockProps: CapturePropsType = {
    fileSha256: 'a'.repeat(64),
    filePath: '/any-capture-root/aaaa.ndjson',
    userscriptVersion: '1.3.0',
    huntGameKey: 'glooth-cave',
    startedAt: START,
    endedAt: new Date('2026-01-01T02:03:00.000Z'),
    waves: mockWaves,
    ...props?.overrides,
  };

  return { sut: Capture.create(mockProps), mockProps, mockWaves };
}

describe('Capture', () => {
  describe('create', () => {
    it('should reject a sha256 that is not 64 lowercase hex characters', () => {
      expect(() => makeSut({ overrides: { fileSha256: 'not-a-hash' } })).toThrow(
        BadRequestException,
      );
    });

    it('should reject a capture that ended before it started', () => {
      expect(() =>
        makeSut({ overrides: { endedAt: new Date('2025-12-31T00:00:00.000Z') } }),
      ).toThrow(BadRequestException);
    });

    it('should accept a capture with no end, which is how a killed recording looks', () => {
      const { sut } = makeSut({ overrides: { endedAt: undefined } });

      expect(sut.endedAt).toBeUndefined();
    });
  });

  describe('waveAt', () => {
    it('should return the wave live at the instant', () => {
      const { sut } = makeSut();

      expect(sut.waveAt(new Date('2026-01-01T00:00:05.000Z'))?.waveNo).toBe(1);
    });

    it('should attribute an instant after the last announcement to the still-open final wave', () => {
      const { sut } = makeSut();

      expect(sut.waveAt(new Date('2026-01-01T01:00:00.000Z'))?.waveNo).toBe(2);
    });

    it('should return undefined before the first announced wave, so the event is dropped not misattributed', () => {
      const { sut } = makeSut();

      expect(sut.waveAt(new Date('2025-12-31T23:59:59.000Z'))).toBeUndefined();
    });
  });
});
