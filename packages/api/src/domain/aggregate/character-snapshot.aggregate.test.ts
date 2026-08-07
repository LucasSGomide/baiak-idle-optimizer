import { BadRequestException } from '@nestjs/common';

import { EquipSlot } from '../value-object/equip-slot.enum';
import { ImbuementTier } from '../value-object/imbuement-tier.enum';
import { Tier } from '../value-object/tier.enum';
import { StatSource } from '../value-object/stat-source.enum';
import { Vocation } from '../value-object/vocation.enum';
import { mockCharacterSnapshotAggregateFactory } from './character-snapshot.aggregate.mock';
import type {
  CharacterSnapshotPropsType,
  StatReferenceValuesType,
} from './character-snapshot.aggregate';
import { CharacterSnapshot } from './character-snapshot.aggregate';

/** Empty by default — each test supplies only the reference values it is about. */
function reference(overrides?: Partial<StatReferenceValuesType>): StatReferenceValuesType {
  return {
    talentEffects: [],
    rarityAttributes: [],
    imbuementEffects: [],
    itemBaseStats: [],
    ...overrides,
  };
}

/**
 * The shared mock build: p_might at rank 10, p_aim at rank 5, a weapon rolling attribute 5 at
 * level 3 and attribute 18 at level 2, and two applied imbuements.
 */
function flattened(overrides?: Partial<StatReferenceValuesType>) {
  const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory();
  const report = mockCharacterSnapshot.flatten(reference(overrides));

  return { snapshot: mockCharacterSnapshot, stats: mockCharacterSnapshot.stats, report };
}

function makeSut(props?: { overrides?: Partial<CharacterSnapshotPropsType> }) {
  const mockProps: CharacterSnapshotPropsType = {
    gameId: 'any-game-id',
    name: 'any-name',
    vocation: Vocation.PALADIN,
    level: 120,
    capturedAt: new Date('2026-01-01T00:00:00.000Z'),
    skills: { distance: 95 },
    volatile: { exp: 1_000, gold: 500, stamina: 2_520 },
    talents: [
      { nodeGameKey: 'p_might', rank: 10 },
      { nodeGameKey: 'p_aim', rank: 5 },
    ],
    equipment: [
      {
        slot: EquipSlot.WEAPON,
        itemGameKey: 'falcon bow',
        tier: Tier.EPIC,
        attributes: [
          { attributeGameId: 5, level: 3 },
          { attributeGameId: 18, level: 2 },
        ],
        imbuements: [
          { imbuementGameId: 'strike', tier: ImbuementTier.POWERFUL, msRemaining: 7_200_000 },
          { imbuementGameId: 'vampirism', tier: ImbuementTier.INTRICATE, msRemaining: 3_600_000 },
        ],
      },
      {
        slot: EquipSlot.HELMET,
        itemGameKey: 'golden helmet',
        tier: Tier.COMMON,
        attributes: [],
        imbuements: [],
      },
    ],
    ...props?.overrides,
  };

  const sut = CharacterSnapshot.create(mockProps);

  return { sut, mockProps };
}

