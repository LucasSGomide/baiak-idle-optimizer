import { IntegrationTestSetup } from '../../config/database/integration-test.setup';
import { Element } from '../../domain/value-object/element.enum';
import { DrizzleTargetReferenceDao } from './target-reference.drizzle.dao';
import {
  SEED_MONSTER_MULT,
  seedHuntWithPoolFactory,
  seedMonsterWithResistsFactory,
  seedSnapshotWithMultipliersFactory,
} from './target-reference.drizzle.dao.integration.mock';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  return { sut: new DrizzleTargetReferenceDao(harness.db), harness, db: harness.db };
}

const TROLL_RESISTS = { energy: 20, earth: -10, holy: 10, death: -10 };

describe('DrizzleTargetReferenceDao', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('findMonster', () => {
    it('should return the monster with all seven resist rows', async () => {
      const { sut, db } = await makeSut();
      const { seedSnapshotId } = await seedSnapshotWithMultipliersFactory(db);
      const { seedMonsterId } = await seedMonsterWithResistsFactory(db, seedSnapshotId, {
        gameKey: 'troll',
        name: 'Troll',
        hp: 50,
        exp: 20,
        dmgMin: 0,
        dmgMax: 15,
        resists: TROLL_RESISTS,
      });

      const found = await sut.findMonster(seedMonsterId);

      expect(found?.name).toBe('Troll');
      expect(found?.hp).toBe(50);
      expect(found?.dmgMax).toBe(15);
      expect(found?.resists).toHaveLength(7);
      expect(found?.resists.find((resist) => resist.element === Element.ENERGY)?.value).toBe(20);
      expect(found?.resists.find((resist) => resist.element === Element.EARTH)?.value).toBe(-10);
    });

    it('should shape the abilities blob into the fields the damage mix is computed from', async () => {
      const { sut, db } = await makeSut();
      const { seedSnapshotId } = await seedSnapshotWithMultipliersFactory(db);
      const { seedMonsterId } = await seedMonsterWithResistsFactory(db, seedSnapshotId, {
        gameKey: 'dragon',
        name: 'Dragon',
        hp: 1000,
        exp: 700,
        abilities: [
          { element: 'fire', min: 60, max: 140, chance: 15, interval: 2000, effect: 7 },
          { element: 'healing', min: 40, max: 70, chance: 15, interval: 2000 },
          { notAnAbility: true },
        ],
      });

      const found = await sut.findMonster(seedMonsterId);

      // The malformed entry is dropped; `healing` survives here and the domain drops it later.
      expect(found?.abilities).toEqual([
        { element: 'fire', min: 60, max: 140, chance: 15, intervalMs: 2000 },
        { element: 'healing', min: 40, max: 70, chance: 15, intervalMs: 2000 },
      ]);
    });

    it('should return undefined for an id no monster carries', async () => {
      const { sut } = await makeSut();

      expect(await sut.findMonster(404)).toBeUndefined();
    });
  });

  describe('findHunt', () => {
    it('should return the pool in source order with its weights, maxAlive and spawnMs', async () => {
      const { sut, db } = await makeSut();
      const { seedSnapshotId } = await seedSnapshotWithMultipliersFactory(db);
      const { seedMonsterId: trollId } = await seedMonsterWithResistsFactory(db, seedSnapshotId, {
        gameKey: 'troll',
        name: 'Troll',
        hp: 50,
        exp: 20,
        resists: TROLL_RESISTS,
      });
      const { seedMonsterId: swampId } = await seedMonsterWithResistsFactory(db, seedSnapshotId, {
        gameKey: 'swamp_troll',
        name: 'Swamp Troll',
        hp: 150,
        exp: 40,
      });
      const { seedHuntId } = await seedHuntWithPoolFactory(db, seedSnapshotId, {
        gameKey: 'troll-cave',
        name: 'Troll Cave',
        maxAlive: 4,
        spawnMs: 2200,
        pool: [{ monsterId: trollId, weight: 3 }, { monsterId: swampId }],
      });

      const found = await sut.findHunt(seedHuntId);

      expect(found?.name).toBe('Troll Cave');
      expect(found?.maxAlive).toBe(4);
      expect(found?.spawnMs).toBe(2200);
      expect(found?.bossMonsterId).toBeNull();
      expect(found?.bossGameKey).toBeNull();
      expect(found?.monsters.map((entry) => entry.monster.gameKey)).toEqual([
        'troll',
        'swamp_troll',
      ]);
      expect(found?.monsters.map((entry) => entry.weight)).toEqual([3, null]);
      expect(found?.monsters[0]?.monster.resists).toHaveLength(7);
    });

    it('should carry the stage boss when the hunt declares one', async () => {
      const { sut, db } = await makeSut();
      const { seedSnapshotId } = await seedSnapshotWithMultipliersFactory(db);
      const { seedMonsterId: elfId } = await seedMonsterWithResistsFactory(db, seedSnapshotId, {
        gameKey: 'elf',
        name: 'Elf',
        hp: 100,
        exp: 30,
      });
      const { seedMonsterId: scoutId } = await seedMonsterWithResistsFactory(db, seedSnapshotId, {
        gameKey: 'elf_scout',
        name: 'Elf Scout',
        hp: 200,
        exp: 60,
      });
      const { seedHuntId } = await seedHuntWithPoolFactory(db, seedSnapshotId, {
        gameKey: 'elf-lair',
        name: 'Elf',
        bossMonsterId: scoutId,
        pool: [{ monsterId: elfId }, { monsterId: scoutId }],
      });

      const found = await sut.findHunt(seedHuntId);

      expect(found?.bossMonsterId).toBe(scoutId);
      expect(found?.bossGameKey).toBe('elf_scout');
      expect(found?.bossName).toBe('Elf Scout');
    });

    it('should return undefined for an id no hunt carries', async () => {
      const { sut } = await makeSut();

      expect(await sut.findHunt(404)).toBeUndefined();
    });
  });

  describe('findLatestMultipliers', () => {
    it('should return the snapshot’s monster_mult verbatim', async () => {
      const { sut, db } = await makeSut();
      const { seedSnapshotId } = await seedSnapshotWithMultipliersFactory(db);

      const found = await sut.findLatestMultipliers();

      expect(found?.snapshotId).toBe(seedSnapshotId);
      expect(found?.monsterMult).toEqual(SEED_MONSTER_MULT);
    });

    it('should return the newest snapshot when more than one has been seeded', async () => {
      const { sut, db } = await makeSut();
      await seedSnapshotWithMultipliersFactory(db, { sha256: 'd'.repeat(64) });
      const { seedSnapshotId } = await seedSnapshotWithMultipliersFactory(db, {
        sha256: 'e'.repeat(64),
        monsterMult: { config: { monster: { hp: 400, atk: 200, def: 150, exp: 100 } } },
      });

      const found = await sut.findLatestMultipliers();

      expect(found?.snapshotId).toBe(seedSnapshotId);
      expect(found?.monsterMult).toEqual({
        config: { monster: { hp: 400, atk: 200, def: 150, exp: 100 } },
      });
    });

    it('should return undefined when nothing has been seeded', async () => {
      const { sut } = await makeSut();

      expect(await sut.findLatestMultipliers()).toBeUndefined();
    });
  });

  describe('listTargets', () => {
    it('should list every hunt with its stage boss, so the front-end hardcodes nothing', async () => {
      const { sut, db } = await makeSut();
      const { seedSnapshotId } = await seedSnapshotWithMultipliersFactory(db);
      const { seedMonsterId: scoutId } = await seedMonsterWithResistsFactory(db, seedSnapshotId, {
        gameKey: 'elf_scout',
        name: 'Elf Scout',
        hp: 200,
        exp: 60,
      });
      await seedHuntWithPoolFactory(db, seedSnapshotId, {
        gameKey: 'elf-lair',
        name: 'Elf',
        minLevel: 8,
        bossMonsterId: scoutId,
        pool: [{ monsterId: scoutId }],
      });
      await seedHuntWithPoolFactory(db, seedSnapshotId, {
        gameKey: 'troll-cave',
        name: 'Troll Cave',
        minLevel: 1,
        pool: [],
      });

      const targets = await sut.listTargets();

      expect(targets).toEqual([
        {
          huntId: expect.any(Number),
          huntKey: 'troll-cave',
          huntName: 'Troll Cave',
          minLevel: 1,
          stageBossMonsterId: null,
          stageBossName: null,
        },
        {
          huntId: expect.any(Number),
          huntKey: 'elf-lair',
          huntName: 'Elf',
          minLevel: 8,
          stageBossMonsterId: scoutId,
          stageBossName: 'Elf Scout',
        },
      ]);
    });
  });
});
