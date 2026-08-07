import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { mockCaptureListItemReadModelFactory } from '../../../application/dao/capture.dao.mock';
import { CaptureResponseDto } from './capture-response.dto';

/**
 * `@ApiProperty` writes its metadata onto the prototype under this key. Reading it back is what
 * proves `type` actually reached the schema, rather than that the decorator was written down.
 */
function schemaOf(dto: object, property: string): Record<string, unknown> {
  return (
    (Reflect.getMetadata('swagger/apiModelProperties', dto, property) as Record<string, unknown>) ??
    {}
  );
}

function makeSut() {
  const { mockCaptureListItemReadModel } = mockCaptureListItemReadModelFactory();

  const sut = CaptureResponseDto;

  return { sut, mockCaptureListItemReadModel };
}

describe('CaptureResponseDto', () => {
  describe('from', () => {
    it('should map the recorder generation onto the response', () => {
      const { sut, mockCaptureListItemReadModel } = makeSut();

      const dto = sut.from(mockCaptureListItemReadModel);

      expect(dto.userscriptVersion).toBe('2.7.0');
    });

    it('should map a capture recorded before userscript 2.7.0 to a null version', () => {
      const { sut, mockCaptureListItemReadModel } = makeSut();

      const dto = sut.from({ ...mockCaptureListItemReadModel, userscriptVersion: null });

      expect(dto.userscriptVersion).toBeNull();
    });
  });

  describe('nullable properties (gotcha #7)', () => {
    it('should state type: String beside nullable on the version', () => {
      const schema = schemaOf(CaptureResponseDto.prototype, 'userscriptVersion');

      expect(schema['type']).toBe(String);
      expect(schema['nullable']).toBe(true);
    });

    it('should emit a nullable string, never an object, into the committed OpenAPI document', () => {
      const document = JSON.parse(
        readFileSync(join(__dirname, '../../../../openapi.json'), 'utf8'),
      ) as {
        components: {
          schemas: Record<string, { properties: Record<string, Record<string, unknown>> }>;
        };
      };

      const property =
        document.components.schemas['CaptureResponseDto']?.properties['userscriptVersion'];

      // `nullable: true` alone makes Nest emit `"type": "object"`, which Orval turns into an
      // index-signature object on the web side — the trap this asserts against.
      expect(property?.['type']).toBe('string');
      expect(property?.['type']).not.toBe('object');
      expect(property?.['nullable']).toBe(true);
    });
  });
});
