/**
 * Which part of a build contributed a `snapshot_stat` row — the whole point of the stat vector is
 * that every total stays explainable. `IMBUEMENT` is in the vocabulary but not yet produced:
 * imbuement effect values are not seeded (roadmap 02 gap). Shared `enumName` is `'StatSource'`
 * (gotcha #2).
 */
export enum StatSource {
  TALENT = 'talent',
  RARITY_ATTR = 'rarity_attr',
  IMBUEMENT = 'imbuement',
  ITEM_BASE = 'item_base',
}
