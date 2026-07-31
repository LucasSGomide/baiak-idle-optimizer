import { Element } from './element.enum';
import type { StatSource } from './stat-source.enum';

/** One derived stat, and the kind of thing that contributed it. */
export interface StatEntryType {
  statKey: string;
  value: number;
  source: StatSource;
}

/** A seeded `talent_node_effect` row — what a talent contributes, and how rank scales it. */
export interface TalentEffectType {
  nodeGameKey: string;
  effectKey: string;
  value: number;
  /** True: contributes `value × rank` (smalls). False: contributes once (notables). */
  isPerRank: boolean;
}

/**
 * The accumulator every stat vector in the system is built through — a measured character snapshot
 * and a hypothetical talent allocation alike, which is the whole point: a planned build has to sit
 * next to a measured run with no translation between them.
 *
 * One accumulator per `(statKey, source)`, so a key contributed by two sources stays two entries
 * and every total remains explainable by where it came from.
 */
export class StatVector {
  private readonly totals = new Map<string, StatEntryType>();

  private static keyOf(statKey: string, source: StatSource): string {
    return `${source} ${statKey}`;
  }

  add(statKey: string, source: StatSource, value: number): void {
    const existing = this.totals.get(StatVector.keyOf(statKey, source));

    if (existing === undefined) {
      this.totals.set(StatVector.keyOf(statKey, source), { statKey, source, value });
      return;
    }

    existing.value += value;
  }

  /**
   * Puts a key on the vector at zero without contributing to it. What makes a vector *dense*: a
   * caller comparing two allocations never has to tell "this build has none of that stat" apart
   * from "that stat does not exist", and subtraction is defined on every key.
   */
  declare(statKey: string, source: StatSource): void {
    this.add(statKey, source, 0);
  }

  toRows(): StatEntryType[] {
    return [...this.totals.values()];
  }
}

/**
 * `absorb_all` / `dmg_all` mean all seven elements. The seeder stores them as one key on purpose;
 * expansion into per-element entries happens here (recorded decision, roadmap 02 task 06).
 *
 * Leaving them unexpanded makes every downstream comparison wrong in a way that looks plausible,
 * which is why this lives beside the accumulator rather than in either caller.
 */
export function expandEffectKey(effectKey: string): string[] {
  if (effectKey === 'absorb_all' || effectKey === 'dmg_all') {
    const prefix = effectKey === 'absorb_all' ? 'absorb' : 'dmg';

    return Object.values(Element).map((element) => `${prefix}_${element}`);
  }

  return [effectKey];
}
