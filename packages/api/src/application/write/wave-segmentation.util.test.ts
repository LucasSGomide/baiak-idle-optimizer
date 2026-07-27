import type { WaveLogParamsType } from './capture-frame.type';
import { WaveSegmentation } from './wave-segmentation.util';

const START_MS = 1784940243616;

function params(overrides?: Partial<WaveLogParamsType>): WaveLogParamsType {
  return { hunt: 'Glooth Bandit', w: 1, total: 10, boss: '', ...overrides };
}

function makeSut() {
  const sut = new WaveSegmentation();

  /** Announces `count` waves 10 seconds apart, marking wave 10 of 10 as the stage boss. */
  const addCycle = (cycleIndex: number, count = 10) => {
    for (let waveNo = 1; waveNo <= count; waveNo += 1) {
      sut.add(
        params({ w: waveNo, boss: waveNo === 10 ? ' (BOSS)' : '' }),
        START_MS + (cycleIndex * 10 + waveNo - 1) * 10_000,
      );
    }
  };

  return { sut, addCycle };
}

describe('WaveSegmentation', () => {
  describe('build', () => {
    it('should mark wave 10 of 10 as the boss when the announcement carries the marker', () => {
      const { sut } = makeSut();
      sut.add(params({ w: 10, boss: ' (BOSS)' }), START_MS);

      const [wave] = sut.build();

      expect(wave?.isBoss).toBe(true);
    });

    it('should not mark wave 10 as the boss without the marker', () => {
      const { sut } = makeSut();
      sut.add(params({ w: 10 }), START_MS);

      const [wave] = sut.build();

      expect(wave?.isBoss).toBe(false);
    });

    it('should close each wave at the next announcement and leave the last one open', () => {
      const { sut } = makeSut();
      sut.add(params({ w: 1 }), START_MS);
      sut.add(params({ w: 2 }), START_MS + 14_000);

      const [first, second] = sut.build();

      expect(first?.startedAt).toEqual(new Date(START_MS));
      expect(first?.endedAt).toEqual(new Date(START_MS + 14_000));
      expect(second?.endedAt).toBeUndefined();
    });

    it('should start a new cycle when the wave number stops advancing', () => {
      const { sut, addCycle } = makeSut();
      addCycle(0);
      addCycle(1);

      const waves = sut.build();

      expect(waves).toHaveLength(20);
      expect(waves.slice(0, 10).every((wave) => wave.cycle === 1)).toBe(true);
      expect(waves.slice(10).every((wave) => wave.cycle === 2)).toBe(true);
      // The pair that would collide on (capture_id, wave_no) without a cycle.
      expect(waves[0]?.waveNo).toBe(waves[10]?.waveNo);
    });

    it('should treat a repeated wave number as a new cycle', () => {
      const { sut } = makeSut();
      sut.add(params({ w: 3 }), START_MS);
      sut.add(params({ w: 3 }), START_MS + 10_000);

      expect(sut.build().map((wave) => wave.cycle)).toEqual([1, 2]);
    });

    it('should report an empty segmentation when no wave was ever announced', () => {
      const { sut } = makeSut();

      expect(sut.isEmpty).toBe(true);
      expect(sut.build()).toEqual([]);
    });
  });
});
