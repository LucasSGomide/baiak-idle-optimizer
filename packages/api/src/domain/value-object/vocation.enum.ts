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
