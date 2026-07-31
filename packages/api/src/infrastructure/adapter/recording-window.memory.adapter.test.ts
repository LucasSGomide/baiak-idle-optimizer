import { BadRequestException, ConflictException, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { CAPTURE_PORT } from '../../application/port/capture.port';
import { mockCapturePortFactory } from '../../application/port/capture.port.mock';
import { LoadCaptureUseCase } from '../../application/write/load-capture.use-case';
import { SnapshotCharactersUseCase } from '../../application/write/snapshot-characters.use-case';
import { DATABASE, type AppDatabase } from '../../config/modules/database.module';
import { InMemoryRecordingWindowAdapter } from './recording-window.memory.adapter';

async function makeSut() {
  const { mockCapturePort } = mockCapturePortFactory();
  const calls: string[] = [];
  const mockLoadCaptureUseCase = {
    execute: jest.fn(() => {
      calls.push('load');
      return Promise.resolve({});
    }),
  };
  const mockSnapshotCharactersUseCase = {
    execute: jest.fn(async () => {
      calls.push('snapshot');
      return await Promise.resolve({ seen: 1, inserted: 1, deduplicated: 0 });
    }),
  };
  // `withTransaction` opens one only when no ambient transaction exists, which is this path — the
  // stub runs the work and nothing else, so what the adapter does with a failure stays observable.
  const mockDb = {
    transaction: jest.fn(async (work: (tx: unknown) => Promise<unknown>) => await work({})),
  } as unknown as AppDatabase;

  const module = await Test.createTestingModule({
    providers: [
      InMemoryRecordingWindowAdapter,
      { provide: CAPTURE_PORT, useValue: mockCapturePort },
      { provide: LoadCaptureUseCase, useValue: mockLoadCaptureUseCase },
      { provide: SnapshotCharactersUseCase, useValue: mockSnapshotCharactersUseCase },
      { provide: DATABASE, useValue: mockDb },
    ],
  }).compile();

  return {
    sut: module.get(InMemoryRecordingWindowAdapter),
    calls,
    mockLoadCaptureUseCase,
    mockSnapshotCharactersUseCase,
  };
}

describe('InMemoryRecordingWindowAdapter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('close', () => {
    /**
     * A capture that resolves no hunt is refused by the loader. The stop route has to answer with
     * that refusal — swallowing it would report a window as recorded when nothing was stored.
     */
    it('should surface a load rejection rather than reporting the window as closed', async () => {
      const { sut, mockLoadCaptureUseCase } = await makeSut();
      mockLoadCaptureUseCase.execute.mockRejectedValue(
        new BadRequestException('Capture names no hunt'),
      );
      sut.open(60);

      await expect(sut.close()).rejects.toThrow(BadRequestException);
    });

    /** The window is claimed before anything is awaited, so a failed load still ends it. */
    it('should end the window even when the load was rejected', async () => {
      const { sut, mockLoadCaptureUseCase } = await makeSut();
      mockLoadCaptureUseCase.execute.mockRejectedValue(new BadRequestException('any-reason'));
      sut.open(60);

      await expect(sut.close()).rejects.toThrow(BadRequestException);

      expect(sut.current()).toBeUndefined();
      await expect(sut.close()).rejects.toThrow(ConflictException);
    });

    /**
     * The end-side snapshot has to exist before the loader time-brackets the window, or there is
     * nothing for `end_snapshot_id` to resolve to.
     */
    it('should snapshot the party before it loads what the window recorded', async () => {
      const { sut, calls, mockSnapshotCharactersUseCase } = await makeSut();
      sut.open(60);

      await sut.close();

      expect(mockSnapshotCharactersUseCase.execute).toHaveBeenCalledTimes(1);
      expect(calls).toEqual(['snapshot', 'load']);
    });

    /**
     * The frames are already content-addressed on disk by the time this runs. Losing a whole hunt
     * to one failed `characters.list` read is worse than a capture with no end link, so the stop
     * side swallows what the start side rejects on.
     */
    it('should still load the capture when the closing snapshot throws', async () => {
      const { sut, mockLoadCaptureUseCase, mockSnapshotCharactersUseCase } = await makeSut();
      mockSnapshotCharactersUseCase.execute.mockRejectedValue(
        new BadRequestException('characters.list unreachable'),
      );
      const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
      sut.open(60);

      await expect(sut.close()).resolves.toMatchObject({ uuid: expect.any(String) });

      expect(mockLoadCaptureUseCase.execute).toHaveBeenCalledTimes(1);
      expect(logged).toHaveBeenCalledWith(
        'Failed to snapshot the party as the recording closed',
        expect.objectContaining({ error: expect.any(BadRequestException) }),
      );

      logged.mockRestore();
    });
  });

  describe('the expiry deadline', () => {
    /**
     * A deadline-closed run is exactly the one the operator walked away from, so it is the run that
     * most needs its end recorded. Both ways a window ends go through `close()`, which is what
     * makes the expiry path snapshot without a second hook to keep in step.
     */
    it('should snapshot the party when the deadline closes the window', async () => {
      jest.useFakeTimers();

      try {
        const { sut, calls, mockSnapshotCharactersUseCase } = await makeSut();
        sut.open(60);

        jest.advanceTimersByTime(60_000);
        // The timer's callback is async; let its microtasks drain before asserting.
        await jest.runAllTimersAsync();

        expect(mockSnapshotCharactersUseCase.execute).toHaveBeenCalledTimes(1);
        expect(calls).toEqual(['snapshot', 'load']);
        expect(sut.current()).toBeUndefined();
      } finally {
        jest.useRealTimers();
      }
    });
  });
});
