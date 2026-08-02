import { createHash } from 'node:crypto';

import { BadRequestException } from '@nestjs/common';

import { Element } from './element.enum';
import { TargetContextKind } from './target-context-kind.enum';
import type { Vocation } from './vocation.enum';

/**
 * A value per element, over the closed seven-element set. A profile missing an element is invalid,
 * not defaulted — a silent `0` would read as "neutral" for a monster nobody measured.
 */
export type ElementProfileType = Readonly<Record<Element, number>>;

export type CharacterConstraintsType = {
  vocation: Vocation;
  level: number;
  /** Game keys of the items the character owns — what a gear planner may pick from. */
  ownedItemKeys: ReadonlyArray<string>;
};

export type TargetContextPropsType = {
  kind: TargetContextKind;
  /** The game key of the hunt or monster this context describes (`troll-cave`, `glooth_bandit`). */
  targetKey: string;
  targetName: string;
  /**
   * Percentages, where positive is resistant and negative is a vulnerability. Never clamped to
   * zero: a −10 earth is a real 10% bonus a planner must be able to see.
   */
  resistances: ElementProfileType;
  effectiveHp: number;
  /** Shares of the damage the target deals, per element. Sums to 1 unless it deals none at all. */
  incomingDamageMix: ElementProfileType;
  /**
   * How long one kill is expected to take. Undefined when nothing derives it — a lone monster has
   * no spawn cadence to read it off, and no planner has supplied a character DPS to divide by. A
   * context that leaves it undefined names it in {@link TargetContextPropsType.unverifiedFields}
   * rather than inventing a number.
   */
  expectedFightDurationMs: number | undefined;
  /** How many are alive at once — `maxAlive` for a hunt, 1 for a single monster. */
  monsterCount: number;
  /** Milliseconds between respawns. Undefined when the target has no cadence (a single boss). */
  spawnCadenceMs: number | undefined;
  /**
   * The game key of the hunt's stage boss. Undefined when the hunt declares none — never guessed:
   * `glooth-cave` spawns a boss it does not name, and the rule for deriving one is unconfirmed.
   */
  stageBossKey: string | undefined;
  constraints: CharacterConstraintsType;
  /**
   * The fields whose numbers no data source can verify yet, named rather than hidden. Empty on a
   * certain context; non-empty makes the whole context uncertain.
   */
  unverifiedFields: ReadonlyArray<string>;
  /** The game snapshot the numbers were derived from — half of the `(hash, snapshot)` cache key. */
  snapshotId: number;
};

/** Sorted keys at every depth, so two equal contexts serialise byte-identically. */
function canonicalise(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalise);
  if (value === null || typeof value !== 'object') return value;

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entry]) => [key, canonicalise(entry)]),
  );
}

/** Named once: a context that leaves the duration undefined has to say so under this exact key. */
export const FIGHT_DURATION = 'expectedFightDurationMs';

/** The `targetKey` of {@link TargetContext.untargeted} — a sentinel, never a real game key. */
export const UNTARGETED_KEY = '__none__';

function assertClosedProfile(label: string, profile: ElementProfileType): void {
  const missing = Object.values(Element).filter((element) => !Number.isFinite(profile[element]));

  if (missing.length > 0) {
    throw new BadRequestException(
      `Target context ${label} is missing the elements ${missing.join(', ')} — the seven-element set is closed`,
    );
  }
}

function frozenProfile(profile: ElementProfileType): ElementProfileType {
  return Object.freeze(
    Object.fromEntries(
      Object.values(Element).map((element) => [element, profile[element]]),
    ) as Record<Element, number>,
  );
}

/**
 * What every planner is pointed at, described once. Immutable and serialisable on purpose: a
 * planner result is cacheable by `(context hash, snapshot id)`, which only works if the same inputs
 * always produce the same hash.
 */
export class TargetContext {
  private constructor(private readonly props: TargetContextPropsType) {}

  static create(props: TargetContextPropsType): TargetContext {
    assertClosedProfile('resistance profile', props.resistances);
    assertClosedProfile('incoming damage mix', props.incomingDamageMix);

    if (props.effectiveHp <= 0) {
      throw new BadRequestException('Target context effective HP must be positive');
    }

    if (props.monsterCount < 1) {
      throw new BadRequestException('Target context monster count must be at least 1');
    }

    if (props.expectedFightDurationMs !== undefined && props.expectedFightDurationMs <= 0) {
      throw new BadRequestException('Target context expected fight duration must be positive');
    }

    if (
      props.expectedFightDurationMs === undefined &&
      !props.unverifiedFields.includes(FIGHT_DURATION)
    ) {
      throw new BadRequestException(
        `Target context has no expected fight duration and does not name ${FIGHT_DURATION} as unverified`,
      );
    }

    if (props.constraints.level < 1) {
      throw new BadRequestException('Target context character level is 1-based');
    }

    return new TargetContext(
      Object.freeze({
        ...props,
        resistances: frozenProfile(props.resistances),
        incomingDamageMix: frozenProfile(props.incomingDamageMix),
        constraints: Object.freeze({
          ...props.constraints,
          ownedItemKeys: Object.freeze([...props.constraints.ownedItemKeys]),
        }),
        unverifiedFields: Object.freeze([...props.unverifiedFields]),
      }),
    );
  }

