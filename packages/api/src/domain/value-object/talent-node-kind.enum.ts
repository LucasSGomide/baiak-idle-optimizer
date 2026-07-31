import { BadRequestException } from '@nestjs/common';

/**
 * The cost model's fork. A **small** is multi-rank and its cost accumulates per rank; a **notable**
 * is single-rank and costs a flat price.
 *
 * `talent_node.kind` is a plain text column rather than a Postgres enum, so the values here are the
 * contract with the seeded data (`nodes.json` writes `small` / `notable` verbatim) and must stay
 * byte-identical. The shared `enumName` for DTOs is `'TalentNodeKind'` (gotcha #2).
 */
export enum TalentNodeKind {
  SMALL = 'small',
  NOTABLE = 'notable',
}

export function talentNodeKindFromGameValue(value: string): TalentNodeKind {
  const kind = (Object.values(TalentNodeKind) as string[]).find((member) => member === value);

  if (kind === undefined) {
    throw new BadRequestException(`Unknown talent node kind "${value}"`);
  }

  return kind as TalentNodeKind;
}