describe('CharacterSnapshot', () => {
  describe('create', () => {
    it('should build an instance with the given properties', () => {
      const { sut, mockProps } = makeSut();

      expect(sut.gameId).toBe(mockProps.gameId);
      expect(sut.name).toBe(mockProps.name);
      expect(sut.vocation).toBe(Vocation.PALADIN);
      expect(sut.level).toBe(120);
      expect(sut.talents).toHaveLength(2);
      expect(sut.equipment).toHaveLength(2);
    });

    it('should throw when the game id is empty', () => {
      expect(() => makeSut({ overrides: { gameId: ' ' } })).toThrow(BadRequestException);
    });

    it('should throw when the name is empty', () => {
      expect(() => makeSut({ overrides: { name: '' } })).toThrow(BadRequestException);
    });

    it('should throw when the level is below one', () => {
      expect(() => makeSut({ overrides: { level: 0 } })).toThrow(BadRequestException);
    });

    it('should throw when a talent rank is below one', () => {
      expect(() =>
        makeSut({ overrides: { talents: [{ nodeGameKey: 'p_might', rank: 0 }] } }),
      ).toThrow(BadRequestException);
    });
  });

  describe('buildHash', () => {
    it('should be order-independent across talents, equipment, attributes and imbuements', () => {
      const { sut, mockProps } = makeSut();

      const [firstPiece, secondPiece] = mockProps.equipment;
      const permuted = makeSut({
        overrides: {
          talents: [...mockProps.talents].reverse(),
          equipment: [
            secondPiece!,
            {
              ...firstPiece!,
              attributes: [...firstPiece!.attributes].reverse(),
              imbuements: [...firstPiece!.imbuements].reverse(),
            },
          ],
        },
      });

      expect(permuted.sut.buildHash).toBe(sut.buildHash);
    });

    it('should not change when volatile fields or imbuement time remaining change', () => {
      const { sut, mockProps } = makeSut();

      const refreshed = makeSut({
        overrides: {
          capturedAt: new Date('2026-02-01T00:00:00.000Z'),
          volatile: { exp: 9_999_999, gold: 1, stamina: 0 },
          equipment: mockProps.equipment.map((piece) => ({
            ...piece,
            imbuements: piece.imbuements.map((imbuement) => ({
              ...imbuement,
              msRemaining: imbuement.msRemaining - 60_000,
            })),
          })),
        },
      });

      expect(refreshed.sut.buildHash).toBe(sut.buildHash);
    });

    it('should change when a talent rank changes', () => {
      const { sut, mockProps } = makeSut();

      const respecced = makeSut({
        overrides: {
          talents: mockProps.talents.map((talent) =>
            talent.nodeGameKey === 'p_might' ? { ...talent, rank: 9 } : talent,
          ),
        },
      });

      expect(respecced.sut.buildHash).not.toBe(sut.buildHash);
    });

    it('should change when an equipment tier changes', () => {
      const { sut, mockProps } = makeSut();

      const upgraded = makeSut({
        overrides: {
          equipment: mockProps.equipment.map((piece) =>
            piece.slot === EquipSlot.WEAPON ? { ...piece, tier: Tier.LEGENDARY } : piece,
          ),
        },
      });

      expect(upgraded.sut.buildHash).not.toBe(sut.buildHash);
    });
  });

  describe('flatten', () => {
    it('should contribute value × rank for per-rank effects and the value once for notables', () => {
      const { stats } = flattened({
        talentEffects: [
          { nodeGameKey: 'p_might', effectKey: 'atkPct', value: 1.5, isPerRank: true },
          { nodeGameKey: 'p_aim', effectKey: 'critChance', value: 8, isPerRank: false },
        ],
      });

      expect(stats).toContainEqual({ statKey: 'atkPct', source: StatSource.TALENT, value: 15 });
      expect(stats).toContainEqual({ statKey: 'critChance', source: StatSource.TALENT, value: 8 });
    });

    it('should expand absorb_all and dmg_all into seven per-element entries each', () => {
      const { stats } = flattened({
        talentEffects: [
          { nodeGameKey: 'p_aim', effectKey: 'absorb_all', value: 2, isPerRank: false },
          { nodeGameKey: 'p_aim', effectKey: 'dmg_all', value: 3, isPerRank: false },
        ],
      });

      const absorb = stats.filter((each) => each.statKey.startsWith('absorb_'));
      const dmg = stats.filter((each) => each.statKey.startsWith('dmg_'));

      expect(absorb).toHaveLength(7);
      expect(dmg).toHaveLength(7);
      expect(absorb).toContainEqual({
        statKey: 'absorb_physical',
        source: StatSource.TALENT,
        value: 2,
      });
      expect(dmg).toContainEqual({ statKey: 'dmg_death', source: StatSource.TALENT, value: 3 });
    });

    it('should contribute perLevel × level for rolled attributes with source rarity_attr', () => {
      const { stats } = flattened({
        rarityAttributes: [
          { gameId: 5, name: 'Crit Chance', perLevel: 0.35 },
          { gameId: 18, name: 'Attack Speed', perLevel: 0.5 },
        ],
      });

      expect(stats).toContainEqual({
        statKey: 'critChance',
        source: StatSource.RARITY_ATTR,
        value: 0.35 * 3,
      });
      expect(stats).toContainEqual({
        statKey: 'attackSpeedPct',
        source: StatSource.RARITY_ATTR,
        value: 1,
      });
    });

    it('should key a rolled attribute on its game id, never on its display name', () => {
      const { stats } = flattened({
        // The name is deliberately nothing like the key. Deriving from a label is the defect.
        rarityAttributes: [{ gameId: 5, name: 'Whatever The Row Says', perLevel: 0.35 }],
      });

      expect(stats).toContainEqual({
        statKey: 'critChance',
        source: StatSource.RARITY_ATTR,
        value: 0.35 * 3,
      });
    });

    it('should expand Protect All into one absorb entry per element', () => {
      const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory({
        equipment: [
          {
            slot: EquipSlot.HELMET,
            itemGameKey: 'golden helmet',
            tier: Tier.RARE,
            attributes: [{ attributeGameId: 11, level: 4 }],
            imbuements: [],
          },
        ],
      });

      mockCharacterSnapshot.flatten(
        reference({ rarityAttributes: [{ gameId: 11, name: 'Protect All', perLevel: 0.17 }] }),
      );

      const absorb = mockCharacterSnapshot.stats.filter((each) =>
        each.statKey.startsWith('absorb_'),
      );

      expect(absorb).toHaveLength(7);
      expect(absorb).toContainEqual({
        statKey: 'absorb_fire',
        source: StatSource.RARITY_ATTR,
        value: 0.17 * 4,
      });
    });

    it('should report an attribute with no stat-key mapping rather than guessing one', () => {
      const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory({
        equipment: [
          {
            slot: EquipSlot.HELMET,
            itemGameKey: 'golden helmet',
            tier: Tier.RARE,
            attributes: [{ attributeGameId: 404, level: 2 }],
            imbuements: [],
          },
        ],
      });

      const report = mockCharacterSnapshot.flatten(
        reference({ rarityAttributes: [{ gameId: 404, name: 'Newly Seeded', perLevel: 1 }] }),
      );

      expect(report.unmappedAttributeGameIds).toEqual([404]);
      expect(report.unknownAttributeGameIds).toEqual([]);
      expect(mockCharacterSnapshot.stats).toEqual([]);
    });

    it('should contribute item base stats with source item_base', () => {
      const { stats } = flattened({
        itemBaseStats: [
          { itemGameKey: 'falcon bow', statKey: 'atk', value: 48 },
          { itemGameKey: 'falcon bow', statKey: 'skills.distance', value: 3 },
        ],
      });

      expect(stats).toContainEqual({ statKey: 'atk', source: StatSource.ITEM_BASE, value: 48 });
      expect(stats).toContainEqual({
        statKey: 'skills.distance',
        source: StatSource.ITEM_BASE,
        value: 3,
      });
    });

    it('should carry a StatSource on every entry', () => {
      const { stats } = flattened({
        talentEffects: [
          { nodeGameKey: 'p_might', effectKey: 'atkPct', value: 1.5, isPerRank: true },
        ],
        rarityAttributes: [{ gameId: 5, name: 'Crit Chance', perLevel: 0.35 }],
        itemBaseStats: [{ itemGameKey: 'falcon bow', statKey: 'atk', value: 48 }],
      });

      expect(stats).toHaveLength(3);
      expect(stats.map((each) => each.source).sort()).toEqual(
        [StatSource.ITEM_BASE, StatSource.RARITY_ATTR, StatSource.TALENT].sort(),
      );
    });

    it('should contribute the recorded tier’s value with source imbuement', () => {
      const { stats } = flattened({
        imbuementEffects: [
          {
            gameKey: 'strike:powerful',
            effectKey: 'critDmg',
            value: 40,
            bonusEffectKey: null,
            bonusValue: null,
          },
        ],
      });

      expect(stats).toContainEqual({
        statKey: 'critDmg',
        source: StatSource.IMBUEMENT,
        value: 40,
      });
    });

    it.each([
      [ImbuementTier.BASIC, 5],
      [ImbuementTier.INTRICATE, 15],
      [ImbuementTier.POWERFUL, 40],
    ])('should take Strike at %s as the row’s own %i, with no tier arithmetic', (tier, value) => {
      const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory({
        equipment: [
          {
            slot: EquipSlot.WEAPON,
            itemGameKey: 'crossbow',
            tier: Tier.EPIC,
            attributes: [],
            imbuements: [{ imbuementGameId: 'strike', tier, msRemaining: 1 }],
          },
        ],
      });

      mockCharacterSnapshot.flatten(
        reference({
          imbuementEffects: [
            {
              gameKey: `strike:${tier}`,
              effectKey: 'critDmg',
              value,
              bonusEffectKey: null,
              bonusValue: null,
            },
          ],
        }),
      );

      expect(mockCharacterSnapshot.stats).toEqual([
        { statKey: 'critDmg', source: StatSource.IMBUEMENT, value },
      ]);
    });

    it('should contribute an imbuement’s tier-independent bonus effect as well', () => {
      const { stats } = flattened({
        imbuementEffects: [
          {
            gameKey: 'strike:powerful',
            effectKey: 'critDmg',
            value: 40,
            // Flat across all three tiers — the only reason the column exists.
            bonusEffectKey: 'critChance',
            bonusValue: 5,
          },
        ],
      });

      expect(stats).toContainEqual({
        statKey: 'critChance',
        source: StatSource.IMBUEMENT,
        value: 5,
      });
    });

    it('should report an applied imbuement the reference bundle does not know', () => {
      const { stats, report } = flattened();

      // The mock build wears strike:powerful and vampirism:intricate, neither supplied above.
      expect(report.unknownImbuementGameKeys).toEqual(['strike:powerful', 'vampirism:intricate']);
      expect(stats.filter((each) => each.source === StatSource.IMBUEMENT)).toEqual([]);
    });

    it('should sum an imbuement into the same key as talents and rolled attributes', () => {
      const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory({
        equipment: [
          {
            slot: EquipSlot.WEAPON,
            itemGameKey: 'crossbow',
            tier: Tier.EPIC,
            attributes: [{ attributeGameId: 6, level: 1 }],
            imbuements: [
              { imbuementGameId: 'strike', tier: ImbuementTier.POWERFUL, msRemaining: 1 },
            ],
          },
        ],
      });

      mockCharacterSnapshot.flatten(
        reference({
          talentEffects: [
            { nodeGameKey: 'p_might', effectKey: 'critDmg', value: 0.45, isPerRank: true },
          ],
          rarityAttributes: [{ gameId: 6, name: 'Crit Damage', perLevel: 1.5 }],
          imbuementEffects: [
            {
              gameKey: 'strike:powerful',
              effectKey: 'critDmg',
              value: 40,
              bonusEffectKey: null,
              bonusValue: null,
            },
          ],
        }),
      );

      // Three sources, three explainable entries, one additive total. Whether crit damage really
      // stacks additively is roadmap 40's question — the vector states the sources either way.
      const critDmg = mockCharacterSnapshot.stats.filter((each) => each.statKey === 'critDmg');

      expect(critDmg.map((each) => each.source).sort()).toEqual(
        [StatSource.IMBUEMENT, StatSource.RARITY_ATTR, StatSource.TALENT].sort(),
      );
      expect(critDmg.reduce((total, each) => total + each.value, 0)).toBe(0.45 * 10 + 1.5 + 40);
    });

    it('should keep the same stat key from two sources as two entries', () => {
      const { stats } = flattened({
        talentEffects: [
          { nodeGameKey: 'p_aim', effectKey: 'critChance', value: 4, isPerRank: false },
        ],
        rarityAttributes: [{ gameId: 5, name: 'Crit Chance', perLevel: 0.35 }],
      });

      expect(stats.filter((each) => each.statKey === 'critChance')).toEqual(
        expect.arrayContaining([
          { statKey: 'critChance', source: StatSource.TALENT, value: 4 },
          { statKey: 'critChance', source: StatSource.RARITY_ATTR, value: 0.35 * 3 },
        ]),
      );
      expect(stats.filter((each) => each.statKey === 'critChance')).toHaveLength(2);
    });

    it('should sum repeated contributions into one entry per stat key and source', () => {
      const { stats } = flattened({
        talentEffects: [
          { nodeGameKey: 'p_might', effectKey: 'atkPct', value: 1.5, isPerRank: true },
          { nodeGameKey: 'p_aim', effectKey: 'atkPct', value: 1, isPerRank: true },
        ],
      });

      expect(stats.filter((each) => each.statKey === 'atkPct')).toEqual([
        { statKey: 'atkPct', source: StatSource.TALENT, value: 1.5 * 10 + 1 * 5 },
      ]);
    });

    it('should report an attribute the reference bundle does not know rather than guessing', () => {
      const { stats, report } = flattened({
        rarityAttributes: [{ gameId: 5, name: 'Crit Chance', perLevel: 0.35 }],
      });

      // Attribute 18 is rolled on the mock weapon but absent from the reference values.
      expect(report.unknownAttributeGameIds).toEqual([18]);
      expect(stats.filter((each) => each.source === StatSource.RARITY_ATTR)).toHaveLength(1);
    });

    /**
     * Roadmap 38 gap B. Every crit-related thing the game sends, put through flattening at once, so
     * that what survives and what does not is stated rather than assumed. Two of these are the
     * finding:
     *
     * - the rarity attribute is literally named `Crit Damage` and used to flatten to `critDamage`
     *   while talents and item attributes spell the same concept `critDmg`. **Fixed by roadmap 48**:
     *   all three sources now land on `critDmg` and sum.
     * - the imbuement was **dropped entirely** (roadmap 02 gap), and Strike is by far the largest
     *   crit-damage source on the paladin's build — the wiki puts it at +40% at `powerful` against
     *   the 4.5 + 1.5 the snapshot did record. **Also fixed by roadmap 48**, along with the flat
     *   `critChance` +5 Strike carries at every tier.
     */
    it('should flatten crit damage from all three sources under one key', () => {
      const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory({
        equipment: [
          {
            slot: EquipSlot.WEAPON,
            itemGameKey: 'crossbow',
            tier: Tier.EPIC,
            attributes: [
              { attributeGameId: 5, level: 2 },
              { attributeGameId: 6, level: 1 },
            ],
            imbuements: [
              { imbuementGameId: 'strike', tier: ImbuementTier.POWERFUL, msRemaining: 7_200_000 },
            ],
          },
        ],
      });

      mockCharacterSnapshot.flatten(
        reference({
          talentEffects: [
            { nodeGameKey: 'p_aim', effectKey: 'critChance', value: 0.5, isPerRank: true },
            { nodeGameKey: 'p_might', effectKey: 'critDmg', value: 0.45, isPerRank: true },
          ],
          rarityAttributes: [
            { gameId: 5, name: 'Crit Chance', perLevel: 0.35 },
            { gameId: 6, name: 'Crit Damage', perLevel: 1.5 },
          ],
          imbuementEffects: [
            {
              gameKey: 'strike:powerful',
              effectKey: 'critDmg',
              value: 40,
              bonusEffectKey: 'critChance',
              bonusValue: 5,
            },
          ],
          itemBaseStats: [{ itemGameKey: 'crossbow', statKey: 'critDmg', value: 2 }],
        }),
      );

      const keys = mockCharacterSnapshot.stats.map((each) => each.statKey);

      expect(mockCharacterSnapshot.stats).toEqual(
        expect.arrayContaining([
          { statKey: 'critChance', source: StatSource.TALENT, value: 0.5 * 5 },
          { statKey: 'critDmg', source: StatSource.TALENT, value: 0.45 * 10 },
          { statKey: 'critChance', source: StatSource.RARITY_ATTR, value: 0.35 * 2 },
          { statKey: 'critDmg', source: StatSource.RARITY_ATTR, value: 1.5 },
          { statKey: 'critDmg', source: StatSource.ITEM_BASE, value: 2 },
          { statKey: 'critDmg', source: StatSource.IMBUEMENT, value: 40 },
          { statKey: 'critChance', source: StatSource.IMBUEMENT, value: 5 },
        ]),
      );

      // The collision, stated as an assertion: the old camel-cased spelling is gone for good.
      expect(keys).not.toContain('critDamage');
      expect(new Set(keys)).toEqual(new Set(['critChance', 'critDmg']));

      // Strike is now the largest term rather than an absent one — the finding, closed.
      const critDmg = mockCharacterSnapshot.stats.filter((each) => each.statKey === 'critDmg');
      expect(critDmg.reduce((total, each) => total + each.value, 0)).toBe(4.5 + 1.5 + 2 + 40);
      expect(keys).toHaveLength(7);
    });

    it('should hold no stats until it has been flattened', () => {
      const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory();

      expect(mockCharacterSnapshot.stats).toEqual([]);
    });

    it('should replace the vector on a re-flatten rather than adding to it', () => {
      const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory();
      const effects = reference({
        talentEffects: [
          { nodeGameKey: 'p_might', effectKey: 'atkPct', value: 1.5, isPerRank: true },
        ],
      });

      mockCharacterSnapshot.flatten(effects);
      mockCharacterSnapshot.flatten(effects);

      expect(mockCharacterSnapshot.stats).toEqual([
        { statKey: 'atkPct', source: StatSource.TALENT, value: 15 },
      ]);
    });
  });
});
