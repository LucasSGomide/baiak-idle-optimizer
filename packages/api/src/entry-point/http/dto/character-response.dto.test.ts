import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { mockCharacterReadModelFactory } from '../../../application/dao/character.dao.mock';
import { StatSource } from '../../../domain/value-object/stat-source.enum';
import { Vocation } from '../../../domain/value-object/vocation.enum';
import { CharacterResponseDto } from './character-response.dto';

function makeSut() {
  const { mockCharacterReadModel } = mockCharacterReadModelFactory();

  const sut = CharacterResponseDto;

  return { sut, mockCharacterReadModel };
}

describe('CharacterResponseDto', () => {
  describe('from', () => {
    it('should map the read model into the nested response shape', () => {
      const { sut, mockCharacterReadModel } = makeSut();

      const dto = sut.from(mockCharacterReadModel);

      expect(dto.gameId).toBe('any-game-id');
      expect(dto.vocation).toBe(Vocation.PALADIN);
      expect(dto.snapshot?.level).toBe(120);
      expect(dto.snapshot?.talents[0]).toEqual(
        expect.objectContaining({ nodeGameKey: 'p_might', rank: 10 }),
      );
      expect(dto.snapshot?.equipment[0]?.imbuements[0]?.imbuementGameId).toBe('vampirism');
      expect(dto.snapshot?.stats[0]?.source).toBe(StatSource.TALENT);
    });

    it('should carry both snapshot timestamps through as distinct fields', () => {
      const { sut, mockCharacterReadModel } = makeSut();

      const dto = sut.from(mockCharacterReadModel);

      // The mock deliberately sets them a day apart — equal values would prove nothing about
      // which field was read.
      expect(dto.snapshot?.capturedAt).toEqual(new Date('2026-01-01T00:00:00.000Z'));
      expect(dto.snapshot?.lastSeenAt).toEqual(new Date('2026-01-02T00:00:00.000Z'));
    });

    it('should map a character without snapshots to a null snapshot', () => {
      const { sut, mockCharacterReadModel } = makeSut();

      const dto = sut.from({ ...mockCharacterReadModel, snapshot: null });

      expect(dto.snapshot).toBeNull();
    });
  });

  describe('architecture', () => {
    it('should import nothing from config/database/schemas (gotcha #3)', () => {
      const source = readFileSync(join(__dirname, 'character-response.dto.ts'), 'utf8');

      expect(source).not.toMatch(/from\s+['"][^'"]*config\/database\/schemas[^'"]*['"]/);
      expect(source).not.toMatch(/from\s+['"]drizzle-orm[^'"]*['"]/);
    });
  });
});
