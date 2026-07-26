import { BadRequestException } from '@nestjs/common';

import { EquipSlot } from '../value-object/equip-slot.enum';
import { ImbuementTier } from '../value-object/imbuement-tier.enum';
import { Tier } from '../value-object/tier.enum';
import { Vocation } from '../value-object/vocation.enum';
import type { CharacterSnapshotPropsType } from './character-snapshot.aggregate';
import { CharacterSnapshot } from './character-snapshot.aggregate';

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
});
