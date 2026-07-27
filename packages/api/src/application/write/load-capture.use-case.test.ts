import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import type { Capture } from '../../domain/aggregate/capture.aggregate';
import { Vocation } from '../../domain/value-object/vocation.enum';
import {
  CAPTURE_REPOSITORY,
  type CaptureRepository,
} from '../../domain/repository/capture.repository';
import { mockCaptureRepositoryFactory } from '../../domain/repository/capture.repository.mock';
import { CHARACTER_DAO } from '../dao/character.dao';
import { mockCharacterDaoFactory } from '../dao/character.dao.mock';
import { CAPTURE_STORAGE } from '../storage/capture.storage';
import { mockCaptureLines, mockCaptureStorageFactory } from '../storage/capture.storage.mock';
import {
  mockCombatlogFrame,
  mockJoinedFrame,
  mockLogTextFrame,
  mockLogWaveFrame,
  mockSharedFxFrames,
  mockV1_2_0FxFrames,
  MOCK_CAPTURE_START_MS,
  MOCK_COMBATLOG_ENTRIES,
} from './capture-frame.mock';
import { LoadCaptureUseCase } from './load-capture.use-case';

type MakeSutPropsType = {
  lines?: string[];
};

/** A minimal but structurally real capture: joined, two announced waves, some fx. */
function v1_3_0Lines(): string[] {
  return [
    mockJoinedFrame(),
    mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
    ...mockSharedFxFrames(MOCK_CAPTURE_START_MS + 1_000),
    mockLogTextFrame({ at: MOCK_CAPTURE_START_MS + 13_000 }),
    mockLogWaveFrame({ w: 2, at: MOCK_CAPTURE_START_MS + 14_000 }),
  ];
}

async function makeSut(props?: MakeSutPropsType) {
  const { mockCaptureStorage } = mockCaptureStorageFactory();
  const { mockCaptureRepository } = mockCaptureRepositoryFactory();
  const { mockCharacterDao } = mockCharacterDaoFactory();

  mockCaptureStorage.readLines.mockReturnValue(mockCaptureLines(props?.lines ?? v1_3_0Lines()));

  const module = await Test.createTestingModule({
    providers: [
      LoadCaptureUseCase,
      { provide: CAPTURE_STORAGE, useValue: mockCaptureStorage },
      { provide: CAPTURE_REPOSITORY, useValue: mockCaptureRepository },
      { provide: CHARACTER_DAO, useValue: mockCharacterDao },
    ],
  }).compile();

  return {
    sut: module.get(LoadCaptureUseCase),
    mockCaptureStorage,
    mockCaptureRepository,
    mockCharacterDao,
    mockSourcePath: '/any-inbox/2026-07-25T00-43-35-484Z.ndjson',
  };
}

/** The combat events the use case handed the repository. */
function savedEvents(mockCaptureRepository: jest.Mocked<CaptureRepository>) {
  return mockCaptureRepository.saveCombatEvents.mock.calls[0]?.[1] ?? [];
}

/** The aggregate the use case handed the repository. */
function savedCapture(mockCaptureRepository: jest.Mocked<CaptureRepository>): Capture {
  const [saved] = mockCaptureRepository.save.mock.calls[0] ?? [];

  if (saved === undefined) {
    throw new Error('Expected the use case to have saved a capture, but save was never called');
  }

  return saved;
}

