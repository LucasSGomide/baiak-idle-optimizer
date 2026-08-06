import { IntegrationTestSetup } from '../../config/database/integration-test.setup';
import { FilterPreset } from '../../domain/value-object/filter-preset.vo';
import { NodeAffordability } from '../../domain/value-object/node-affordability.enum';
import { PlannerObjective } from '../../domain/value-object/planner-objective.enum';
import { TalentAllocation } from '../../domain/value-object/talent-allocation.vo';
import { mockTargetContextProps } from '../../domain/value-object/target-context.mock';
import { TargetContext } from '../../domain/value-object/target-context.vo';
import { SpecialUnratedReason } from '../../domain/value-object/special-unrated-reason.enum';
import { TreeScore } from '../../domain/value-object/tree-score.vo';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { DrizzleStatCalibrationDao } from '../../infrastructure/dao/stat-calibration.drizzle.dao';
import { DrizzleStatReferenceDao } from '../../infrastructure/dao/stat-reference.drizzle.dao';
import { DrizzleTalentTreeDao } from '../../infrastructure/dao/talent-tree.drizzle.dao';
import { toStatCalibrationSet } from './stat-calibration.mapper';
import { toTalentTree } from './talent-tree.mapper';

/**
 * Path cost against the **real seeded Paladin tree** under the **measured** weights.
 *
 * `stat-calibration-sanity.integration.test.ts` records the problem this exists to solve:
 * `attackSpeedPct` measured **0**, Rapid Fire is a gateway the tier above depends on, and a greedy
 * walk ranking purely on score stalls dead there. The hand-written table only bought through it by
 * scoring the stat 1 without evidence.
 *
 * This suite asserts the other half of that story — that a path-cost ranking gets past the gateway
 * **without** pretending the gateway is worth anything.
 */
async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  return {
    harness,
    talentTreeDao: new DrizzleTalentTreeDao(harness.db),
    statReferenceDao: new DrizzleStatReferenceDao(harness.db),
    statCalibrationDao: new DrizzleStatCalibrationDao(harness.db),
  };
}

async function scoreRealPaladinTree(
  sut: Awaited<ReturnType<typeof makeSut>>,
  options: { ranks?: Record<string, number>; budgetRemaining?: number } = {},
) {
  const rows = await sut.talentTreeDao.listNodes(Vocation.PALADIN);
  const tree = toTalentTree(Vocation.PALADIN, rows);
  const effects = await sut.statReferenceDao.findTalentEffects(rows.map((node) => node.gameKey));
  const calibrations = toStatCalibrationSet(await sut.statCalibrationDao.listCalibrations());

  const preset = FilterPreset.create({
    key: 'paladin_physical',
    vocation: Vocation.PALADIN,
    name: 'Physical damage',
    description: 'Bolt and spear output rather than holy',
    objective: PlannerObjective.DPS,
    emphasis: { dmg_physical: 1, atkPct: 1, attackSpeedPct: 0.6, critChance: 0.4 },
  });

  return {
    calibrations,
    score: TreeScore.forAllocation({
      tree,
      allocation: TalentAllocation.create(options.ranks ?? {}),
      effects,
      preset,
      context: TargetContext.create(mockTargetContextProps()),
      budgetRemaining: options.budgetRemaining ?? 300,
      weighting: { calibrations, vocation: Vocation.PALADIN },
    }),
  };
}

