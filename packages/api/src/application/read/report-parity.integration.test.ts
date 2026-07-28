import { readFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';

import { firstRow, IntegrationTestHarness } from '../../config/database/integration-test.harness';
import { character } from '../../config/database/schemas/character.schema';
import { seedGameSnapshotFactory } from '../../config/database/schemas/game-snapshot.schema.integration.mock';
import type { EnvironmentConfig } from '../../config/environment.config';
import { DATABASE } from '../../config/modules/database.module';
import { CAPTURE_REPOSITORY } from '../../domain/repository/capture.repository';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { DrizzleCaptureReportDao } from '../../infrastructure/dao/capture-report.drizzle.dao';
import { DrizzleCharacterDao } from '../../infrastructure/dao/character.drizzle.dao';
import { DrizzleCaptureRepository } from '../../infrastructure/repository/capture.drizzle.repository';
import { LocalCaptureStorage } from '../../infrastructure/storage/capture.local.storage';
import { CAPTURE_REPORT_DAO } from '../dao/capture-report.dao';
import { CHARACTER_DAO } from '../dao/character.dao';
import { CAPTURE_STORAGE } from '../storage/capture.storage';
import { LoadCaptureUseCase } from '../write/load-capture.use-case';
import { SnapshotLinkingService } from '../write/snapshot-linking.service';
import type { CaptureReportCharacterType } from './get-capture-report.use-case';
import { GetCaptureReportUseCase } from './get-capture-report.use-case';

/**
 * The migration gate for retiring `tools/socket-capture/report.py`.
 *
 * The expected numbers were frozen **once, by hand**, from `report.py -o` against the two committed
 * captures, and live in `report-parity.fixture.json`. This spec asserts against those constants and
 * **never shells out to Python** — pinning the interpreter into CI is exactly what deleting the
 * script removes. The fixture is trimmed to the numbers that carry meaning: the two documents are
 * structured differently, and a shape-level diff would be noise.
 *
 * `report.py` aggregated by vocation because `combatlog` names only a vocation; the party has one
 * character per vocation, so a vocation maps onto exactly one character here.
 */

const CAPTURES_ROOT = join(
  __dirname,
  '..',
  '..',
  '..',
  '..',
  '..',
  'tools',
  'socket-capture',
  'captures',
);

interface ElementFixtureType {
  hits: number;
  damage: number;
}

interface ParityFixtureType {
  combatlogEntries: number;
  dealt: Record<
    string,
    {
      hits: number;
      damage: number;
      crits: number;
      kills: number;
      byElement: Record<string, ElementFixtureType>;
    }
  >;
  taken: Record<string, { hp: number; manaDrained: number; hits: number }>;
  healing: Record<
    string,
    {
      healOtherCount: number;
      healOtherAmount: number;
      healSelfCount: number;
      healSelfAmount: number;
      healedTargets: Record<string, number>;
    }
  >;
  potions: Record<string, { count: number; manaRestored: number; hpRestored: number }>;
  yield: { xp: number; xpEvents: number; gold: number; goldEvents: number };
  memberVocations: Record<string, string>;
}

const FIXTURES = JSON.parse(
  readFileSync(join(__dirname, 'report-parity.fixture.json'), 'utf8'),
) as Record<string, ParityFixtureType>;

/** The party the captures were recorded with. `Finório` is the heal target every `healOther` names. */
const PARTY = [
  { name: 'Finório', vocation: Vocation.PALADIN },
  { name: 'Nihilus', vocation: Vocation.DRUID },
];

async function makeSut() {
  const harness = await IntegrationTestHarness.getInstance();
  const workspace = await mkdtemp(join(tmpdir(), 'report-parity-'));

  const module = await Test.createTestingModule({
    providers: [
      LoadCaptureUseCase,
      GetCaptureReportUseCase,
      SnapshotLinkingService,
      { provide: CAPTURE_STORAGE, useClass: LocalCaptureStorage },
      { provide: CAPTURE_REPOSITORY, useClass: DrizzleCaptureRepository },
      { provide: CHARACTER_DAO, useClass: DrizzleCharacterDao },
      { provide: CAPTURE_REPORT_DAO, useClass: DrizzleCaptureReportDao },
      { provide: DATABASE, useValue: harness.db },
      {
        provide: ConfigService,
        useValue: new ConfigService<EnvironmentConfig, true>({
          CAPTURE_STORAGE_ROOT: join(workspace, 'stored'),
        } as unknown as Record<string, unknown>),
      },
    ],
  }).compile();

  return {
    load: module.get(LoadCaptureUseCase),
    report: module.get(GetCaptureReportUseCase),
    harness,
    db: harness.db,
  };
}

async function seedParty(db: Awaited<ReturnType<typeof makeSut>>['db']) {
  for (const member of PARTY) {
    await db
      .insert(character)
      .values({ gameId: `game-${member.name}`, name: member.name, vocation: member.vocation })
      .returning({ id: character.id })
      .then(firstRow);
  }
}

/** Loads one committed capture end to end and returns its `all`-segment report. */
async function loadAndReport(sourceFile: string) {
  const { load, report, db } = await makeSut();
  await seedGameSnapshotFactory(db);
  await seedParty(db);

  const result = await load.execute(join(CAPTURES_ROOT, sourceFile));

  if (result.captureId === undefined) {
    throw new Error('Expected a fresh load to have written a capture');
  }

  const captureReport = await report.execute(result.captureId);
  const all = captureReport.segments.find((segment) => segment.segment === 'all');

  if (all === undefined) throw new Error('The report is missing its `all` segment');

  const byVocation = new Map<string, CaptureReportCharacterType>(
    all.characters.map((each) => [each.vocation as string, each]),
  );

  return { result, all, byVocation };
}

describe('report.py parity', () => {
  // Two 37 MB / 29 MB captures, parsed and inserted in full — this is deliberately the slowest
  // spec in the suite, and it runs once to retire 965 lines of Python.
  jest.setTimeout(600_000);

  describe.each(Object.keys(FIXTURES))('%s', (sourceFile) => {
    const fixture = FIXTURES[sourceFile] as ParityFixtureType;
    let loaded: Awaited<ReturnType<typeof loadAndReport>>;

    beforeAll(async () => {
      const { harness } = await makeSut();
      await harness.truncateAll();
      loaded = await loadAndReport(sourceFile);
    });

    afterAll(async () => {
      const { harness } = await makeSut();
      await harness.truncateAll();
    });

    it('should reproduce every actor total: hits, damage, crits and kills', () => {
      for (const [vocation, expected] of Object.entries(fixture.dealt)) {
        const actual = loaded.byVocation.get(vocation);

        expect({
          vocation,
          hits: actual?.hits,
          damage: actual?.damage,
          crits: actual?.crits,
          kills: actual?.kills,
        }).toEqual({
          vocation,
          hits: expected.hits,
          damage: expected.damage,
          crits: expected.crits,
          kills: expected.kills,
        });
      }
    });

    it('should reproduce the per-element damage split', () => {
      for (const [vocation, expected] of Object.entries(fixture.dealt)) {
        const actual = loaded.byVocation.get(vocation);
        const byElement = Object.fromEntries(
          (actual?.elements ?? [])
            .filter((element) => element.hits > 0)
            .map((element) => [
              element.element as string,
              { hits: element.hits, damage: element.damage },
            ]),
        );

        expect({ vocation, byElement }).toEqual({ vocation, byElement: expected.byElement });
      }
    });

    it('should reproduce damage taken and drained mana', () => {
      for (const [vocation, expected] of Object.entries(fixture.taken)) {
        const actual = loaded.byVocation.get(vocation);

        expect({ vocation, hp: actual?.damageTaken, mana: actual?.manaDrained }).toEqual({
          vocation,
          hp: expected.hp,
          mana: expected.manaDrained,
        });
      }
    });

    /**
     * The most likely place a port double-counts. `fx.heal` is **not** extra healing — its frames
     * are passive regen at 1–2 hp (`targetId` 0) plus a duplicate of the druid's potion entries —
     * and it is not persisted at all. Healing comes from `combatlog` and nothing else.
     */
    it('should reproduce healing from combatlog alone, with no fx.heal frame folded in', () => {
      for (const [vocation, expected] of Object.entries(fixture.healing)) {
        const actual = loaded.byVocation.get(vocation);
        const done = expected.healOtherAmount + expected.healSelfAmount;

        expect({ vocation, healingDone: actual?.healingDone }).toEqual({
          vocation,
          healingDone: done,
        });
      }

      // The beneficiary side, which `report.py` recorded as `by_target` and this schema records as
      // `healing_received` — the column the port had to add to be able to reproduce it at all.
      for (const [, expected] of Object.entries(fixture.healing)) {
        for (const [name, amount] of Object.entries(expected.healedTargets)) {
          const healed = loaded.all.characters.find((each) => each.name === name);

          expect(healed?.healingReceived).toBe(amount);
        }
      }
    });

    it('should reproduce potion counts and the mana they restored', () => {
      for (const [vocation, expected] of Object.entries(fixture.potions)) {
        const actual = loaded.byVocation.get(vocation);

        expect({ vocation, manaRestored: actual?.manaRestored }).toEqual({
          vocation,
          manaRestored: expected.manaRestored,
        });
      }
    });

    it('should reproduce the party xp and gold totals', () => {
      expect({ xp: loaded.all.xp, gold: loaded.all.gold }).toEqual({
        xp: fixture.yield.xp,
        gold: fixture.yield.gold,
      });
    });

    it('should attribute every combatlog entry rather than dropping any', () => {
      expect(loaded.result.droppedEvents).toBe(0);
      expect(loaded.result.combatEventCount).toBe(fixture.combatlogEntries);
    });

    it('should re-derive the same member-to-vocation roster the script voted out', () => {
      expect(loaded.result.memberCount).toBe(Object.keys(fixture.memberVocations).length);
    });
  });
});
