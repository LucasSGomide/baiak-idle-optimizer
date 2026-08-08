import { Test } from '@nestjs/testing';

import { BossRunDisqualification } from '../../domain/value-object/boss-run-disqualification.enum';
import { CombatEventKind } from '../../domain/value-object/combat-event-kind.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { ATTACK_RECONCILIATION_DAO } from '../dao/attack-reconciliation.dao';
import {
  mockAttackReconciliationDaoFactory,
  mockReconciliationRow,
} from '../dao/attack-reconciliation.dao.mock';
import { SEGMENT_DAMAGE_DAO } from '../dao/segment-damage.dao';
import type { SegmentDamageReadModel } from '../dao/segment-damage.dao';
import {
  mockGroup,
  mockSegmentDamageDaoFactory,
  mockSegmentDamageReadModelFactory,
} from '../dao/segment-damage.dao.mock';
import { QualifyBossRunsUseCase } from './qualify-boss-runs.use-case';

const STARTED_AT = new Date('2026-08-06T18:12:00.000Z');
const ENDED_AT = new Date('2026-08-06T18:21:59.000Z');

/** A ten-minute boss pull the knight held for 92% of the incoming damage. */
function bossRun(captureId: number, overrides?: Partial<SegmentDamageReadModel>) {
  const { mockSegmentDamageReadModel } = mockSegmentDamageReadModelFactory({
    window: { captureId, startedAt: STARTED_AT, endedAt: ENDED_AT, heterogeneousAt: null },
    groups: [
      mockGroup({ kind: CombatEventKind.DEALT, amount: 400_000, events: 1_375 }),
      // A `taken` group the way the database actually holds one: events counted, every amount
      // absent. 92 hits of 100 is the share, and no amount is involved in it.
      mockGroup({
        characterId: 2,
        characterName: 'Finórk',
        vocation: Vocation.KNIGHT,
        kind: CombatEventKind.TAKEN,
        amount: 0,
        events: 92,
        measured: 0,
      }),
      mockGroup({ kind: CombatEventKind.TAKEN, amount: 0, events: 8, measured: 0 }),
    ],
    ...overrides,
  });

  return mockSegmentDamageReadModel;
}

async function makeSut() {
  const { mockSegmentDamageDao } = mockSegmentDamageDaoFactory();
  const { mockAttackReconciliationDao } = mockAttackReconciliationDaoFactory();

  mockSegmentDamageDao.findSegmentDamage.mockImplementation((captureId: number) =>
    Promise.resolve(bossRun(captureId)),
  );

  const module = await Test.createTestingModule({
    providers: [
      QualifyBossRunsUseCase,
      { provide: SEGMENT_DAMAGE_DAO, useValue: mockSegmentDamageDao },
      { provide: ATTACK_RECONCILIATION_DAO, useValue: mockAttackReconciliationDao },
    ],
  }).compile();

  return {
    sut: module.get(QualifyBossRunsUseCase),
    mockSegmentDamageDao,
    mockAttackReconciliationDao,
  };
}

describe('QualifyBossRunsUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should report one verdict per capture, in id order', async () => {
      const { sut } = await makeSut();

      const result = await sut.execute([70, 68, 69]);

      expect(result.map((each) => each.captureId)).toEqual([68, 69, 70]);
      expect(result.every((each) => each.isQualified)).toBe(true);
    });

    it('should keep a disqualified run in the report rather than dropping it', async () => {
      const { sut, mockSegmentDamageDao } = await makeSut();
      mockSegmentDamageDao.findSegmentDamage.mockImplementation((captureId: number) =>
        Promise.resolve(
          captureId === 69
            ? bossRun(captureId, {
                window: {
                  captureId,
                  startedAt: STARTED_AT,
                  endedAt: new Date(STARTED_AT.getTime() + 30_000),
                  heterogeneousAt: null,
                },
              })
            : bossRun(captureId),
        ),
      );

      const result = await sut.execute([68, 69]);

      expect(result).toHaveLength(2);
      expect(result[1]!.reasons).toEqual([BossRunDisqualification.SHORT_SEGMENT]);
    });

    it('should skip a capture id no capture carries rather than throwing', async () => {
      const { sut, mockSegmentDamageDao } = await makeSut();
      mockSegmentDamageDao.findSegmentDamage.mockImplementation((captureId: number) =>
        Promise.resolve(captureId === 404 ? undefined : bossRun(captureId)),
      );

      const result = await sut.execute([68, 404]);

      expect(result.map((each) => each.captureId)).toEqual([68]);
    });

    it('should read neither DAO when asked about nothing', async () => {
      const { sut, mockSegmentDamageDao, mockAttackReconciliationDao } = await makeSut();

      await expect(sut.execute([])).resolves.toEqual([]);
      expect(mockSegmentDamageDao.findSegmentDamage).not.toHaveBeenCalled();
      expect(mockAttackReconciliationDao.listReconciliation).not.toHaveBeenCalled();
    });

    it('should measure the tanking share from the knight against the whole party', async () => {
      const { sut } = await makeSut();

      const [result] = await sut.execute([68]);

      expect(result!.tankingShare).toBe(0.92);
    });

    /**
     * Every `taken` event in the database carries a null `amount` — 331 of them and zero measured
     * on capture 68, and the same on every hunt capture. A share taken from amounts is zero over
     * zero for every run ever recorded, which reads as "unjudgeable" rather than as a bug.
     */
    it('should measure it from hit counts, which is the only thing a taken event records', async () => {
      const { sut, mockSegmentDamageDao } = await makeSut();
      mockSegmentDamageDao.findSegmentDamage.mockResolvedValue(
        bossRun(68, {
          groups: [
            mockGroup({
              vocation: Vocation.KNIGHT,
              kind: CombatEventKind.TAKEN,
              amount: 0,
              events: 90,
              measured: 0,
            }),
            mockGroup({
              vocation: Vocation.DRUID,
              kind: CombatEventKind.TAKEN,
              amount: 0,
              events: 10,
              measured: 0,
            }),
          ],
        }),
      );

      const [result] = await sut.execute([68]);

      expect(result!.tankingShare).toBe(0.9);
    });

    it('should pool ticks and hits across the capture, not per wave', async () => {
      const { sut, mockAttackReconciliationDao } = await makeSut();
      mockAttackReconciliationDao.listReconciliation.mockResolvedValue([
        mockReconciliationRow({ waveId: 900, ticks: 400, emptyTicks: 4, dealt: 700 }),
        mockReconciliationRow({ waveId: 901, ticks: 317, emptyTicks: 3, dealt: 675 }),
        mockReconciliationRow({ captureId: 69, ticks: 999, emptyTicks: 999, dealt: 999 }),
      ]);

      const [result] = await sut.execute([68]);

      expect(result!.ticks).toBe(717);
      expect(result!.dealtEvents).toBe(1_375);
      expect(result!.emptyTickShare).toBeCloseTo(7 / 717, 6);
    });
  });
});
