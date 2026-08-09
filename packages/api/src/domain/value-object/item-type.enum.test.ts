import { EquipSlot } from './equip-slot.enum';
import { ItemType, itemTypesFor } from './item-type.enum';
import { Vocation } from './vocation.enum';

type MakeSutPropsType = {
  overrides?: Partial<Parameters<typeof itemTypesFor>[0]>;
};

/** A shield: gear with a slot, no weapon type and a vocation restriction. */
function makeSut(props?: MakeSutPropsType) {
  const mockItem = {
    slot: EquipSlot.SHIELD as EquipSlot | null,
    wt: null as string | null,
    vocs: [Vocation.KNIGHT] as readonly Vocation[] | null,
    ...props?.overrides,
  };

  return { sut: itemTypesFor, mockItem };
}

describe('itemTypesFor', () => {
  describe('a wand, which is a rod in a druid’s hands', () => {
    it('should classify a wand both caster vocations can hold as both', () => {
      const { sut, mockItem } = makeSut({
        overrides: {
          slot: EquipSlot.WEAPON,
          wt: 'wand',
          vocs: [Vocation.SORCERER, Vocation.DRUID],
        },
      });

      expect(sut(mockItem)).toEqual([ItemType.WAND, ItemType.ROD]);
    });

    it.each([
      [Vocation.SORCERER, [ItemType.WAND]],
      [Vocation.DRUID, [ItemType.ROD]],
    ])('should classify a %s-only wand as just its own', (vocation, expected) => {
      const { sut, mockItem } = makeSut({
        overrides: { slot: EquipSlot.WEAPON, wt: 'wand', vocs: [vocation] },
      });

      expect(sut(mockItem)).toEqual(expected);
    });

    it('should treat a wand no vocation is stated for as usable by both — null means any', () => {
      const { sut, mockItem } = makeSut({
        overrides: { slot: EquipSlot.WEAPON, wt: 'wand', vocs: null },
      });

      expect(sut(mockItem)).toEqual([ItemType.WAND, ItemType.ROD]);
    });
  });

  describe('the five weapon types that mean one thing', () => {
    it.each([
      ['sword', ItemType.SWORD],
      ['axe', ItemType.AXE],
      ['club', ItemType.CLUB],
      ['distance', ItemType.DISTANCE],
      ['fist', ItemType.FIST],
    ])('should map %s straight through', (wt, expected) => {
      const { sut, mockItem } = makeSut({ overrides: { slot: EquipSlot.WEAPON, wt } });

      expect(sut(mockItem)).toEqual([expected]);
    });
  });

  describe('everything decided by the slot', () => {
    it.each([
      [EquipSlot.SHIELD, ItemType.SHIELD],
      [EquipSlot.HELMET, ItemType.HELMET],
      [EquipSlot.ARMOR, ItemType.ARMOR],
      [EquipSlot.LEGS, ItemType.LEGS],
      [EquipSlot.BOOTS, ItemType.BOOTS],
      [EquipSlot.AMULET, ItemType.AMULET],
      [EquipSlot.RING, ItemType.RING],
      [EquipSlot.AMMO, ItemType.AMMO],
    ])('should classify a %s with no weapon type as its slot', (slot, expected) => {
      const { sut, mockItem } = makeSut({ overrides: { slot } });

      expect(sut(mockItem)).toEqual([expected]);
    });

    it('should classify an item with no slot at all as sellable', () => {
      const { sut, mockItem } = makeSut({ overrides: { slot: null, vocs: null } });

      expect(sut(mockItem)).toEqual([ItemType.SELLABLE]);
    });
  });

  describe('never empty — a type no filter can reach is a drop nobody can find', () => {
    it('should fall back to the slot when the weapon type is one the catalog has not shipped yet', () => {
      const { sut, mockItem } = makeSut({
        overrides: { slot: EquipSlot.HELMET, wt: 'any-unknown-weapon-type' },
      });

      expect(sut(mockItem)).toEqual([ItemType.HELMET]);
    });

    it.each([EquipSlot.TRINKET, EquipSlot.WEAPON])(
      'should fall back to sellable on %s, the two slots that name no type',
      (slot) => {
        const { sut, mockItem } = makeSut({ overrides: { slot } });

        expect(sut(mockItem)).toEqual([ItemType.SELLABLE]);
      },
    );

    it('should still answer for a wand neither caster can hold', () => {
      const { sut, mockItem } = makeSut({
        overrides: { slot: EquipSlot.WEAPON, wt: 'wand', vocs: [Vocation.KNIGHT] },
      });

      expect(sut(mockItem)).toEqual([ItemType.WAND, ItemType.ROD]);
    });
  });
});