  /**
   * The context for **no target picked at all**.
   *
   * Every element resists nothing and the incoming mix is spread evenly, so `weightFor` degenerates
   * to the flat weights: an element damage stat is worth the same as any other, and an absorb is
   * worth its even share. That is the honest reading of "I have not said what I am fighting" — the
   * alternative the planner screen shipped with was ranking against `targets[0]`, a hunt the user
   * never picked and could not see.
   *
   * Nothing here is measured, so everything derived from it is named unverified. `effectiveHp` is a
   * placeholder the value object requires to be positive; no caller may read it off this context.
   */
  static untargeted(constraints: CharacterConstraintsType): TargetContext {
    const flat = Object.fromEntries(
      Object.values(Element).map((element) => [element, 0]),
    ) as Record<Element, number>;

    const evenMix = Object.fromEntries(
      Object.values(Element).map((element) => [element, 1 / Object.values(Element).length]),
    ) as Record<Element, number>;

    return TargetContext.create({
      kind: TargetContextKind.NONE,
      targetKey: UNTARGETED_KEY,
      targetName: 'No target',
      resistances: flat,
      effectiveHp: 1,
      incomingDamageMix: evenMix,
      expectedFightDurationMs: undefined,
      monsterCount: 1,
      spawnCadenceMs: undefined,
      stageBossKey: undefined,
      constraints,
      unverifiedFields: [FIGHT_DURATION, 'resistances', 'incomingDamageMix', 'effectiveHp'],
      snapshotId: 0,
    });
  }

  get kind(): TargetContextKind {
    return this.props.kind;
  }

  get targetKey(): string {
    return this.props.targetKey;
  }

  get targetName(): string {
    return this.props.targetName;
  }

  get resistances(): ElementProfileType {
    return this.props.resistances;
  }

  get effectiveHp(): number {
    return this.props.effectiveHp;
  }

  get incomingDamageMix(): ElementProfileType {
    return this.props.incomingDamageMix;
  }

  get expectedFightDurationMs(): number | undefined {
    return this.props.expectedFightDurationMs;
  }

  get monsterCount(): number {
    return this.props.monsterCount;
  }

  get spawnCadenceMs(): number | undefined {
    return this.props.spawnCadenceMs;
  }

  get stageBossKey(): string | undefined {
    return this.props.stageBossKey;
  }

  /**
   * The throughput ceiling the spawn cadence imposes: `3,600,000 / spawnMs` kills an hour, however
   * fast the party kills. A planner ranking xp/h or gold/h that ignores it will promise rates the
   * hunt cannot supply. Undefined when the target has no cadence at all.
   */
  get maxKillsPerHour(): number | undefined {
    if (this.props.spawnCadenceMs === undefined) return undefined;

    return 3_600_000 / this.props.spawnCadenceMs;
  }

  get constraints(): CharacterConstraintsType {
    return this.props.constraints;
  }

  get snapshotId(): number {
    return this.props.snapshotId;
  }

  /** Which fields carry a number no data source has confirmed. Empty on a certain context. */
  get unverifiedFields(): ReadonlyArray<string> {
    return this.props.unverifiedFields;
  }

  get isUncertain(): boolean {
    return this.props.unverifiedFields.length > 0;
  }

  /** Positive is resistant, negative is vulnerable — neither is clamped. */
  isResistantTo(element: Element): boolean {
    return this.props.resistances[element] > 0;
  }

  isVulnerableTo(element: Element): boolean {
    return this.props.resistances[element] < 0;
  }

  /**
   * Stable across key order and different whenever any single field differs — the key every planner
   * result is cacheable under. Every field is folded in, snapshot id included: a context derived
   * from a retuned server is a different context, not the same one with a stale note attached.
   */
  get hash(): string {
    return createHash('sha256')
      .update(JSON.stringify(canonicalise(this.props)))
      .digest('hex');
  }

  toJSON(): TargetContextPropsType {
    return this.props;
  }
}
