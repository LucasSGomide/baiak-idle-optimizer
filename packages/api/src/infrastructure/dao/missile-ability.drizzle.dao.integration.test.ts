import { IntegrationTestSetup } from '../../config/database/integration-test.setup';
import { missileAbility } from '../../config/database/schemas/missile-ability.schema';
import { CombatSourceKind } from '../../domain/value-object/combat-source-kind.enum';
import { MissileConfidence } from '../../domain/value-object/missile-confidence.enum';
import { DrizzleMissileAbilityDao } from './missile-ability.drizzle.dao';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  return { sut: new DrizzleMissileAbilityDao(harness.db), harness, db: harness.db };
}

describe('DrizzleMissileAbilityDao (integration)', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('listAll', () => {
    it('should return a read model rather than the stored row', async () => {
      const { sut, db } = await makeSut();
      await db.insert(missileAbility).values({
        missileId: 38,
        sourceKind: CombatSourceKind.SPELL,
        ability: 'exori dir san',
        vocation: 'paladin',
        confidence: MissileConfidence.MEASURED,
        evidence: 'n=32, median offset −3 ms',
      });

      const [row] = await sut.listAll();

      // `evidence`, `vocation` and `updated_at` are provenance for a human reading the table, not
      // inputs to attribution — a read model carries what its caller uses and nothing else.
      expect(row).toEqual({
        id: expect.any(Number),
        missileId: 38,
        sourceKind: CombatSourceKind.SPELL,
        ability: 'exori dir san',
        confidence: MissileConfidence.MEASURED,
      });
    });

    it('should return the basic attack with no ability words', async () => {
      const { sut, db } = await makeSut();
      await db.insert(missileAbility).values({
        missileId: 37,
        sourceKind: CombatSourceKind.BASIC,
        ability: null,
        confidence: MissileConfidence.MEASURED,
        evidence: 'n=81, 79/81 within 200 ms of the attack ticks',
      });

      expect(await sut.listAll()).toEqual([
        expect.objectContaining({ sourceKind: CombatSourceKind.BASIC, ability: null }),
      ]);
    });

    /**
     * Filtering here would make "no row" and "a row nobody trusts" indistinguishable at the call
     * site, which is the whole distinction `confidence` exists to keep.
     */
    it('should return unconfirmed rows rather than hiding them', async () => {
      const { sut, db } = await makeSut();
      await db.insert(missileAbility).values({
        missileId: 15,
        sourceKind: CombatSourceKind.SPELL,
        ability: 'unknown monster ranged attack',
        confidence: MissileConfidence.UNCONFIRMED,
        evidence: 'n=9, matched neither cast nor swing',
      });

      expect(await sut.listAll()).toEqual([
        expect.objectContaining({ confidence: MissileConfidence.UNCONFIRMED }),
      ]);
    });

    it('should return nothing when the map has not been seeded', async () => {
      const { sut } = await makeSut();

      expect(await sut.listAll()).toEqual([]);
    });
  });
});
