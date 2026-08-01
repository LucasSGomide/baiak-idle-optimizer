/**
 * How rare a standalone boss is. Domain twin of the `BossRarity` Postgres enum — values must stay
 * identical (gotcha #3 keeps the declarations separate).
 */
export enum BossRarity {
  BANE = 'bane',
  ARCHFOE = 'archfoe',
  NEMESIS = 'nemesis',
}
