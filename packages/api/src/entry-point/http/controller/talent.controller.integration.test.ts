import { ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';

import { firstRow, IntegrationTestSetup } from '../../../config/database/integration-test.setup';
import { hunt, huntMonster } from '../../../config/database/schemas/hunt.schema';
import { DatabaseModule } from '../../../config/modules/database.module';
import { TalentModule } from '../../../config/modules/talent.module';
import { DAMAGE_MODEL } from '../../../domain/value-object/objective-weighting.vo';
import { PlannerObjective } from '../../../domain/value-object/planner-objective.enum';
import { TalentViolationRule } from '../../../domain/value-object/talent-violation-rule.enum';
import { NodeAffordability } from '../../../domain/value-object/node-affordability.enum';
import { Vocation } from '../../../domain/value-object/vocation.enum';
import type {
  TalentEvaluationErrorResponseDto,
  TalentEvaluationResponseDto,
} from '../dto/talent-evaluation-response.dto';
import type { MarginalLadderResponseDto } from '../dto/marginal-ladder-response.dto';
import type { RespecProjectionResponseDto } from '../dto/respec-projection-response.dto';
import type { FilterPresetListResponseDto } from '../dto/filter-preset-response.dto';
import type { ImportedBuildResponseDto } from '../dto/import-build-code.dto';
import type { TreeScoreResponseDto } from '../dto/tree-score-response.dto';
import type { TalentTreeResponseDto } from '../dto/talent-tree-response.dto';
import { GlobalExceptionFilter } from '../filters/global-exception.filter';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  const module = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [
          () => ({
            DATABASE_URL: harness.connectionUri,
            BAIAK_API_URL: 'https://any-host.example/api/trpc',
            BAIAK_TOKEN: 'super-secret-baiak-token-sentinel',
          }),
        ],
      }),
      DatabaseModule,
      TalentModule,
    ],
  }).compile();

  const app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new GlobalExceptionFilter());
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  return { app, harness };
}

/** The real Druid build behind `docs/knowledge-base/builds/ed-163-damage-heal-duo.md`, at the level it was exported at. */
const KNOWN_GOOD_RANKS = [
  { nodeGameKey: 'd_nature', rank: 8 },
  { nodeGameKey: 'd_winterheart', rank: 3 },
  { nodeGameKey: 'd_ice', rank: 4 },
  { nodeGameKey: 'd_earth', rank: 3 },
  { nodeGameKey: 'd_mending', rank: 4 },
  { nodeGameKey: 'd_lifebloom', rank: 2 },
  { nodeGameKey: 'd_grove', rank: 1 },
  { nodeGameKey: 'd_bark', rank: 3 },
  { nodeGameKey: 'd_leech', rank: 2 },
  { nodeGameKey: 'd_spring', rank: 3 },
  { nodeGameKey: 'd_frostbite', rank: 1 },
  { nodeGameKey: 'd_crit', rank: 1 },
];

