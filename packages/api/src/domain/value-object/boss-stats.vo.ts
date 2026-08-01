import { Element } from './element.enum';

/**
 * The two things a standalone boss's card shows that `monsters.json` does not state directly.
 *
 * **`BOSS_HP_FACTOR` rests on one reading.** `monsters.json` gives Grand Master Oberon 60,000 HP;
 * the in-game bosstiary shows 270,000 — exactly 4.5×. 4.5 decomposes as
 * `monster 200% × boss 150% × 1.5`, and the same shape gives a stage boss
 * `monster 200% × stageBoss 300% × 1.5` = 9.0 against roadmap 12's measured ~9.45 (which carries
 * 10–13% overkill inflation). It is the first hypothesis to fit both, and still one data point.
 *
 * Roadmap 12 replaces it with a real `monster_variant` model. Until then this is the single place
 * to correct, which is the whole reason it is a named constant rather than a literal in a query.
 */
export const BOSS_HP_FACTOR = 4.5;

/** Base HP as the source states it, scaled to what the bosstiary shows. */
export function effectiveBossHp(baseHp: number): number {
  return baseHp * BOSS_HP_FACTOR;
}

/**
 * Which elements a boss actually deals damage in, from its ability list.
 *
 * `healing` is dropped: it appears on 58 ability entries across the 96 and is not a damage element.
 * `target-reference.dao.ts` documents the identical exclusion. Anything else outside the seven is
 * dropped too — an unknown element is data the extractor has not shaped yet, and inventing a slot
 * for it would put a label on a card that no card can explain.
 */
export function toDealtElements(abilityElements: readonly string[]): Element[] {
  return Object.values(Element).filter((element) => abilityElements.includes(element));
}
