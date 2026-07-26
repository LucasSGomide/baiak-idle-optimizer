import type { SourceHunt } from '../reference-source.loader';
import { toHuntValues } from './hunt.mapper';

function makeSut() {
  const mockSource = {
    id: 'giant-spider',
    name: 'Giant Spider',
    minLevel: 50,
    monsters: ['giant_spider', 'tarantula', 'spider'],
    weights: [55, 30, 15],
    maxAlive: 4,
    spawnMs: 2200,
  } satisfies SourceHunt;

  return { sut: toHuntValues, mockSource };
}

describe('toHuntValues', () => {
  it('should key the hunt by the source id and carry its scalar fields', () => {
    const { sut, mockSource } = makeSut();

    expect(sut(mockSource)).toMatchObject({
      gameKey: 'giant-spider',
      name: 'Giant Spider',
      minLevel: 50,
      maxAlive: 4,
      spawnMs: 2200,
    });
  });

  it('should pair each monster with its parallel weight, preserving source order', () => {
    const { sut, mockSource } = makeSut();

    expect(sut(mockSource).monsters).toEqual([
      { position: 0, monsterKey: 'giant_spider', weight: 55 },
      { position: 1, monsterKey: 'tarantula', weight: 30 },
      { position: 2, monsterKey: 'spider', weight: 15 },
    ]);
  });

  it('should leave every weight null when the source carries none — a uniform spawn', () => {
    const { sut, mockSource } = makeSut();
    const { weights: _weights, ...uniform } = mockSource;

    expect(sut(uniform).monsters.every((entry) => entry.weight === null)).toBe(true);
  });

  it('should carry the boss key when the source names one, and null when it does not', () => {
    const { sut, mockSource } = makeSut();

    expect(sut({ ...mockSource, bossKey: 'tarantula' }).bossKey).toBe('tarantula');
    expect(sut(mockSource).bossKey).toBeNull();
  });

  it('should leave maxAlive and spawnMs null when the source omits them', () => {
    const { sut, mockSource } = makeSut();
    const { maxAlive: _maxAlive, spawnMs: _spawnMs, ...sparse } = mockSource;

    expect(sut(sparse)).toMatchObject({ maxAlive: null, spawnMs: null });
  });
});
