import { BadRequestException } from '@nestjs/common';

import { Wave, type WavePropsType } from './wave.entity';

const START = new Date('2026-01-01T00:00:00.000Z');
const END = new Date('2026-01-01T00:00:14.000Z');

type MakeSutPropsType = {
  overrides?: Partial<WavePropsType>;
};

function makeSut(props?: MakeSutPropsType) {
  const mockProps: WavePropsType = {
    cycle: 1,
    waveNo: 10,
    isBoss: true,
    startedAt: START,
    endedAt: END,
    ...props?.overrides,
  };

  return { sut: Wave.create(mockProps), mockProps };
}

describe('Wave', () => {
  describe('create', () => {
    it.each([
      ['a cycle below 1', { cycle: 0 }],
      ['a wave number below 1', { waveNo: 0 }],
      ['an end before the start', { endedAt: new Date('2025-12-31T00:00:00.000Z') }],
    ])('should reject %s', (_label, overrides) => {
      expect(() => makeSut({ overrides })).toThrow(BadRequestException);
    });
  });

  describe('contains', () => {
    it('should own the instant it started', () => {
      const { sut } = makeSut();

      expect(sut.contains(START)).toBe(true);
    });

    it('should not own the instant the next wave started', () => {
      const { sut } = makeSut();

      expect(sut.contains(END)).toBe(false);
    });

    it('should not own an instant before it started', () => {
      const { sut } = makeSut();

      expect(sut.contains(new Date('2025-12-31T23:59:59.000Z'))).toBe(false);
    });

    it('should own everything after it when it never ended', () => {
      const { sut } = makeSut({ overrides: { endedAt: undefined } });

      expect(sut.contains(new Date('2026-06-01T00:00:00.000Z'))).toBe(true);
    });
  });
});
