/**
 * Which part of a build contributed a `snapshot_stat` row — the whole point of the stat vector is
 * that every total stays explainable. Shared `enumName` is `'StatSource'` (gotcha #2).
 */
export enum StatSource {
  TALENT = 'talent',
  RARITY_ATTR = 'rarity_attr',
  IMBUEMENT = 'imbuement',
  ITEM_BASE = 'item_base',
}
