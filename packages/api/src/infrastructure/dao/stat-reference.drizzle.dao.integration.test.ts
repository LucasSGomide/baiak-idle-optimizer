import { IntegrationTestSetup } from '../../config/database/integration-test.setup';
import { statKeyForAttributeGameId } from '../../domain/value-object/rarity-attribute-stat-key.vo';
import { DrizzleStatReferenceDao } from './stat-reference.drizzle.dao';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  return { sut: new DrizzleStatReferenceDao(harness.db), harness, db: harness.db };
}

describe('DrizzleStatReferenceDao', () => {
  // Read-only over the real reference catalog — seeded once, never mutated, so no per-test cleanup.
  beforeAll(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
    await harness.seedStaticData();
  }, 120_000);

  afterAll(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('findRarityAttributes', () => {
    /**
     * The map is only complete relative to what is seeded, and nothing else checks the two agree.
     * A newly seeded attribute fails here rather than silently flattening to nothing on a live
     * capture.
     */
    it('should return an attribute pool where every game id has a stat-key mapping', async () => {
      const { sut } = await makeSut();

      const attributes = await sut.findRarityAttributes(
        Array.from({ length: 64 }, (_, index) => index + 1),
      );

      expect(attributes).toHaveLength(32);
      expect(
        attributes
          .filter((each) => statKeyForAttributeGameId(each.gameId) === undefined)
          .map((each) => `${each.gameId} ${each.name}`),
      ).toEqual([]);
    });
  });

  describe('findImbuementEffects', () => {
    /**
     * The row *is* the tier. `flatten()` used to assert these values were unseeded; they are, and
     * this is the assertion that keeps that claim from coming back.
     */
    it('should resolve each Strike tier to its own recorded value', async () => {
      const { sut } = await makeSut();

      const effects = await sut.findImbuementEffects([
        'strike:basic',
        'strike:intricate',
        'strike:powerful',
      ]);

      expect(effects).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ gameKey: 'strike:basic', effectKey: 'critDmg', value: 5 }),
          expect.objectContaining({ gameKey: 'strike:intricate', effectKey: 'critDmg', value: 15 }),
          expect.objectContaining({
            gameKey: 'strike:powerful',
            effectKey: 'critDmg',
            value: 40,
            // Flat across all three tiers, which is the whole reason the column exists.
            bonusEffectKey: 'critChance',
            bonusValue: 5,
          }),
        ]),
      );
    });

    it('should return nothing for an imbuement key that is not seeded', async () => {
      const { sut } = await makeSut();

      expect(await sut.findImbuementEffects(['strike:mythical'])).toEqual([]);
    });
  });
});
