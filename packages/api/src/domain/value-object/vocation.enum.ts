import { BadRequestException } from '@nestjs/common';

/**
 * Domain twin of the `Vocation` Postgres enum (`config/database/schemas/enums.schema.ts`). The
 * values must stay byte-identical — the mapper relies on it — but the declarations stay separate
 * because domain code never imports a Drizzle schema (gotcha #3). The shared `enumName` for DTOs is
 * `'Vocation'` (gotcha #2).
 */
export enum Vocation {
  KNIGHT = 'knight',
  PALADIN = 'paladin',
  SORCERER = 'sorcerer',
  DRUID = 'druid',
  MONK = 'monk',
}

export function vocationFromGameValue(value: string): Vocation {
  const vocation = (Object.values(Vocation) as string[]).find((member) => member === value);

  if (vocation === undefined) {
    throw new BadRequestException(`Unknown vocation "${value}"`);
  }

  return vocation as Vocation;
}

/**
 * The single-letter form the game uses for a vocation: the build code's `VOC` field, and the key
 * `nodes.json` files its five trees under. Declared once here so the code format and the reference
 * ingest cannot disagree about which letter is which vocation.
 */
const VOCATION_BY_CODE_LETTER: Readonly<Record<string, Vocation>> = {
  K: Vocation.KNIGHT,
  P: Vocation.PALADIN,
  S: Vocation.SORCERER,
  D: Vocation.DRUID,
  M: Vocation.MONK,
};

export const VOCATION_CODE_LETTERS = Object.keys(VOCATION_BY_CODE_LETTER);

export function vocationFromCodeLetter(letter: string): Vocation {
  const vocation = VOCATION_BY_CODE_LETTER[letter];

  if (vocation === undefined) {
    throw new BadRequestException(
      `"${letter}" is not a vocation letter (expected one of ${VOCATION_CODE_LETTERS.join(' ')})`,
    );
  }

  return vocation;
}

export function codeLetterForVocation(vocation: Vocation): string {
  const letter = VOCATION_CODE_LETTERS.find(
    (candidate) => VOCATION_BY_CODE_LETTER[candidate] === vocation,
  );

  if (letter === undefined) {
    throw new BadRequestException(`Vocation "${vocation}" has no build code letter`);
  }

  return letter;
}
