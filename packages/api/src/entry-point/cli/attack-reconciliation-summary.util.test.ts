import { mockReconciliationRow } from '../../application/dao/attack-reconciliation.dao.mock';
import { summariseReconciliation } from './attack-reconciliation-summary.util';

describe('summariseReconciliation', () => {
  it('should pool a capture’s waves into one row per character', () => {
    const [summary] = summariseReconciliation([
      mockReconciliationRow({ waveId: 1, ticks: 400, dealt: 700 }),
      mockReconciliationRow({ waveId: 2, ticks: 317, dealt: 675 }),
    ]);

    expect(summary?.ticks).toBe(717);
    expect(summary?.dealt).toBe(1375);
  });

  describe('the source split', () => {
    it('should share every source against the matched total, summing to one', () => {
      const [summary] = summariseReconciliation([
        mockReconciliationRow({
          matchedAmount: 1000,
          matchedAmountBySource: { basic: 400, spell: 500, weaponElement: 100, unattributed: 0 },
        }),
      ]);
      const shares = summary!.sourceShares;

      expect(shares).toEqual({ basic: 0.4, spell: 0.5, weaponElement: 0.1, unattributed: 0 });
      expect(Object.values(shares).reduce((sum, each) => sum + each, 0)).toBeCloseTo(1, 10);
    });

    it('should read a capture recorded before the projectile frames as wholly unattributed', () => {
      const [summary] = summariseReconciliation([
        mockReconciliationRow({
          matchedAmount: 1000,
          matchedAmountBySource: { basic: 0, spell: 0, weaponElement: 0, unattributed: 1000 },
        }),
      ]);

      expect(summary?.sourceShares.unattributed).toBe(1);
      expect(summary?.sourceShares.basic).toBe(0);
    });

    it('should never fold unattributed damage into the basic share', () => {
      const [summary] = summariseReconciliation([
        mockReconciliationRow({
          ticks: 100,
          matchedAmount: 1000,
          matchedAmountBySource: { basic: 250, spell: 250, weaponElement: 0, unattributed: 500 },
        }),
      ]);

      expect(summary?.sourceShares.basic).toBe(0.25);
      expect(summary?.amountPerBasicTick).toBe(2.5);
    });

    it('should report zero shares rather than dividing by nothing when no damage matched', () => {
      const [summary] = summariseReconciliation([
        mockReconciliationRow({
          matchedAmount: 0,
          matchedAmountBySource: { basic: 0, spell: 0, weaponElement: 0, unattributed: 0 },
        }),
      ]);

      expect(summary?.sourceShares).toEqual({
        basic: 0,
        spell: 0,
        weaponElement: 0,
        unattributed: 0,
      });
    });
  });

  describe('damage per attack', () => {
    it('should report the basic-only figure beside the pooled one', () => {
      const [summary] = summariseReconciliation([
        mockReconciliationRow({
          ticks: 1000,
          matchedAmount: 5000,
          matchedAmountBySource: { basic: 1000, spell: 4000, weaponElement: 0, unattributed: 0 },
        }),
      ]);

      expect(summary?.amountPerTick).toBe(5);
      expect(summary?.amountPerBasicTick).toBe(1);
    });

    it('should divide both by the same tick count, which is the swing count', () => {
      const [summary] = summariseReconciliation([
        mockReconciliationRow({
          ticks: 200,
          basicHits: 50,
          matchedAmount: 2000,
          matchedAmountBySource: { basic: 800, spell: 1200, weaponElement: 0, unattributed: 0 },
        }),
      ]);

      // 800 over 200 swings, not over the 50 hits that landed — the empty swings count.
      expect(summary?.amountPerBasicTick).toBe(4);
    });

    it('should report both as null for a character the game reported no attacks for', () => {
      const [summary] = summariseReconciliation([
        mockReconciliationRow({ ticks: 0, matchedAmount: 900 }),
      ]);

      expect(summary?.amountPerTick).toBeNull();
      expect(summary?.amountPerBasicTick).toBeNull();
    });
  });

  describe('what the split must not disturb', () => {
    it('should leave the empty tick share a property of ticks alone', () => {
      const rows = {
        ticks: 700,
        emptyTicks: 70,
        matchedAmount: 1000,
      };
      const [pooled] = summariseReconciliation([
        mockReconciliationRow({
          ...rows,
          matchedAmountBySource: { basic: 1000, spell: 0, weaponElement: 0, unattributed: 0 },
        }),
      ]);
      const [split] = summariseReconciliation([
        mockReconciliationRow({
          ...rows,
          matchedAmountBySource: { basic: 100, spell: 400, weaponElement: 0, unattributed: 500 },
        }),
      ]);

      expect(pooled?.emptyTickShare).toBe(0.1);
      expect(split?.emptyTickShare).toBe(pooled?.emptyTickShare);
    });
  });

  describe('the basic hit cadence', () => {
    it('should weight each group’s median by the basic hits behind it', () => {
      const [summary] = summariseReconciliation([
        mockReconciliationRow({ waveId: 1, basicHits: 300, basicGapMedianMs: 2000 }),
        mockReconciliationRow({ waveId: 2, basicHits: 100, basicGapMedianMs: 1000 }),
      ]);

      expect(summary?.basicGapMedianMs).toBe(1750);
    });

    it('should ignore a group with no period rather than counting it as zero', () => {
      const [summary] = summariseReconciliation([
        mockReconciliationRow({ waveId: 1, basicHits: 300, basicGapMedianMs: 2000 }),
        mockReconciliationRow({ waveId: 2, basicHits: 1, basicGapMedianMs: null }),
      ]);

      expect(summary?.basicGapMedianMs).toBe(2000);
    });

    it('should report no cadence when no group produced one', () => {
      const [summary] = summariseReconciliation([
        mockReconciliationRow({ basicHits: 0, basicGapMedianMs: null }),
      ]);

      expect(summary?.basicGapMedianMs).toBeNull();
    });
  });
});
