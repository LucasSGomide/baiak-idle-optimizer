import { BadRequestException } from '@nestjs/common';

import { weightFor, type WeightingOptionsType } from './objective-weighting.vo';
import { PlannerObjective } from './planner-objective.enum';
import type { TargetContext } from './target-context.vo';
import type { Vocation } from './vocation.enum';

export type FilterPresetPropsType = {
  /** Stable identifier — `paladin_holy`. What a client sends back to pick this filter. */
  key: string;
  /** Null when the preset is offered to every vocation. See {@link FilterPresetSet.listFor}. */
  vocation: Vocation | null;
  name: string;
  description: string;
  /** Which stats the objective admits at all, and how element terms are scaled. */
  objective: PlannerObjective;
  /**
   * Relative emphasis per stat key. **A selector, not a weight**: a key absent here is worth nothing
   * under this preset, and a key present is worth its objective weight times this multiplier.
   */
  emphasis: Readonly<Record<string, number>>;
};

/**
 * A named answer to "what do I care about", finer than a {@link PlannerObjective}.
 *
 * `dps` weights every offensive stat, so a Knight's physical build and a Sorcerer's fire build rank
 * identically under it. That is too coarse to colour a tree with: what the planner is asked is
 * "given what *I* care about, which node do I buy next", and holy-vs-physical is most of the
 * question for a Paladin.
 *
 * **A preset narrows; it never re-prices.** {@link weightUnder} multiplies the objective's own
 * weight — which is where a measured `stat_calibration` row and the proven resistance scaling both
 * live — by the preset's emphasis. So a preset cannot overrule a measurement, cannot resurrect a
 * stat its objective scores at nothing, and cannot become a second uncalibrated copy of the
 * hand-written weights. It only decides what counts and in what proportion.
 *
 * {@link emphasisFor} is deliberately public and separate: `special_*` effects have no additive
 * weight to multiply, and the tree's blue scale reads the raw emphasis to find out whether the user
 * asked for them. Until that scale exists a preset naming a special scores it at nothing, which is
 * correct rather than provisional — nothing measured converts a special into a stat point.
 *
 * Presets are **seeded reference data**. Adding one is a seeder edit and a migration-free deploy;
 * it must never touch `packages/web`, which renders whatever the list endpoint returns.
 */
export class FilterPreset {
  private constructor(private readonly props: FilterPresetPropsType) {}

  static create(props: FilterPresetPropsType): FilterPreset {
    if (props.key.length === 0) {
      throw new BadRequestException('Filter preset key is required');
    }

    const statKeys = Object.keys(props.emphasis);

    // An empty map is not "everything at its objective weight" — it is a filter that scores the
    // whole tree at nothing, which renders as 41 uncoloured nodes and reads as a broken screen.
    // The five objectives are the way to ask for no narrowing; see `FilterPreset.forObjective`.
    if (statKeys.length === 0) {
      throw new BadRequestException(
        `Filter preset "${props.key}" emphasises no stat key, so it scores every node at nothing`,
      );
    }

    const negative = statKeys.filter((statKey) => (props.emphasis[statKey] ?? 0) < 0);

    if (negative.length > 0) {
      throw new BadRequestException(
        `Filter preset "${props.key}" gives negative emphasis to ${negative.join(', ')}; a filter ` +
          `selects what counts, it does not invert what a stat does`,
      );
    }

    return new FilterPreset({ ...props, emphasis: Object.freeze({ ...props.emphasis }) });
  }

  /**
   * The pass-through preset for a bare objective: every stat the objective admits, at its own
   * weight, narrowed by nothing.
   *
   * These are **not** seeded. Rows carrying an emphasis of 1 for each of `FLAT_WEIGHTS`' keys would
   * be a second copy of that table, drifting the first time either is edited.
   */
  static forObjective(objective: PlannerObjective): FilterPreset {
    return new FilterPreset({
      key: objective,
      vocation: null,
      name: OBJECTIVE_NAMES[objective],
      description: OBJECTIVE_DESCRIPTIONS[objective],
      objective,
      emphasis: PASS_THROUGH,
    });
  }

  get key(): string {
    return this.props.key;
  }

  get vocation(): Vocation | null {
    return this.props.vocation;
  }

  get name(): string {
    return this.props.name;
  }

