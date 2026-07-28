import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { CAPTURE_REPORT_DAO } from '../dao/capture-report.dao';
import { mockCaptureReportDaoFactory } from '../dao/capture-report.dao.mock';
import { DiffCapturesUseCase } from './diff-captures.use-case';

async function makeSut() {
  const { mockCaptureReportDao, mockCaptureReportReadModel } = mockCaptureReportDaoFactory();

  const module = await Test.createTestingModule({
    providers: [
      DiffCapturesUseCase,
      { provide: CAPTURE_REPORT_DAO, useValue: mockCaptureReportDao },
    ],
  }).compile();

  return {
    sut: module.get(DiffCapturesUseCase),
    mockCaptureReportDao,
    mockCaptureReportReadModel,
  };
}

describe('DiffCapturesUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should read both captures through the DAO and diff boss beside trash', async () => {
      const { sut, mockCaptureReportDao } = await makeSut();

      const result = await sut.execute(1, 2);

      expect(mockCaptureReportDao.findReport).toHaveBeenCalledWith(1);
      expect(mockCaptureReportDao.findReport).toHaveBeenCalledWith(2);
      expect(result.segments.map((segment) => segment.segment)).toEqual(['boss', 'trash']);
    });

    it('should name the before capture when it is the missing one', async () => {
      const { sut, mockCaptureReportDao, mockCaptureReportReadModel } = await makeSut();

      mockCaptureReportDao.findReport.mockImplementation(async (id: number) =>
        id === 1 ? undefined : mockCaptureReportReadModel,
      );

      await expect(sut.execute(1, 2)).rejects.toThrow(
        new NotFoundException('No capture with id 1'),
      );
    });

    it('should name the after capture when it is the missing one', async () => {
      const { sut, mockCaptureReportDao, mockCaptureReportReadModel } = await makeSut();

      mockCaptureReportDao.findReport.mockImplementation(async (id: number) =>
        id === 2 ? undefined : mockCaptureReportReadModel,
      );

      await expect(sut.execute(1, 2)).rejects.toThrow(
        new NotFoundException('No capture with id 2'),
      );
    });

    it('should reject a capture diffed against itself before reading anything', async () => {
      const { sut, mockCaptureReportDao } = await makeSut();

      await expect(sut.execute(3, 3)).rejects.toThrow(BadRequestException);

      expect(mockCaptureReportDao.findReport).not.toHaveBeenCalled();
    });

    it('should report both ids it compared', async () => {
      const { sut, mockCaptureReportDao, mockCaptureReportReadModel } = await makeSut();

      // The ids ride on the reports themselves, so the DAO has to answer per id here.
      mockCaptureReportDao.findReport.mockImplementation(async (id: number) => ({
        ...mockCaptureReportReadModel,
        id,
      }));

      const result = await sut.execute(4, 9);

      expect({ beforeId: result.beforeId, afterId: result.afterId }).toEqual({
        beforeId: 4,
        afterId: 9,
      });
    });
  });
});
