import { IntegrationTestSetup } from '../../config/database/integration-test.setup';
import { MarginalLadder } from '../../domain/value-object/marginal-ladder.vo';
import { PlannerObjective } from '../../domain/value-object/planner-objective.enum';
import { StatCalibrationSet } from '../../domain/value-object/stat-calibration.vo';
import {
  TalentAllocation,
  type TalentRanksType,
} from '../../domain/value-object/talent-allocation.vo';
import { TalentNodeKind } from '../../domain/value-object/talent-node-kind.enum';
import { mockTargetContextProps } from '../../domain/value-object/target-context.mock';
import { TargetContext } from '../../domain/value-object/target-context.vo';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { DrizzleStatCalibrationDao } from '../../infrastructure/dao/stat-calibration.drizzle.dao';
import { DrizzleStatReferenceDao } from '../../infrastructure/dao/stat-reference.drizzle.dao';
import { DrizzleTalentTreeDao } from '../../infrastructure/dao/talent-tree.drizzle.dao';
import { toStatCalibrationSet } from './stat-calibration.mapper';
import { toTalentTree } from './talent-tree.mapper';

/**
 * The calibration against the real seeded Paladin tree, rather than a fixture.
 *
 * Roadmap 32 states that under the hand-written weights a greedy walk buys its first notable —
 * Positional Tactics — at level 371, while `docs/knowledge-base/builds/rp-183-divine-hybrid-spear-shield.md:95` puts
 * Double Shot at ~300. This suite reproduces that walk, and records what the measured weights do to
 * it. The weights are an input to nothing here; this is a check, and it found something.
 */

type WalkResultType =
  | { outcome: 'notable'; nodeGameKey: string; spent: number }
  | { outcome: 'stalled'; spent: number; remaining: string[] };

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  return {
    harness,
    db: harness.db,
    talentTreeDao: new DrizzleTalentTreeDao(harness.db),
    statReferenceDao: new DrizzleStatReferenceDao(harness.db),
    statCalibrationDao: new DrizzleStatCalibrationDao(harness.db),
  };
}

/**
 * Spends points one at a time, always taking the best-scored legal next rank, until it buys a
 * notable or runs out of anything worth buying. Deliberately naive: it is the simplest thing that
 * could be called a greedy allocator, which is what makes what it hits below worth knowing.
 */
async function greedyWalk(
  sut: Awaited<ReturnType<typeof makeSut>>,
  calibrations: StatCalibrationSet,
): Promise<WalkResultType> {
  const rows = await sut.talentTreeDao.listNodes(Vocation.PALADIN);
  const tree = toTalentTree(Vocation.PALADIN, rows);
  const effects = await sut.statReferenceDao.findTalentEffects(rows.map((node) => node.gameKey));
  const context = TargetContext.create(mockTargetContextProps());

  const ranks: Record<string, number> = {};
  let spent = 0;

  // Far more steps than the whole tree costs, so stopping early means the ranking stalled rather
  // than that the walk was cut short.
  for (let step = 0; step < 4000; step += 1) {
    const ladder = MarginalLadder.forAllocation({
      tree,
      allocation: TalentAllocation.create(ranks as TalentRanksType),
      effects,
      objective: PlannerObjective.DPS,
      context,
      budgetRemaining: Number.MAX_SAFE_INTEGER,
      vocation: Vocation.PALADIN,
      calibrations,
    });

    const best = ladder.entries.find((entry) => entry.scorePerPoint !== undefined);

    if (best === undefined) {
      return {
        outcome: 'stalled',
        spent,
        remaining: ladder.entries.map((entry) => entry.nodeGameKey),
      };
    }

    ranks[best.nodeGameKey] = best.nextRank;
    spent += best.pointCost;

    if (tree.findNode(best.nodeGameKey)?.kind === TalentNodeKind.NOTABLE) {
      return { outcome: 'notable', nodeGameKey: best.nodeGameKey, spent };
    }
  }

  return { outcome: 'stalled', spent, remaining: [] };
}

describe('the calibration against the real Paladin tree', () => {
  beforeAll(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
    await harness.seedStaticData();
  }, 300_000);

  afterAll(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  it('should reproduce the hand-written weights reaching Positional Tactics first, and late', async () => {
    const sut = await makeSut();

    const result = await greedyWalk(sut, StatCalibrationSet.empty());

    // The finding roadmap 32 was opened to explain: the same notable it names, at a level no real
    // build waits for. Budget equals level, so 341 points is level 341 — the roadmap says 371, and
    // the gap is this walk's tie-breaking, not a different result.
    expect(result.outcome).toBe('notable');
    expect(result).toMatchObject({ nodeGameKey: 'p_positional' });
    expect(result.spent).toBeGreaterThan(300);
  }, 300_000);

  /**
   * **The calibration severs the greedy frontier, and that is a real result rather than a defect.**
   *
   * Rapid Fire is a gateway: the tier above it is unreachable without at least one rank. The flat
   * table scores `attackSpeedPct` at 1, so a greedy walk buys through it by accident. The measured
   * weight is **zero** — 12.8% more attacks and no more damage — so a walk ranking purely on DPS
   * now stops dead with only Faith (`manaPct`), Rapid Fire (`attackSpeedPct`) and Vitality
   * (`hpPct`) left, none of which a DPS objective values.
   *
   * **Gap A is now closed, and the stall survived it.** This assertion was written expecting to
   * fail the day `attackSpeedPct` was explained — the premise being that the zero was an artefact
   * of missing reporting and a real weight would lift the walk through the gateway. Roadmap 38
   * task 01 measured the opposite: the attacks are recorded, ticks are one per attack, and damage
   * per attack falls 12.2% as the rate rises 12.8% because the party's output is bound by what is
   * alive to hit. The zero is the answer, not a placeholder, so the weight stayed 0 and the walk
   * still stops here.
   *
   * That moves the whole consequence onto **roadmap 33's allocator**: a node worth nothing on its
   * own but required to reach what is worth something needs lookahead or a path cost, and no
   * further measurement will remove the need. The test keeps asserting the stall — now as a
   * permanent property of a greedy walk over a calibrated tree rather than as a notification
   * waiting to fire.
   */
  it('should stall on a zero-weighted gateway node instead of buying through it', async () => {
    const sut = await makeSut();
    const calibrations = toStatCalibrationSet(await sut.statCalibrationDao.listCalibrations());

    expect(calibrations.isEmpty).toBe(false);

    const result = await greedyWalk(sut, calibrations);

    expect(result.outcome).toBe('stalled');
    expect(result).toMatchObject({ remaining: expect.arrayContaining(['p_rapid']) });
    // It gets much further per point than the flat walk before stopping — the ranking is not worse,
    // it is refusing to pay for something it measured as worthless.
    expect(result.spent).toBeLessThan(300);
  }, 300_000);

  it('should price the paladin tree without ever reaching for the knight’s Battle Tactics weight', async () => {
    const sut = await makeSut();
    const calibrations = toStatCalibrationSet(await sut.statCalibrationDao.listCalibrations());

    // Same stat, same objective, opposite answers — the reason the table is keyed on vocation.
    expect(
      calibrations.find('special_tactics', PlannerObjective.DPS, Vocation.PALADIN)?.weight,
    ).toBe(-0.09);
    expect(
      calibrations.find('special_tactics', PlannerObjective.DPS, Vocation.KNIGHT)?.weight,
    ).toBe(0.56);
  });
});