describe('LoadCaptureUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should store the file and persist a capture with one wave per announcement', async () => {
      const { sut, mockCaptureStorage, mockCaptureRepository, mockSourcePath } = await makeSut();
      mockCaptureRepository.save.mockResolvedValue({ captureId: 7, waveCount: 2 });

      const result = await sut.execute(mockSourcePath);

      expect(mockCaptureStorage.store).toHaveBeenCalledTimes(1);
      expect(mockCaptureStorage.store).toHaveBeenCalledWith(mockSourcePath);
      expect(mockCaptureRepository.save).toHaveBeenCalledTimes(1);
      expect(savedCapture(mockCaptureRepository).waves).toHaveLength(2);
      expect(result).toEqual({
        captureId: 7,
        waveCount: 2,
        combatEventCount: 0,
        skippedLines: 0,
        droppedEvents: 0,
        alreadyLoaded: false,
      });
    });

    it('should record the hunt game key from the joined frame', async () => {
      const { sut, mockCaptureRepository, mockSourcePath } = await makeSut();

      await sut.execute(mockSourcePath);

      expect(savedCapture(mockCaptureRepository).huntGameKey).toBe('glooth-cave');
    });

    it('should bound the capture by the first and last frame timestamps', async () => {
      const { sut, mockCaptureRepository, mockSourcePath } = await makeSut();

      await sut.execute(mockSourcePath);

      const capture = savedCapture(mockCaptureRepository);
      expect(capture.startedAt).toEqual(new Date(MOCK_CAPTURE_START_MS));
      expect(capture.endedAt).toEqual(new Date(MOCK_CAPTURE_START_MS + 14_000));
    });

    it('should skip re-loading a file already in the database', async () => {
      const { sut, mockCaptureStorage, mockCaptureRepository, mockSourcePath } = await makeSut();
      mockCaptureRepository.findIdBySha256.mockResolvedValue(42);

      const result = await sut.execute(mockSourcePath);

      expect(result).toEqual({
        captureId: 42,
        waveCount: 0,
        combatEventCount: 0,
        skippedLines: 0,
        droppedEvents: 0,
        alreadyLoaded: true,
      });
      expect(mockCaptureRepository.save).not.toHaveBeenCalled();
      // Short-circuits before spending a pass over 37 MB.
      expect(mockCaptureStorage.readLines).not.toHaveBeenCalled();
    });

    it('should parse a v1.2.0 capture and date it by the dropped fx subtypes', async () => {
      const { sut, mockCaptureRepository, mockSourcePath } = await makeSut({
        lines: [
          mockJoinedFrame(),
          mockLogWaveFrame({ w: 1 }),
          ...mockV1_2_0FxFrames(MOCK_CAPTURE_START_MS + 500),
          ...mockSharedFxFrames(MOCK_CAPTURE_START_MS + 1_000),
        ],
      });

      await sut.execute(mockSourcePath);

      expect(savedCapture(mockCaptureRepository).userscriptVersion).toBe('1.2.0');
    });

    it('should date a capture without the dropped fx subtypes as v1.3.0', async () => {
      const { sut, mockCaptureRepository, mockSourcePath } = await makeSut();

      await sut.execute(mockSourcePath);

      expect(savedCapture(mockCaptureRepository).userscriptVersion).toBe('1.3.0');
    });

    it('should leave the version unknown when the capture carries no fx at all', async () => {
      const { sut, mockCaptureRepository, mockSourcePath } = await makeSut({
        lines: [mockJoinedFrame(), mockLogWaveFrame({ w: 1 })],
      });

      await sut.execute(mockSourcePath);

      expect(savedCapture(mockCaptureRepository).userscriptVersion).toBeUndefined();
    });

    it('should count a truncated trailing line as skipped rather than failing the load', async () => {
      const { sut, mockCaptureRepository, mockSourcePath } = await makeSut({
        lines: [
          mockJoinedFrame(),
          mockLogWaveFrame({ w: 1 }),
          '{"kind":"msg","socket":1,"type":"fx","payl',
        ],
      });

      const result = await sut.execute(mockSourcePath);

      expect(result.skippedLines).toBe(1);
      expect(mockCaptureRepository.save).toHaveBeenCalledTimes(1);
    });

    it('should load a capture that announced no waves rather than failing', async () => {
      const { sut, mockCaptureRepository, mockSourcePath } = await makeSut({
        lines: [mockJoinedFrame(), mockLogTextFrame()],
      });

      await sut.execute(mockSourcePath);

      expect(savedCapture(mockCaptureRepository).waves).toEqual([]);
    });

    it('should resolve each entry to the party character of its vocation', async () => {
      const { sut, mockCaptureRepository, mockSourcePath } = await makeSut({
        lines: [
          mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
          mockCombatlogFrame(
            [MOCK_COMBATLOG_ENTRIES.dealt, MOCK_COMBATLOG_ENTRIES.healOther],
            MOCK_CAPTURE_START_MS + 1_000,
          ),
        ],
      });

      await sut.execute(mockSourcePath);

      // paladin -> 7 (Finório), druid -> 9 (Finéco), per the mock party.
      expect(savedEvents(mockCaptureRepository).map((each) => each.characterId)).toEqual([7, 9]);
    });

    it('should attribute each entry to the wave live at its timestamp', async () => {
      const { sut, mockCaptureRepository, mockSourcePath } = await makeSut({
        lines: [
          mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
          mockCombatlogFrame([MOCK_COMBATLOG_ENTRIES.dealt], MOCK_CAPTURE_START_MS + 1_000),
          mockLogWaveFrame({ w: 2, at: MOCK_CAPTURE_START_MS + 14_000 }),
          mockCombatlogFrame([MOCK_COMBATLOG_ENTRIES.dealt], MOCK_CAPTURE_START_MS + 15_000),
        ],
      });

      await sut.execute(mockSourcePath);

      expect(savedEvents(mockCaptureRepository).map((each) => each.waveIndex)).toEqual([0, 1]);
    });

    it('should drop an entry preceding the first wave announcement rather than attaching it to wave 1', async () => {
      const { sut, mockCaptureRepository, mockSourcePath } = await makeSut({
        lines: [
          mockCombatlogFrame([MOCK_COMBATLOG_ENTRIES.dealt], MOCK_CAPTURE_START_MS - 5_000),
          mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
          mockCombatlogFrame([MOCK_COMBATLOG_ENTRIES.dealt], MOCK_CAPTURE_START_MS + 1_000),
        ],
      });

      const result = await sut.execute(mockSourcePath);

      expect(savedEvents(mockCaptureRepository)).toHaveLength(1);
      expect(result.droppedEvents).toBe(1);
    });

    it('should skip an entry whose vocation has no character instead of throwing', async () => {
      const { sut, mockCaptureRepository, mockCharacterDao, mockSourcePath } = await makeSut({
        lines: [
          mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
          mockCombatlogFrame(
            [MOCK_COMBATLOG_ENTRIES.dealt, MOCK_COMBATLOG_ENTRIES.healOther],
            MOCK_CAPTURE_START_MS + 1_000,
          ),
        ],
      });
      // A party with no druid — the healOther entry can resolve to nobody.
      mockCharacterDao.listPartyMembers.mockResolvedValue([
        { characterId: 7, name: 'Finório', vocation: Vocation.PALADIN },
      ]);

      const result = await sut.execute(mockSourcePath);

      expect(savedEvents(mockCaptureRepository)).toHaveLength(1);
      expect(result.droppedEvents).toBe(1);
      expect(mockCaptureRepository.saveCombatEvents).toHaveBeenCalledTimes(1);
    });

    it('should report the persisted combat event count', async () => {
      const { sut, mockCaptureRepository, mockSourcePath } = await makeSut({
        lines: [
          mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
          mockCombatlogFrame([MOCK_COMBATLOG_ENTRIES.dealt], MOCK_CAPTURE_START_MS + 1_000),
        ],
      });
      mockCaptureRepository.saveCombatEvents.mockResolvedValue(1);

      await expect(sut.execute(mockSourcePath)).resolves.toEqual(
        expect.objectContaining({ combatEventCount: 1, droppedEvents: 0 }),
      );
    });

    it('should reject a file with no readable frames', async () => {
      const { sut, mockCaptureRepository, mockSourcePath } = await makeSut({ lines: ['', '   '] });

      await expect(sut.execute(mockSourcePath)).rejects.toThrow(BadRequestException);

      expect(mockCaptureRepository.save).not.toHaveBeenCalled();
    });
  });
});
