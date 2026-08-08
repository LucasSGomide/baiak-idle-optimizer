import { copyFile, mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';

import { firstRow, IntegrationTestSetup } from '../../config/database/integration-test.setup';
import { character } from '../../config/database/schemas/character.schema';
import { seedGameSnapshotFactory } from '../../config/database/schemas/game-snapshot.schema.integration.mock';
import type { EnvironmentConfig } from '../../config/environment.config';
import { DATABASE } from '../../config/modules/database.module';
import { CAPTURE_REPOSITORY } from '../../domain/repository/capture.repository';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { DrizzleCaptureReportDao } from '../../infrastructure/dao/capture-report.drizzle.dao';
import { DrizzleCharacterDao } from '../../infrastructure/dao/character.drizzle.dao';
import { DrizzleMissileAbilityDao } from '../../infrastructure/dao/missile-ability.drizzle.dao';
import { LocalCaptureAdapter } from '../../infrastructure/adapter/capture.local.adapter';
import { DrizzleCaptureRepository } from '../../infrastructure/repository/capture.drizzle.repository';
import { CAPTURE_REPORT_DAO } from '../dao/capture-report.dao';
import { CHARACTER_DAO } from '../dao/character.dao';
import { MISSILE_ABILITY_DAO } from '../dao/missile-ability.dao';
import { CAPTURE_PORT } from '../port/capture.port';
import { LoadCaptureUseCase } from '../write/load-capture.use-case';
import type { CaptureReportCharacterType } from './get-capture-report.use-case';
import { GetCaptureReportUseCase } from './get-capture-report.use-case';
import { MOCK_REPORT_PARITY, type ParityFixtureType } from './report-parity.mock';

/**
 * The migration gate for retiring `tools/socket-capture/report.py`.
 *
 * The expected numbers were frozen **once, by hand**, from `report.py -o` against the two committed
 * captures, and live in `report-parity.mock.ts`. This spec asserts against those constants and
 * **never shells out to Python** — pinning the interpreter into the gate is exactly what deleting the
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

const FIXTURES = MOCK_REPORT_PARITY;

/** The party the captures were recorded with. `Finório` is the heal target every `healOther` names. */
const PARTY = [
  { name: 'Finório', vocation: Vocation.PALADIN },
  { name: 'Nihilus', vocation: Vocation.DRUID },
];

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();
  const workspace = await mkdtemp(join(tmpdir(), 'report-parity-'));
  const tempRoot = join(workspace, 'temp');

  await mkdir(tempRoot, { recursive: true });

  const module = await Test.createTestingModule({
    providers: [
      LoadCaptureUseCase,
      GetCaptureReportUseCase,
      { provide: CAPTURE_PORT, useClass: LocalCaptureAdapter },
      { provide: CAPTURE_REPOSITORY, useClass: DrizzleCaptureRepository },
      { provide: CHARACTER_DAO, useClass: DrizzleCharacterDao },
      // The real DAO, not the mock: parity is against `report.py`, which knew nothing about
      // missile attribution, so the map has to be whatever the database holds — empty here, since
      // the seeder does not run. An empty map leaves every hit unattributed, which is exactly the
      // shape these two captures had when the script read them.
      { provide: MISSILE_ABILITY_DAO, useClass: DrizzleMissileAbilityDao },
      { provide: CAPTURE_REPORT_DAO, useClass: DrizzleCaptureReportDao },
      { provide: DATABASE, useValue: harness.db },
      {
        provide: ConfigService,
        useValue: new ConfigService<EnvironmentConfig, true>({
          CAPTURE_STORAGE_ROOT: join(workspace, 'stored'),
          CAPTURE_TEMP_ROOT: tempRoot,
        } as unknown as Record<string, unknown>),
      },
    ],
  }).compile();

  return {
    load: module.get(LoadCaptureUseCase),
    report: module.get(GetCaptureReportUseCase),
    harness,
    db: harness.db,
    tempRoot,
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

/** Loads one recorded capture end to end and returns its `all`-segment report. */
async function loadAndReport(sourceFile: string) {
  const { load, report, db, tempRoot } = await makeSut();
  await seedGameSnapshotFactory(db);
  await seedParty(db);

  // Copied into a throwaway temp root first: the loader is uuid-addressed and deletes the window
  // file once it has content-addressed the bytes. These two captures are real hunts that are not
  // in git — loading them in place would consume them.
  const windowUuid = sourceFile.replace('.ndjson', '');
  await copyFile(join(CAPTURES_ROOT, sourceFile), join(tempRoot, sourceFile));

  const result = await load.execute(windowUuid);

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
