/**
 * Domain twin of the `MemberResolution` Postgres enum (`config/database/schemas/enums.schema.ts`).
 * The values must stay byte-identical — the mapper relies on it — but the declarations stay
 * separate because domain code never imports a Drizzle schema (gotcha #3). The shared `enumName`
 * for DTOs is `'MemberResolution'` (gotcha #2), should the roster ever be exposed over HTTP; it is
 * not today.
 *
 * Which signal named a capture member, in descending order of how much evidence it carries.
 */
export enum MemberResolution {
  CAST_VOTE = 'cast_vote',
  HEAL_TARGET = 'heal_target',
  LEVELUP = 'levelup',
}
