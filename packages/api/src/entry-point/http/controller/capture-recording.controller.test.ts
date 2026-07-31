import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { GetRecordingStatusUseCase } from '../../../application/read/get-recording-status.use-case';
import { AppendRecordingFramesUseCase } from '../../../application/write/append-recording-frames.use-case';
import { SnapshotCharactersUseCase } from '../../../application/write/snapshot-characters.use-case';
import { StartRecordingUseCase } from '../../../application/write/start-recording.use-case';
import { StopRecordingUseCase } from '../../../application/write/stop-recording.use-case';
import { CaptureRecordingController } from './capture-recording.controller';

async function makeSut() {
  const calls: string[] = [];
  const mockSnapshotCharactersUseCase = {
    execute: jest.fn(async () => {
      calls.push('snapshot');
      return await Promise.resolve({ seen: 1, inserted: 1, deduplicated: 0 });
    }),
  };
  const mockStartRecordingUseCase = {
    execute: jest.fn(() => {
      calls.push('open');
      return {
        uuid: 'any-uuid',
        startedAt: new Date('2026-07-31T10:00:00.000Z'),
        expiresAt: new Date('2026-07-31T10:10:00.000Z'),
      };
    }),
  };

  const module = await Test.createTestingModule({
    controllers: [CaptureRecordingController],
    providers: [
      { provide: StartRecordingUseCase, useValue: mockStartRecordingUseCase },
      { provide: StopRecordingUseCase, useValue: { execute: jest.fn() } },
      { provide: AppendRecordingFramesUseCase, useValue: { execute: jest.fn() } },
      { provide: GetRecordingStatusUseCase, useValue: { execute: jest.fn() } },
      { provide: SnapshotCharactersUseCase, useValue: mockSnapshotCharactersUseCase },
    ],
  }).compile();

  return {
    sut: module.get(CaptureRecordingController),
    calls,
    mockSnapshotCharactersUseCase,
    mockStartRecordingUseCase,
  };
}

describe('CaptureRecordingController', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('start', () => {
    /**
     * Ordering is the whole correctness question: the snapshot's `captured_at` has to land on the
     * earlier side of every frame the window will hold, or the loader's time-bracketing finds
     * nothing to link as the run's start.
     */
    it('should snapshot the party before it opens the window', async () => {
      const { sut, calls, mockSnapshotCharactersUseCase } = await makeSut();

      await sut.start({ durationSeconds: 60 });

      expect(mockSnapshotCharactersUseCase.execute).toHaveBeenCalledTimes(1);
      expect(calls).toEqual(['snapshot', 'open']);
    });

    it('should open no window and surface the failure when the snapshot throws', async () => {
      const { sut, mockSnapshotCharactersUseCase, mockStartRecordingUseCase } = await makeSut();
      mockSnapshotCharactersUseCase.execute.mockRejectedValue(
        new UnauthorizedException('Baiak token expired'),
      );

      // Rejecting the start is the point: the operator retries rather than recording a run with
      // nothing on its start side, which is the failure roadmap 34 exists to fix.
      await expect(sut.start({})).rejects.toThrow(UnauthorizedException);
      expect(mockStartRecordingUseCase.execute).not.toHaveBeenCalled();
    });
  });

  /**
   * Composing the two is the entry point's job. Asserted on the source rather than on behaviour
   * because the thing being forbidden is an import, and a use case reaching for another one still
   * behaves correctly right up until the module graph it created becomes unpickable apart.
   */
  it('should keep StartRecordingUseCase free of SnapshotCharactersUseCase (gotcha #4)', async () => {
    const source = await readFile(
      join(__dirname, '../../../application/write/start-recording.use-case.ts'),
      'utf8',
    );

    expect(source).not.toContain('snapshot-characters.use-case');
  });
});