  get description(): string {
    return this.props.description;
  }

  get objective(): PlannerObjective {
    return this.props.objective;
  }

  get emphasis(): Readonly<Record<string, number>> {
    return this.props.emphasis;
  }

  /** True for `FilterPreset.forObjective` — a bare objective, narrowed by nothing. */
  get isPassThrough(): boolean {
    return this.props.emphasis === PASS_THROUGH;
  }

  /**
   * How much this preset asks for `statKey`, before anything prices it. Zero means "not what I care
   * about" and is the same answer for a key the preset omits and one it could never score.
   */
  emphasisFor(statKey: string): number {
    if (this.isPassThrough) return 1;

    return this.props.emphasis[statKey] ?? 0;
  }

  /**
   * What one point of `statKey` is worth under this preset against `context`.
   *
   * The objective weight comes first and unchanged — a calibrated row still governs, an offensive
   * element stat is still scaled by the target's resistance and a defensive one by the incoming
   * damage mix. The emphasis only scales what survives that.
   */
  weightUnder(statKey: string, context: TargetContext, options?: WeightingOptionsType): number {
    const emphasis = this.emphasisFor(statKey);

    if (emphasis === 0) return 0;

    return emphasis * weightFor(statKey, this.props.objective, context, options);
  }
}

/** Sentinel identity for `forObjective`, so `isPassThrough` is a check rather than a convention. */
const PASS_THROUGH: Readonly<Record<string, number>> = Object.freeze({});

const OBJECTIVE_NAMES: Readonly<Record<PlannerObjective, string>> = {
  [PlannerObjective.DPS]: 'Damage',
  [PlannerObjective.SUSTAIN]: 'Sustain',
  [PlannerObjective.EHP]: 'Survivability',
  [PlannerObjective.XP_PER_HOUR]: 'Experience',
  [PlannerObjective.GOLD_PER_HOUR]: 'Gold',
};

const OBJECTIVE_DESCRIPTIONS: Readonly<Record<PlannerObjective, string>> = {
  [PlannerObjective.DPS]: 'Every offensive stat, unnarrowed',
  [PlannerObjective.SUSTAIN]: 'Leech, regeneration and healing',
  [PlannerObjective.EHP]: 'Health, armour and absorption',
  [PlannerObjective.XP_PER_HOUR]: 'Experience yield',
  [PlannerObjective.GOLD_PER_HOUR]: 'Gold and loot yield',
};

/**
 * Every filter a vocation can be planned under: the seeded presets plus the five bare objectives.
 *
 * The objectives are appended here rather than stored, so "which filters exist" has one answer and
 * a caller cannot receive a vocation's presets while missing the unnarrowed ones.
 */
export class FilterPresetSet {
  private constructor(private readonly presets: ReadonlyArray<FilterPreset>) {}

  static create(presets: ReadonlyArray<FilterPreset>): FilterPresetSet {
    const keys = presets.map((preset) => `${preset.vocation ?? '*'}:${preset.key}`);
    const duplicates = keys.filter((key, index) => keys.indexOf(key) !== index);

    if (duplicates.length > 0) {
      throw new BadRequestException(
        `Filter presets repeat the key(s) ${[...new Set(duplicates)].join(', ')}`,
      );
    }

    return new FilterPresetSet(Object.freeze([...presets]));
  }

  get all(): ReadonlyArray<FilterPreset> {
    return this.presets;
  }

  /**
   * Every filter offered for `vocation`: its own presets, then the ones seeded for every vocation,
   * then the five objectives. Another vocation's presets never appear — they emphasise stat keys
   * that vocation's tree does not carry.
   */
  listFor(vocation: Vocation): FilterPreset[] {
    const own = this.presets.filter((preset) => preset.vocation === vocation);
    const shared = this.presets.filter((preset) => preset.vocation === null);
    const objectives = Object.values(PlannerObjective).map((objective) =>
      FilterPreset.forObjective(objective),
    );

    return [...own, ...shared, ...objectives];
  }

  /**
   * The preset `key` names for `vocation`, preferring a vocation-specific one over a shared one of
   * the same key. Undefined when neither exists — the caller decides whether that is a 404.
   */
  find(key: string, vocation: Vocation): FilterPreset | undefined {
    return this.listFor(vocation).find((preset) => preset.key === key);
  }
}