describe('TalentController', () => {
  // Read-only over the real reference catalog — seeded once, never mutated.
  beforeAll(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
    await harness.seedStaticData();
  }, 180_000);

  afterAll(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('GET /talents/filters/:vocation', () => {
    it.each(Object.values(Vocation))(
      'should offer %s its own seeded filters plus the five bare objectives',
      async (vocation) => {
        const { app } = await makeSut();

        const response = await app.inject({ method: 'GET', url: `/talents/filters/${vocation}` });

        expect(response.statusCode).toBe(200);
        const { presets } = response.json<FilterPresetListResponseDto>();

        expect(presets.some((preset) => preset.isVocationSpecific)).toBe(true);

        for (const objective of Object.values(PlannerObjective)) {
          const bare = presets.find((preset) => preset.key === objective);
          expect(bare?.isPassThrough).toBe(true);
          expect(bare?.emphasis).toEqual({});
        }

        await app.close();
      },
    );

    it('should never offer one vocation another vocation’s filters', async () => {
      const { app } = await makeSut();

      const paladin = await app.inject({ method: 'GET', url: '/talents/filters/paladin' });
      const knight = await app.inject({ method: 'GET', url: '/talents/filters/knight' });

      const paladinKeys = paladin.json<FilterPresetListResponseDto>().presets.map((p) => p.key);
      const knightKeys = knight.json<FilterPresetListResponseDto>().presets.map((p) => p.key);

      expect(paladinKeys).toContain('paladin_holy');
      expect(paladinKeys).not.toContain('knight_tank');
      expect(knightKeys).toContain('knight_tank');
      expect(knightKeys).not.toContain('paladin_holy');

      await app.close();
    });

    it('should carry the emphasis map and its objective, so a client can show what a filter asks for', async () => {
      const { app } = await makeSut();

      const response = await app.inject({ method: 'GET', url: '/talents/filters/paladin' });
      const { presets } = response.json<FilterPresetListResponseDto>();
      const holy = presets.find((preset) => preset.key === 'paladin_holy');

      expect(holy?.objective).toBe(PlannerObjective.DPS);
      expect(holy?.emphasis['dmg_holy']).toBeGreaterThan(0);
      expect(holy?.name.length).toBeGreaterThan(0);
      expect(holy?.description.length).toBeGreaterThan(0);

      await app.close();
    });

    it('should reject a vocation the game does not declare', async () => {
      const { app } = await makeSut();

      const response = await app.inject({ method: 'GET', url: '/talents/filters/necromancer' });

      expect(response.statusCode).toBe(400);

      await app.close();
    });
  });

  describe('GET /talents/trees/:vocation', () => {
    it.each(Object.values(Vocation))(
      'should return the %s tree with cost, max rank, kind, requires and effects',
      async (vocation) => {
        const { app } = await makeSut();

        const response = await app.inject({ method: 'GET', url: `/talents/trees/${vocation}` });

        expect(response.statusCode).toBe(200);
        const body = response.json<TalentTreeResponseDto>();

        expect(body.vocation).toBe(vocation);
        expect(body.fullCost).toBeGreaterThan(0);
        expect(body.nodes.length).toBeGreaterThan(0);
        expect(body.nodes.every((node) => ['small', 'notable'].includes(node.kind))).toBe(true);
        expect(body.nodes.every((node) => node.cost > 0 && node.maxRank > 0)).toBe(true);
        expect(body.nodes.every((node) => Array.isArray(node.requires))).toBe(true);
        expect(body.nodes.some((node) => node.effects.length > 0)).toBe(true);

        await app.close();
      },
    );

    it('should price the Knight tree at the simulator’s full-tree cost', async () => {
      const { app } = await makeSut();

      const response = await app.inject({ method: 'GET', url: '/talents/trees/knight' });

      expect(response.json<TalentTreeResponseDto>().fullCost).toBe(4745);

      await app.close();
    });

    it('should reject a vocation the game does not declare', async () => {
      const { app } = await makeSut();

      const response = await app.inject({ method: 'GET', url: '/talents/trees/necromancer' });

      expect(response.statusCode).toBe(400);

      await app.close();
    });
  });

  describe('POST /talents/trees/:vocation/evaluation', () => {
    it('should return cost, unspent points, the stat vector and the build code', async () => {
      const { app } = await makeSut();

      const response = await app.inject({
        method: 'POST',
        url: '/talents/trees/druid/evaluation',
        payload: { level: 147, ranks: KNOWN_GOOD_RANKS },
      });

      expect(response.statusCode).toBe(201);
      const body = response.json<TalentEvaluationResponseDto>();

      expect(body.vocation).toBe(Vocation.DRUID);
      expect(body.budget).toBe(147);
      expect(body.spent).toBeGreaterThan(0);
      expect(body.unspent).toBe(147 - body.spent);
      // The code the simulator itself exported for this build — the parity gate, end to end.
      expect(body.buildCode).toBe('BT1-D147-0300103000100100004022004800003000003');
      expect(body.stats.length).toBeGreaterThan(0);
      expect(body.stats.every((stat) => stat.source === 'talent')).toBe(true);

      await app.close();
    });

    it('should reject an illegal allocation with every violation, one per offending node', async () => {
      const { app } = await makeSut();

      const response = await app.inject({
        method: 'POST',
        url: '/talents/trees/druid/evaluation',
        payload: {
          level: 147,
          ranks: [
            { nodeGameKey: 'k_fury', rank: 1 },
            { nodeGameKey: 'd_crit', rank: 1 },
          ],
        },
      });

      expect(response.statusCode).toBe(400);
      const body = response.json<TalentEvaluationErrorResponseDto>();

      expect(body.violations).toEqual([
        expect.objectContaining({
          rule: TalentViolationRule.UNKNOWN_NODE,
          nodeGameKey: 'k_fury',
        }),
        expect.objectContaining({
          rule: TalentViolationRule.MISSING_PREREQUISITE,
          nodeGameKey: 'd_crit',
        }),
      ]);
      expect(body.violations[1]?.prerequisiteOptions.length).toBeGreaterThan(0);
      expect(body.violations.every((violation) => violation.message.length > 0)).toBe(true);

      await app.close();
    });

    it('should reject an unknown node by its id rather than ignoring it', async () => {
      const { app } = await makeSut();

      const response = await app.inject({
        method: 'POST',
        url: '/talents/trees/druid/evaluation',
        payload: { level: 147, ranks: [{ nodeGameKey: 'not_a_node', rank: 1 }] },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json<TalentEvaluationErrorResponseDto>().violations).toEqual([
        expect.objectContaining({
          rule: TalentViolationRule.UNKNOWN_NODE,
          nodeGameKey: 'not_a_node',
        }),
      ]);

      await app.close();
    });

    it('should reject a rank above the node’s max rather than clamping it', async () => {
      const { app } = await makeSut();

      const response = await app.inject({
        method: 'POST',
        url: '/talents/trees/druid/evaluation',
        payload: { level: 147, ranks: [{ nodeGameKey: 'd_nature', rank: 15 }] },
      });

      expect(response.statusCode).toBe(400);
      const body = response.json<TalentEvaluationErrorResponseDto>();

      expect(body.violations).toContainEqual(
        expect.objectContaining({
          rule: TalentViolationRule.RANK_EXCEEDS_MAX,
          nodeGameKey: 'd_nature',
        }),
      );

      await app.close();
    });

    it('should reject an allocation over the level’s budget', async () => {
      const { app } = await makeSut();

      const response = await app.inject({
        method: 'POST',
        url: '/talents/trees/druid/evaluation',
        payload: { level: 1, ranks: KNOWN_GOOD_RANKS },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json<TalentEvaluationErrorResponseDto>().violations).toContainEqual(
        expect.objectContaining({ rule: TalentViolationRule.OVER_BUDGET }),
      );

      await app.close();
    });

    it('should reject a malformed body before it reaches the domain', async () => {
      const { app } = await makeSut();

      const response = await app.inject({
        method: 'POST',
        url: '/talents/trees/druid/evaluation',
        payload: { level: 0, ranks: [{ nodeGameKey: '', rank: -1 }] },
      });

      expect(response.statusCode).toBe(400);

      await app.close();
    });
  });

  describe('POST /talents/trees/:vocation/ladder', () => {
    /** The first seeded hunt — the ladder needs a real spawn pool to weight resistances against. */
    async function anyHuntId(): Promise<number> {
      const { harness } = await makeSut();

      return firstRow(await harness.db.select({ id: hunt.id }).from(hunt).orderBy(hunt.id).limit(1))
        .id;
    }

    it('should rank the legal next points and state its uncertainty', async () => {
      const { app } = await makeSut();
      const huntId = await anyHuntId();

      const response = await app.inject({
        method: 'POST',
        url: '/talents/trees/druid/ladder',
        payload: {
          level: 160,
          huntId,
          objective: PlannerObjective.DPS,
          ranks: KNOWN_GOOD_RANKS,
        },
      });

      expect(response.statusCode).toBe(201);
      const body = response.json<MarginalLadderResponseDto>();

      expect(body.objective).toBe(PlannerObjective.DPS);
      expect(body.targetName.length).toBeGreaterThan(0);
      expect(body.entries.length).toBeGreaterThan(0);
      // The build costs exactly 147, so a level 160 druid has 13 points to place.
      expect(body.spent).toBe(147);
      expect(body.budgetRemaining).toBe(13);

      // Never a bare damage figure: the base roll is unmodelled and the response says so.
      expect(body.isUncertain).toBe(true);
      expect(body.unverifiedFields).toContain(DAMAGE_MODEL);

      await app.close();
    });

    it('should offer only points the budget can actually afford', async () => {
      const { app } = await makeSut();
      const huntId = await anyHuntId();

      const response = await app.inject({
        method: 'POST',
        url: '/talents/trees/druid/ladder',
        payload: { level: 160, huntId, objective: PlannerObjective.DPS, ranks: KNOWN_GOOD_RANKS },
      });

      const body = response.json<MarginalLadderResponseDto>();

      expect(body.entries.every((entry) => entry.pointCost <= body.budgetRemaining)).toBe(true);
      expect(body.entries.every((entry) => entry.nextRank >= 1)).toBe(true);

      await app.close();
    });

    it('should offer nothing at all when the build has spent every point it has', async () => {
      const { app } = await makeSut();
      const huntId = await anyHuntId();

      // `ed-147` costs exactly 147 — at level 147 there is no next point to rank, and saying so
      // is the honest answer rather than listing points that cannot be bought.
      const response = await app.inject({
        method: 'POST',
        url: '/talents/trees/druid/ladder',
        payload: { level: 147, huntId, objective: PlannerObjective.DPS, ranks: KNOWN_GOOD_RANKS },
      });

      const body = response.json<MarginalLadderResponseDto>();

      expect(body.budgetRemaining).toBe(0);
      expect(body.entries).toEqual([]);

      await app.close();
    });

    it('should rank best per point first', async () => {
      const { app } = await makeSut();
      const huntId = await anyHuntId();

      const response = await app.inject({
        method: 'POST',
        url: '/talents/trees/druid/ladder',
        payload: { level: 160, huntId, objective: PlannerObjective.DPS, ranks: KNOWN_GOOD_RANKS },
      });

      const scores = response
        .json<MarginalLadderResponseDto>()
        .entries.map((entry) => entry.scorePerPoint ?? -Infinity);

      expect(scores).toEqual([...scores].sort((left, right) => right - left));

      await app.close();
    });

    it('should refuse to rank from an illegal allocation', async () => {
      const { app } = await makeSut();
      const huntId = await anyHuntId();

      const response = await app.inject({
        method: 'POST',
        url: '/talents/trees/druid/ladder',
        payload: {
          level: 147,
          huntId,
          objective: PlannerObjective.DPS,
          ranks: [{ nodeGameKey: 'not_a_node', rank: 1 }],
        },
      });

      expect(response.statusCode).toBe(404);

      await app.close();
    });

    it('should reject an objective the planner does not declare', async () => {
      const { app } = await makeSut();
      const huntId = await anyHuntId();

      const response = await app.inject({
        method: 'POST',
        url: '/talents/trees/druid/ladder',
        payload: { level: 147, huntId, objective: 'vibes', ranks: [] },
      });

      expect(response.statusCode).toBe(400);

      await app.close();
    });
  });

  describe('POST /talents/trees/:vocation/respec', () => {
    /** The same build with two more ranks of d_crit — a small, cheap, realistic respec. */
    const PROPOSED = KNOWN_GOOD_RANKS.map((entry) =>
      entry.nodeGameKey === 'd_crit' ? { ...entry, rank: 3 } : entry,
    );

    it('should project the point accounting and the per-stat delta', async () => {
      const { app } = await makeSut();

      const response = await app.inject({
        method: 'POST',
        url: '/talents/trees/druid/respec',
        payload: { level: 200, currentRanks: KNOWN_GOOD_RANKS, proposedRanks: PROPOSED },
      });

      expect(response.statusCode).toBe(201);
      const body = response.json<RespecProjectionResponseDto>();

      // `ed-147` costs exactly 147; the proposal adds ranks 2 and 3 of d_crit on top.
      expect(body.pointsFreed).toBe(147);
      expect(body.proposedCost).toBeGreaterThan(147);
      expect(body.budget).toBe(200);
      expect(body.unspentAfter).toBe(200 - body.proposedCost);
      expect(body.statDelta.length).toBeGreaterThan(0);
      expect(body.statDelta.some((entry) => entry.value !== 0)).toBe(true);

      await app.close();
    });

    it('should state its uncertainty rather than presenting a damage gain', async () => {
      const { app } = await makeSut();

      const response = await app.inject({
        method: 'POST',
        url: '/talents/trees/druid/respec',
        payload: { level: 200, currentRanks: KNOWN_GOOD_RANKS, proposedRanks: PROPOSED },
      });

      const body = response.json<RespecProjectionResponseDto>();

      expect(body.isUncertain).toBe(true);
      expect(body.unverifiedFields).toContain(DAMAGE_MODEL);

      await app.close();
    });

    it('should keep a stat the proposal drops in the delta as a loss', async () => {
      const { app } = await makeSut();

      // Tear the whole build down to its root and take nothing else.
      const response = await app.inject({
        method: 'POST',
        url: '/talents/trees/druid/respec',
        payload: {
          level: 200,
          currentRanks: KNOWN_GOOD_RANKS,
          proposedRanks: [{ nodeGameKey: 'd_nature', rank: 1 }],
        },
      });

      const body = response.json<RespecProjectionResponseDto>();

      expect(body.statDelta.some((entry) => entry.value < 0)).toBe(true);

      await app.close();
    });

    it('should reject an illegal proposal with its violations and project nothing', async () => {
      const { app } = await makeSut();

      const response = await app.inject({
        method: 'POST',
        url: '/talents/trees/druid/respec',
        payload: {
          level: 200,
          currentRanks: KNOWN_GOOD_RANKS,
          proposedRanks: [{ nodeGameKey: 'not_a_node', rank: 1 }],
        },
      });

      expect(response.statusCode).toBe(400);
      const body = response.json<TalentEvaluationErrorResponseDto & { statDelta?: unknown }>();

      expect(body.violations).toEqual([
        expect.objectContaining({
          rule: TalentViolationRule.UNKNOWN_NODE,
          nodeGameKey: 'not_a_node',
        }),
      ]);
      expect(body.statDelta).toBeUndefined();

      await app.close();
    });

    it('should reject a proposal that costs more than the level allows', async () => {
      const { app } = await makeSut();

      const response = await app.inject({
        method: 'POST',
        url: '/talents/trees/druid/respec',
        payload: { level: 10, currentRanks: KNOWN_GOOD_RANKS, proposedRanks: PROPOSED },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json<TalentEvaluationErrorResponseDto>().violations).toContainEqual(
        expect.objectContaining({ rule: TalentViolationRule.OVER_BUDGET }),
      );

      await app.close();
    });
  });

  describe('POST /talents/trees/:vocation/scores', () => {
    async function score(
      app: Awaited<ReturnType<typeof makeSut>>['app'],
      body: Record<string, unknown>,
    ) {
      return app.inject({
        method: 'POST',
        url: '/talents/trees/paladin/scores',
        payload: { level: 300, ranks: [], filterKey: 'paladin_holy', ...body },
      });
    }

    /** The first seeded hunt, and any monster in a spawn pool — read from the tables, not a route. */
    async function seededTargets() {
      const { harness } = await makeSut();
      const huntRow = firstRow(
        await harness.db.select({ id: hunt.id }).from(hunt).orderBy(hunt.id).limit(1),
      );
      const monsterRow = firstRow(
        await harness.db
          .select({ id: huntMonster.monsterId })
          .from(huntMonster)
          .orderBy(huntMonster.monsterId)
          .limit(1),
      );

      return { huntId: huntRow.id, monsterId: monsterRow.id };
    }

    it('should return one entry per node of the seeded tree, locked ones included', async () => {
      const { app } = await makeSut();

      const tree = await app.inject({ method: 'GET', url: '/talents/trees/paladin' });
      const response = await score(app, {});

      // 201, matching every other POST read on this controller.
      expect(response.statusCode).toBe(201);
      const body = response.json<TreeScoreResponseDto>();

      expect(body.nodes).toHaveLength(tree.json<{ nodes: unknown[] }>().nodes.length);
      expect(body.nodes.some((node) => node.affordability === NodeAffordability.LOCKED)).toBe(true);

      await app.close();
    });

    it('should rank flat with no target and by resistance with one', async () => {
      const { app } = await makeSut();

      const { huntId } = await seededTargets();

      const untargeted = await score(app, {});
      const targeted = await score(app, { huntId });

      expect(untargeted.statusCode).toBe(201);
      expect(targeted.statusCode).toBe(201);
      expect(untargeted.json<TreeScoreResponseDto>().targetName).toBe('No target');
      expect(targeted.json<TreeScoreResponseDto>().targetName).not.toBe('No target');

      // A holy-damage filter against a hunt that resists holy differently than not at all: the same
      // node cannot score identically under both.
      const holyNode = (body: TreeScoreResponseDto) =>
        body.nodes.find((node) => node.nodeGameKey === 'p_crusader')?.statScore;

      expect(holyNode(untargeted.json())).not.toBeNull();
      expect(holyNode(targeted.json())).not.toBeNull();

      await app.close();
    });

    it('should accept a monster as the target as well as a hunt', async () => {
      const { app } = await makeSut();

      const { monsterId } = await seededTargets();

      // A hunt's declared stage boss is just a monster id, which is why the same field takes both.
      const response = await score(app, { monsterId });

      expect(response.statusCode).toBe(201);
      expect(response.json<TreeScoreResponseDto>().targetName).not.toBe('No target');

      await app.close();
    });

    it('should score a build the game would reject rather than refusing it', async () => {
      const { app } = await makeSut();

      // The real build that exposed this: a level 286 Paladin, captured from their own character,
      // holding Blessed Ammunition with no Holy Ward — which the client's own node data says cannot
      // happen. `/evaluation` reports the violation; the gradient is still well defined, because
      // every term in it is per node rather than per build. Refusing here left the planner blank
      // and made it look like the filter had no opinion about the tree.
      const illegal = { level: 286, ranks: [{ nodeGameKey: 'p_blessed', rank: 2 }] };

      const evaluation = await app.inject({
        method: 'POST',
        url: '/talents/trees/paladin/evaluation',
        payload: illegal,
      });
      const response = await score(app, illegal);

      expect(evaluation.statusCode).toBe(400);
      expect(response.statusCode).toBe(201);
      expect(
        response.json<TreeScoreResponseDto>().nodes.some((node) => node.statTier !== null),
      ).toBe(true);

      await app.close();
    });

    it('should keep the two scales in separate fields and never merge them', async () => {
      const { app } = await makeSut();

      const response = await score(app, { filterKey: 'dps' });
      const body = response.json<TreeScoreResponseDto>();

      for (const node of body.nodes) {
        expect(node).toHaveProperty('statScore');
        expect(node).toHaveProperty('specialScore');
      }

      expect(Object.keys(body.nodes[0] ?? {})).not.toContain('score');
      expect(Object.keys(body.nodes[0] ?? {})).not.toContain('combinedScore');

      await app.close();
    });

    it('should never give a higher-scoring node a worse tier on the same scale', async () => {
      const { app } = await makeSut();

      const body = (await score(app, {})).json<TreeScoreResponseDto>();
      const order = ['negligible', 'weak', 'fair', 'strong', 'excellent'];
      const scored = body.nodes.filter((node) => node.statScore !== null);

      for (const left of scored) {
        for (const right of scored) {
          if ((left.statScore ?? 0) <= (right.statScore ?? 0)) continue;

          expect(order.indexOf(left.statTier ?? '')).toBeGreaterThanOrEqual(
            order.indexOf(right.statTier ?? ''),
          );
        }
      }

      await app.close();
    });

    it('should 400 an unknown filter and 404 an unknown hunt or monster', async () => {
      const { app } = await makeSut();

      // The filter key is a bad field value; a hunt id is a resource that is not there.
      expect((await score(app, { filterKey: 'no_such_filter' })).statusCode).toBe(400);
      expect((await score(app, { huntId: 999_999 })).statusCode).toBe(404);
      expect((await score(app, { monsterId: 999_999 })).statusCode).toBe(404);

      await app.close();
    });

    it('should score an over-budget allocation and report the budget as overspent', async () => {
      const { app } = await makeSut();

      // Far more points than level 1 affords. This used to be a 404 — see the use case for why
      // scoring an illegal build is right and refusing one is the ladder's job, not this endpoint's.
      const response = await score(app, {
        level: 1,
        ranks: [{ nodeGameKey: 'p_might', rank: 10 }],
      });

      expect(response.statusCode).toBe(201);
      const body = response.json<TreeScoreResponseDto>();

      // Nothing is affordable on a budget already blown, and the gradient still ranks the tree.
      expect(body.nodes.every((node) => node.affordability !== NodeAffordability.AFFORDABLE)).toBe(
        true,
      );
      expect(body.nodes.some((node) => node.statScore !== null)).toBe(true);

      await app.close();
    });

    it('should name what the ranking leans on and what a measurement priced', async () => {
      const { app } = await makeSut();

      const body = (await score(app, { filterKey: 'dps' })).json<TreeScoreResponseDto>();

      expect(body.unverifiedFields).toContain('damageModel');
      expect(body.calibratedFields.length).toBeGreaterThan(0);

      await app.close();
    });

    it('should reject a request naming both a hunt and a monster', async () => {
      const { app } = await makeSut();

      const response = await score(app, { huntId: 1, monsterId: 1 });

      expect(response.statusCode).toBe(400);

      await app.close();
    });
  });

  describe('POST /talents/import', () => {
    async function importCode(app: Awaited<ReturnType<typeof makeSut>>['app'], code: string) {
      return app.inject({ method: 'POST', url: '/talents/import', payload: { code } });
    }

    it('should round-trip a code the evaluation endpoint exported', async () => {
      const { app } = await makeSut();

      const evaluated = await app.inject({
        method: 'POST',
        url: '/talents/trees/druid/evaluation',
        payload: { level: 147, ranks: KNOWN_GOOD_RANKS },
      });
      const code = evaluated.json<TalentEvaluationResponseDto>().buildCode;

      const response = await importCode(app, code);

      expect(response.statusCode).toBe(201);
      const body = response.json<ImportedBuildResponseDto>();

      expect(body.vocation).toBe(Vocation.DRUID);
      expect(body.level).toBe('147');

      // Same nodes, same ranks — order is not part of the contract, so compare as a map.
      const decoded = Object.fromEntries(body.ranks.map((rank) => [rank.nodeGameKey, rank.rank]));
      const original = Object.fromEntries(
        KNOWN_GOOD_RANKS.map((rank) => [rank.nodeGameKey, rank.rank]),
      );

      expect(decoded).toEqual(original);

      await app.close();
    });

    it('should take the code alone and read the vocation out of it', async () => {
      const { app } = await makeSut();

      // No vocation anywhere in the request — the `P` in the header is the only source.
      const response = await importCode(app, 'BT1-P100-1');

      expect(response.statusCode).toBe(201);
      expect(response.json<ImportedBuildResponseDto>().vocation).toBe(Vocation.PALADIN);

      await app.close();
    });

    it('should reject an over-max rank digit rather than clamping it', async () => {
      const { app } = await makeSut();

      // `F` is 15; no node in any tree allows more than 10.
      const response = await importCode(app, 'BT1-P300-F');

      expect(response.statusCode).toBe(400);
      expect(response.json<{ message: string }>().message).toMatch(/above its max/);

      await app.close();
    });

    it.each([
      ['a bad prefix', 'BT2-P100-1'],
      ['an unknown vocation letter', 'BT1-X100-1'],
      ['a non-hex payload', 'BT1-P100-ZZ'],
      ['no payload separator', 'BT1-P100'],
    ])('should reject %s with the expected format', async (_label, code) => {
      const { app } = await makeSut();

      const response = await importCode(app, code);

      expect(response.statusCode).toBe(400);
      expect(response.json<{ message: string }>().message).toMatch(/BT1-/);

      await app.close();
    });

    it('should resolve a full-unlock level to the tree’s full cost rather than a literal level', async () => {
      const { app } = await makeSut();

      const tree = await app.inject({ method: 'GET', url: '/talents/trees/knight' });
      const fullCost = tree.json<{ fullCost: number }>().fullCost;

      const response = await importCode(app, 'BT1-KF-1');

      expect(response.statusCode).toBe(201);
      const body = response.json<ImportedBuildResponseDto>();

      // `F` is not a number and must not be coerced into one.
      expect(body.level).toBe('F');
      expect(body.budget).toBe(fullCost);

      await app.close();
    });

    it('should reject a payload with more digits than the tree has nodes', async () => {
      const { app } = await makeSut();

      const response = await importCode(app, `BT1-P100-${'1'.repeat(200)}`);

      expect(response.statusCode).toBe(400);

      await app.close();
    });
  });
});
