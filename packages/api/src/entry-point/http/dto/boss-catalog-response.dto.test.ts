import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { BossRarity } from '../../../domain/value-object/boss-rarity.enum';
import { Element } from '../../../domain/value-object/element.enum';
import { EquipSlot } from '../../../domain/value-object/equip-slot.enum';
import { ItemType } from '../../../domain/value-object/item-type.enum';
import { Tier } from '../../../domain/value-object/tier.enum';
import { Vocation } from '../../../domain/value-object/vocation.enum';
import {
  BossLootItemResponseDto,
  BossLootResponseDto,
  BossResistResponseDto,
  BossResponseDto,
} from './boss-catalog-response.dto';

/**
 * `@ApiProperty` writes its metadata onto the prototype under this key. Reading it back is what
 * proves `enumName` actually reached the schema, rather than that the decorator was written down.
 */
function schemaOf(dto: object, property: string): Record<string, unknown> {
  return (
    (Reflect.getMetadata('swagger/apiModelProperties', dto, property) as Record<string, unknown>) ??
    {}
  );
}

describe('BossResponseDto', () => {
  describe('exposed enums (gotcha #2)', () => {
    it('should declare enumName on rarity, matching the domain values', () => {
      const schema = schemaOf(BossResponseDto.prototype, 'rarity');

      expect(schema['enumName']).toBe('BossRarity');
      expect(schema['enum']).toEqual(Object.values(BossRarity));
      expect(Object.values(BossRarity)).toEqual(['bane', 'archfoe', 'nemesis']);
    });

    it('should declare enumName on the dealt element list, matching the domain values', () => {
      const schema = schemaOf(BossResponseDto.prototype, 'deals');

      expect(schema['enumName']).toBe('Element');
      expect(schema['isArray']).toBe(true);
      // Nest flattens an enum array into `items`, so the values are asserted there.
      expect(schema['items']).toEqual({ type: 'string', enum: Object.values(Element) });
    });

    it('should declare enumName on a resist row’s element', () => {
      const schema = schemaOf(BossResistResponseDto.prototype, 'element');

      expect(schema['enumName']).toBe('Element');
      expect(schema['enum']).toEqual(Object.values(Element));
    });
  });

  describe('nullable properties (gotcha #7)', () => {
    it.each(['summonCount', 'dmgMin', 'dmgMax'])(
      'should state the type of the nullable %s',
      (property) => {
        const schema = schemaOf(BossResponseDto.prototype, property);

        expect(schema['nullable']).toBe(true);
        expect(schema['type']).toBe(Number);
      },
    );
  });

  describe('the drop percent denominator', () => {
    it('should say the denominator is derived from the data rather than documented', () => {
      const description = schemaOf(BossLootResponseDto.prototype, 'dropPercent')['description'];

      expect(description).toMatch(/derived from the seeded data/);
      expect(description).toMatch(/not documented by the game/);
    });

    it('should no longer claim the loot key is never joined to the item catalog', () => {
      const itemKey = schemaOf(BossLootResponseDto.prototype, 'itemKey')['description'];
      const chance = schemaOf(BossLootResponseDto.prototype, 'chance')['description'];

      expect(itemKey).not.toMatch(/never joined/);
      expect(chance).not.toMatch(/never joined/);
    });
  });

  describe('the loot item’s exposed enums (gotcha #2)', () => {
    it('should reuse the shared EquipSlot name rather than inlining a second one', () => {
      const schema = schemaOf(BossLootItemResponseDto.prototype, 'slot');

      expect(schema['enumName']).toBe('EquipSlot');
      expect(schema['enum']).toEqual(Object.values(EquipSlot));
      expect(schema['nullable']).toBe(true);
    });

    it('should reuse the shared Tier name', () => {
      const schema = schemaOf(BossLootItemResponseDto.prototype, 'tier');

      expect(schema['enumName']).toBe('Tier');
      expect(schema['enum']).toEqual(Object.values(Tier));
      expect(schema['nullable']).toBe(true);
    });

    it('should declare enumName on the item type list, matching the domain values', () => {
      const schema = schemaOf(BossLootItemResponseDto.prototype, 'itemTypes');

      expect(schema['enumName']).toBe('ItemType');
      expect(schema['isArray']).toBe(true);
      expect(schema['items']).toEqual({ type: 'string', enum: Object.values(ItemType) });
    });

    it('should reuse the shared Vocation name on the vocation list', () => {
      const schema = schemaOf(BossLootItemResponseDto.prototype, 'vocs');

      expect(schema['enumName']).toBe('Vocation');
      expect(schema['isArray']).toBe(true);
      expect(schema['items']).toEqual({ type: 'string', enum: Object.values(Vocation) });
    });
  });

  describe('architecture', () => {
    it('should import nothing from config/database/schemas (gotcha #3)', () => {
      const source = readFileSync(join(__dirname, 'boss-catalog-response.dto.ts'), 'utf8');

      expect(source).not.toMatch(/config\/database\/schemas/);
    });
  });
});