describe('path cost against the real Paladin tree', () => {
  beforeAll(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
    await harness.seedStaticData();
  }, 300_000);

  afterAll(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  it('should score every node of the seeded tree, not only the legal next points', async () => {
    const sut = await makeSut();
    const { score } = await scoreRealPaladinTree(sut);

    // The ladder would show a handful of open roots. This shows the whole tree.
    expect(score.nodes.length).toBeGreaterThan(20);
    expect(
      score.nodes.filter((node) => node.affordability === NodeAffordability.LOCKED).length,
    ).toBeGreaterThan(0);
  }, 300_000);

  it('should leave the zero-weighted gateway node unrated rather than inventing a value for it', async () => {
    const sut = await makeSut();
    const { calibrations, score } = await scoreRealPaladinTree(sut);

    expect(calibrations.find('attackSpeedPct', PlannerObjective.DPS)?.weight).toBe(0);
    // Rapid Fire buys 12.8% more attacks and no measured damage. It is worth nothing on its own,
    // and this must keep saying so.
    expect(score.findNode('p_rapid')?.statScore).toBeUndefined();
  }, 300_000);

  it('should still reach the tier above the gateway, which greedy cannot', async () => {
    const sut = await makeSut();
    const { score } = await scoreRealPaladinTree(sut);

    // `p_piercing` (`dmg_physical`) is gated behind `p_rapid` alone. A per-node ranking stalls with
    // Rapid Fire as one of the only legal points and nothing worth buying; path cost prices the
    // whole route and keeps what it leads to on the board.
    const piercing = score.findNode('p_piercing');

    expect(piercing?.statScore).toBeGreaterThan(0);
    expect(piercing?.unlockCost).toBeGreaterThan(0);
    expect(Number.isFinite(piercing?.pathCost ?? Infinity)).toBe(true);
  }, 300_000);

  it('should still price the route to a node this filter happens not to want', async () => {
    const sut = await makeSut();
    const { score } = await scoreRealPaladinTree(sut);

    // `p_power` is `critDmg`, which the physical filter does not ask for — so it is **unrated**,
    // not scored at nothing. The path to it is computed all the same, which is what lets another
    // filter colour it without a different code path.
    const power = score.findNode('p_power');

    expect(power?.statScore).toBeUndefined();
    expect(power?.unlockCost).toBeGreaterThan(0);
    expect(Number.isFinite(power?.pathCost ?? Infinity)).toBe(true);
  }, 300_000);

  it('should charge the gateway’s own rank into the path of what it unlocks', async () => {
    const sut = await makeSut();
    const { score } = await scoreRealPaladinTree(sut);

    const piercing = score.findNode('p_piercing');
    const rapid = score.findNode('p_rapid');

    // One rank of Rapid Fire, plus whatever opens Rapid Fire itself — never its full 55.
    expect(piercing?.unlockCost).toBeGreaterThanOrEqual(rapid?.pointCost ?? 0);
    expect(piercing?.unlockCost).toBeLessThan(10);
  }, 300_000);

  it('should stop charging the unlock once the gateway is actually held', async () => {
    const sut = await makeSut();
    const { score } = await scoreRealPaladinTree(sut, {
      ranks: { p_might: 1, p_aim: 1, p_rapid: 1 },
    });

    const piercing = score.findNode('p_piercing');

    expect(piercing?.unlockCost).toBe(0);
    expect(piercing?.affordability).toBe(NodeAffordability.AFFORDABLE);
  }, 300_000);

  it('should resolve every special-carrying node to a blue score or an explicit reason', async () => {
    const sut = await makeSut();
    const harness = sut.harness;

    // Across all five real trees, under a filter that asks for every special there is — so nothing
    // can hide behind "the filter did not want it".
    for (const vocation of Object.values(Vocation)) {
      const rows = await sut.talentTreeDao.listNodes(vocation);
      const tree = toTalentTree(vocation, rows);
      const effects = await sut.statReferenceDao.findTalentEffects(
        rows.map((node) => node.gameKey),
      );

      const specialKeys = [
        ...new Set(
          effects.map((effect) => effect.effectKey).filter((key) => key.startsWith('special_')),
        ),
      ];

      if (specialKeys.length === 0) continue;

      const score = TreeScore.forAllocation({
        tree,
        allocation: TalentAllocation.create({}),
        effects,
        preset: FilterPreset.create({
          key: 'everything',
          vocation,
          name: 'Everything',
          description: 'Asks for every special the tree carries',
          objective: PlannerObjective.DPS,
          emphasis: Object.fromEntries(specialKeys.map((key) => [key, 1])),
        }),
        context: TargetContext.create(mockTargetContextProps({ monsterCount: 4 })),
        budgetRemaining: 300,
        weighting: { vocation },
      });

      const carriers = new Set(
        effects
          .filter((effect) => effect.effectKey.startsWith('special_'))
          .map((effect) => effect.nodeGameKey),
      );

      for (const gameKey of carriers) {
        const node = score.findNode(gameKey);

        expect(node).toBeDefined();
        // Either a number, or a stated reason there is none. Never a silent nothing.
        const resolved =
          node?.specialScore !== undefined || node?.specialUnratedReason !== undefined;

        expect({ vocation, gameKey, resolved }).toEqual({ vocation, gameKey, resolved: true });
      }
    }

    expect(harness).toBeDefined();
  }, 300_000);

  it('should never rate Battle Tactics, however hard a filter asks for it', async () => {
    const sut = await makeSut();
    const rows = await sut.talentTreeDao.listNodes(Vocation.KNIGHT);
    const tree = toTalentTree(Vocation.KNIGHT, rows);
    const effects = await sut.statReferenceDao.findTalentEffects(rows.map((node) => node.gameKey));

    const score = TreeScore.forAllocation({
      tree,
      allocation: TalentAllocation.create({}),
      effects,
      preset: FilterPreset.create({
        key: 'tactics_only',
        vocation: Vocation.KNIGHT,
        name: 'Tactics',
        description: 'Asks for the one thing that cannot be rated',
        objective: PlannerObjective.DPS,
        emphasis: { special_tactics: 1 },
      }),
      context: TargetContext.create(mockTargetContextProps({ monsterCount: 4 })),
      budgetRemaining: 300,
      weighting: { vocation: Vocation.KNIGHT },
    });

    // Roadmap 32 measured its damage (+3.9% on the knight) and never explained the mechanism.
    // `nodes.json` says "+100 tactics levels per rank" and nothing in `docs/knowledge-base/wiki/` says what that is.
    const tactics = score.findNode('k_tactics');

    expect(tactics?.specialScore).toBeUndefined();
    expect(tactics?.specialUnratedReason).toBe(SpecialUnratedReason.UNDOCUMENTED);
  }, 300_000);
});
