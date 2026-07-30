import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { CAPTURE_PORT } from '../../application/port/capture.port';
import { mockCapturePortFactory } from '../../application/port/capture.port.mock';
import { LoadCaptureUseCase } from '../../application/write/load-capture.use-case';
import { DATABASE, type AppDatabase } from '../../config/modules/database.module';
import { InMemoryRecordingWindowAdapter } from './recording-window.memory.adapter';

async function makeSut() {
  const { mockCapturePort } = mockCapturePortFactory();
  const mockLoadCaptureUseCase = { execute: jest.fn() };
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
      { provide: DATABASE, useValue: mockDb },
    ],
  }).compile();

  return { sut: module.get(InMemoryRecordingWindowAdapter), mockLoadCaptureUseCase };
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
  });
});
