import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PlannerObjective } from '../../../domain/value-object/planner-objective.enum';
import { TargetContextKind } from '../../../domain/value-object/target-context-kind.enum';
import { TargetVariant } from '../../../domain/value-object/target-variant.enum';
import { TargetCatalogResponseDto, TargetContextResponseDto } from './target-context-response.dto';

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

describe('TargetContextResponseDto', () => {
  describe('exposed enums (gotcha #2)', () => {
    it('should declare enumName on kind, matching the domain values', () => {
      const schema = schemaOf(TargetContextResponseDto.prototype, 'kind');

      expect(schema['enumName']).toBe('TargetContextKind');
      expect(schema['enum']).toEqual(Object.values(TargetContextKind));
      expect(Object.values(TargetContextKind)).toEqual([
        'none',
        'hunt',
        'stage_boss',
        'boss_run',
        'pvp',
      ]);
    });

    it('should declare enumName on the objective list, matching the domain values', () => {
      const schema = schemaOf(TargetCatalogResponseDto.prototype, 'objectives');

      expect(schema['enumName']).toBe('PlannerObjective');
      expect(schema['isArray']).toBe(true);
      // Nest flattens an enum array into `items`, so the values are asserted there.
      expect(schema['items']).toEqual({ type: 'string', enum: Object.values(PlannerObjective) });
      expect(Object.values(PlannerObjective)).toEqual([
        'dps',
        'sustain',
        'ehp',
        'xp_per_hour',
        'gold_per_hour',
      ]);
    });

    it('should declare enumName on the variant list, matching the domain values', () => {
      const schema = schemaOf(TargetCatalogResponseDto.prototype, 'variants');

      expect(schema['enumName']).toBe('TargetVariant');
      expect(schema['items']).toEqual({ type: 'string', enum: Object.values(TargetVariant) });
    });
  });

  describe('nullable properties (gotcha #7)', () => {
    it.each([
      ['expectedFightDurationMs', Number],
      ['spawnCadenceMs', Number],
      ['maxKillsPerHour', Number],
      ['stageBossKey', String],
    ])('should state the type of the nullable %s', (property, type) => {
      const schema = schemaOf(TargetContextResponseDto.prototype, property);

      expect(schema['nullable']).toBe(true);
      expect(schema['type']).toBe(type);
    });
  });

  describe('architecture', () => {
    it('should import nothing from config/database/schemas (gotcha #3)', () => {
      const source = readFileSync(join(__dirname, 'target-context-response.dto.ts'), 'utf8');

      expect(source).not.toMatch(/config\/database\/schemas/);
    });
  });
});
