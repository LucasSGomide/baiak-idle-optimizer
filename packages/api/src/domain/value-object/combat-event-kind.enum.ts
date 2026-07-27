/**
 * Domain twin of the `CombatEventKind` Postgres enum (`config/database/schemas/enums.schema.ts`).
 * The values must stay byte-identical — the mapper relies on it — but the declarations stay
 * separate because domain code never imports a Drizzle schema (gotcha #3). The shared `enumName`
 * for DTOs is `'CombatEventKind'` (gotcha #2).
 *
 * These are the game's own `k` values, not names of our choosing.
 */
export enum CombatEventKind {
  DEALT = 'dealt',
  TAKEN = 'taken',
  HEAL_OTHER = 'healOther',
  HEAL_SELF = 'healSelf',
  POTION = 'potion',
}

export function combatEventKindFromGameValue(value: string): CombatEventKind | undefined {
  return (Object.values(CombatEventKind) as string[]).includes(value)
    ? (value as CombatEventKind)
    : undefined;
}
