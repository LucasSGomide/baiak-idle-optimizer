import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { CAPTURE_REPORT_DAO } from '../dao/capture-report.dao';
import {
  mockCaptureReportDaoFactory,
  mockEmptySegmentReportFactory,
} from '../dao/capture-report.dao.mock';
import { GetCaptureReportUseCase } from './get-capture-report.use-case';

async function makeSut() {
  const { mockCaptureReportDao, mockCaptureReportReadModel } = mockCaptureReportDaoFactory();

  const module = await Test.createTestingModule({
    providers: [
      GetCaptureReportUseCase,
      { provide: CAPTURE_REPORT_DAO, useValue: mockCaptureReportDao },
    ],
  }).compile();

  return {
    sut: module.get(GetCaptureReportUseCase),
    mockCaptureReportDao,
    mockCaptureReportReadModel,
  };
}

describe('GetCaptureReportUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should delegate to the DAO and return all three segments', async () => {
      const { sut, mockCaptureReportDao } = await makeSut();

      const result = await sut.execute(1);

      expect(mockCaptureReportDao.findReport).toHaveBeenCalledWith(1);
      expect(result.segments.map((segment) => segment.segment)).toEqual(['boss', 'trash', 'all']);
    });

    it('should derive damage share so a segment sums to one', async () => {
      const { sut } = await makeSut();

      const result = await sut.execute(1);
      const shares = result.segments[0]?.characters.map((each) => each.damageShare ?? 0) ?? [];

      expect(shares).toHaveLength(2);
      expect(shares.reduce((total, share) => total + share, 0)).toBeCloseTo(1, 10);
      // 12,929 of 25,195 — the single answer that retires the repo's 34.54 / 34.2 / 34.5 restatings.
      expect(shares[0]).toBeCloseTo(12_929 / (12_929 + 12_266), 10);
    });

    it('should derive crit rate as crits over hits', async () => {
      const { sut } = await makeSut();

      const result = await sut.execute(1);

      expect(result.segments[0]?.characters[0]?.critRate).toBeCloseTo(60 / 1894, 10);
    });

    it('should derive heal share, so a heal-focused build is comparable to a damage one', async () => {
      const { sut } = await makeSut();

      const result = await sut.execute(1);
      const [paladin, druid] = result.segments[0]?.characters ?? [];

      expect(paladin?.healShare).toBeCloseTo(36 / 860, 10);
      expect(druid?.healShare).toBeCloseTo(824 / 860, 10);
    });

    it('should derive per-hour yields from the segment duration, not from wall-clock', async () => {
      const { sut } = await makeSut();

      const result = await sut.execute(1);
      const boss = result.segments[0];
      const trash = result.segments[1];

      expect(boss?.xpPerHour).toBeCloseTo(2_280_000 / (1_180_000 / 3_600_000), 5);
      // Same yields over a longer span — the two rates must differ or the split bought nothing.
      expect(trash?.xpPerHour).not.toBeCloseTo(boss?.xpPerHour ?? 0, 5);
      expect(boss?.goldPerHour).toBeCloseTo(127_000 / (1_180_000 / 3_600_000), 5);
    });

    it('should return null rather than zero for every ratio with a zero denominator', async () => {
      const { mockCaptureReportDao } = mockCaptureReportDaoFactory();
      const { mockCaptureReportReadModel } = mockEmptySegmentReportFactory();
      mockCaptureReportDao.findReport.mockResolvedValue(mockCaptureReportReadModel);

      const module = await Test.createTestingModule({
        providers: [
          GetCaptureReportUseCase,
          { provide: CAPTURE_REPORT_DAO, useValue: mockCaptureReportDao },
        ],
      }).compile();

      const result = await module.get(GetCaptureReportUseCase).execute(1);
      const segment = result.segments[0];
      const character = segment?.characters[0];

      // A character who never swung has an *unknown* crit rate, not a 0% one.
      expect(character?.critRate).toBeNull();
      expect(character?.damageShare).toBeNull();
      expect(character?.healShare).toBeNull();
      expect(segment?.xpPerHour).toBeNull();
      expect(segment?.goldPerHour).toBeNull();
    });

    it('should flag the crit rate as disputed while leaving the measured value untouched', async () => {
      const { sut } = await makeSut();

      const result = await sut.execute(1);

      expect(result.critRateIsDisputed).toBe(true);
      expect(result.segments[0]?.characters[0]?.crits).toBe(60);
      expect(result.segments[0]?.characters[0]?.critRate).toBeCloseTo(60 / 1894, 10);
    });

    it('should throw NotFound when no capture carries the id', async () => {
      const { sut, mockCaptureReportDao } = await makeSut();
      mockCaptureReportDao.findReport.mockResolvedValue(undefined);

      await expect(sut.execute(404)).rejects.toThrow(NotFoundException);
    });
  });
});
