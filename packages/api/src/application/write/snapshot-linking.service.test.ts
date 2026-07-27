import { Test } from '@nestjs/testing';

import { HeterogeneityReason } from '../../domain/value-object/heterogeneity-reason.enum';
import { CHARACTER_DAO, type CharacterBracketReadModel } from '../dao/character.dao';
import { mockCharacterDaoFactory } from '../dao/character.dao.mock';
import { SnapshotLinkingService } from './snapshot-linking.service';

const STARTED_AT = new Date('2026-01-01T00:00:00.000Z');
const ENDED_AT = new Date('2026-01-01T02:03:00.000Z');

function bracket(props?: {
  characterId?: number;
  beforeHash?: string;
  afterHash?: string;
  omitBefore?: boolean;
  omitAfter?: boolean;
}): CharacterBracketReadModel {
  const characterId = props?.characterId ?? 7;

  return {
    characterId,
    before:
      props?.omitBefore === true
        ? undefined
        : {
            snapshotId: 100 + characterId,
            characterId,
            capturedAt: new Date('2025-12-31T23:00:00.000Z'),
            buildHash: props?.beforeHash ?? 'a'.repeat(64),
          },
    after:
      props?.omitAfter === true
        ? undefined
        : {
            snapshotId: 200 + characterId,
            characterId,
            capturedAt: new Date('2026-01-01T03:00:00.000Z'),
            buildHash: props?.afterHash ?? 'a'.repeat(64),
          },
  };
}

type MakeSutPropsType = {
  brackets?: CharacterBracketReadModel[];
  levelupAt?: Date[];
};

async function makeSut(props?: MakeSutPropsType) {
  const { mockCharacterDao } = mockCharacterDaoFactory();

  mockCharacterDao.listSnapshotBrackets.mockResolvedValue(props?.brackets ?? [bracket()]);

  const module = await Test.createTestingModule({
    providers: [SnapshotLinkingService, { provide: CHARACTER_DAO, useValue: mockCharacterDao }],
  }).compile();

  return {
    sut: module.get(SnapshotLinkingService),
    mockCharacterDao,
    mockInput: {
      startedAt: STARTED_AT,
      endedAt: ENDED_AT,
      levelupAt: props?.levelupAt ?? [],
    },
  };
}

describe('SnapshotLinkingService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('link', () => {
    it('should link the snapshots bracketing the capture window', async () => {
      const { sut, mockCharacterDao, mockInput } = await makeSut();

      const result = await sut.link(mockInput);

      expect(mockCharacterDao.listSnapshotBrackets).toHaveBeenCalledTimes(1);
      expect(mockCharacterDao.listSnapshotBrackets).toHaveBeenCalledWith(STARTED_AT, ENDED_AT);
      expect(result.startSnapshotId).toBe(107);
      expect(result.endSnapshotId).toBe(207);
    });

    it('should report a capture homogeneous when the build hash held still', async () => {
      const { sut, mockInput } = await makeSut();

      const result = await sut.link(mockInput);

      expect(result).toEqual(
        expect.objectContaining({
          isHeterogeneous: false,
          reason: null,
          heterogeneousAt: null,
        }),
      );
    });

    it('should flag a build change when the bracketing hashes differ', async () => {
      const { sut, mockInput } = await makeSut({
        brackets: [bracket({ beforeHash: 'a'.repeat(64), afterHash: 'b'.repeat(64) })],
      });

      const result = await sut.link(mockInput);

      expect(result).toEqual(
        expect.objectContaining({
          isHeterogeneous: true,
          reason: HeterogeneityReason.BUILD_CHANGE,
          heterogeneousAt: new Date('2026-01-01T03:00:00.000Z'),
        }),
      );
    });

    it('should flag a levelup with its own instant, ahead of any build comparison', async () => {
      const levelupAt = new Date('2026-01-01T00:47:38.534Z');
      const { sut, mockInput } = await makeSut({
        brackets: [bracket({ beforeHash: 'a'.repeat(64), afterHash: 'b'.repeat(64) })],
        levelupAt: [new Date('2026-01-01T01:35:34.448Z'), levelupAt],
      });

      const result = await sut.link(mockInput);

      // The earliest levelup is when the state stopped being uniform.
      expect(result).toEqual(
        expect.objectContaining({
          isHeterogeneous: true,
          reason: HeterogeneityReason.LEVELUP,
          heterogeneousAt: levelupAt,
        }),
      );
    });

    it('should flag heterogeneity when any one of several characters changed build', async () => {
      const { sut, mockInput } = await makeSut({
        brackets: [
          bracket({ characterId: 7 }),
          bracket({ characterId: 9, beforeHash: 'c'.repeat(64), afterHash: 'd'.repeat(64) }),
        ],
      });

      const result = await sut.link(mockInput);

      expect(result.isHeterogeneous).toBe(true);
      expect(result.reason).toBe(HeterogeneityReason.BUILD_CHANGE);
    });

    it('should link a null start when no snapshot precedes the capture', async () => {
      const { sut, mockInput } = await makeSut({ brackets: [bracket({ omitBefore: true })] });

      const result = await sut.link(mockInput);

      expect(result.startSnapshotId).toBeNull();
      expect(result.endSnapshotId).toBe(207);
      // A missing side cannot prove a change, so the capture stays homogeneous.
      expect(result.isHeterogeneous).toBe(false);
    });

    it('should link both sides null when the character has never been snapshotted', async () => {
      const { sut, mockInput } = await makeSut({
        brackets: [bracket({ omitBefore: true, omitAfter: true })],
      });

      const result = await sut.link(mockInput);

      expect(result.startSnapshotId).toBeNull();
      expect(result.endSnapshotId).toBeNull();
    });

    it('should treat a capture that never closed as a zero-length window', async () => {
      const { sut, mockCharacterDao } = await makeSut();

      await sut.link({ startedAt: STARTED_AT, endedAt: undefined, levelupAt: [] });

      expect(mockCharacterDao.listSnapshotBrackets).toHaveBeenCalledWith(STARTED_AT, STARTED_AT);
    });
  });
});
