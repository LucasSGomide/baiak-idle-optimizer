import type { CombatEventKind } from '../value-object/combat-event-kind.enum';
import type { CombatSourceKind } from '../value-object/combat-source-kind.enum';
import type { Element } from '../value-object/element.enum';
import type { Vocation } from '../value-object/vocation.enum';

export interface CombatEventPropsType {
  kind: CombatEventKind;
  /** The acting character's vocation — the only actor identity `combatlog` carries. */
  vocation: Vocation;
  /**
   * The foe's **display** name (`Glooth Bandit`). Always written when the entry has one, even when
   * it resolves to no `monster` row: boss variants append ` Boss` and have no reference row.
   */
  foeName: string | undefined;
  /**
   * The **per-mob** id from `fx.hit.targetId` — which Demon Outcast, not which kind of one. Two mobs
   * sharing a display name are two ids, so "targets per action" stops being a
   * `count(distinct foe_name)` undercount (explorations/08: five names, 70 distinct mobs).
   *
   * Undefined whenever the link could not be made without guessing: a capture recorded before the
   * frames were kept, a hit the combatlog entry could not be matched to unambiguously, or an entry
   * that is not `dealt`.
   */
  foeInstanceId: number | undefined;
  /**
   * What produced this hit, and the `missile_ability` row that said so.
   *
   * Both undefined together, and undefined is the normal case: `combatlog` never names the source,
   * so attribution comes from `fx.projectile.missileId` — present for things that fly, absent for
   * melee. A knight's hit stays unattributed rather than being guessed into a bucket.
   */
  sourceKind: CombatSourceKind | undefined;
  abilityId: number | undefined;
  element: Element | undefined;
  /** Absent fields stay undefined and persist as null — never coerced to zero. */
  amount: number | undefined;
  hp: number | undefined;
  mana: number | undefined;
  crit: boolean;
  fatal: boolean;
  killed: boolean;
  at: Date;
}

/**
 * One `combatlog` entry. Deliberately dumb: it carries no invariant beyond "these fields belong
 * together", because the game is the authority on what a combat line means and inventing rules here
 * would only reject data the game considers valid.
 *
 * The absent-vs-zero distinction is the one thing it does enforce by typing: `taken` has no
 * `amount`, `healSelf` has no `foe`, and a zero would silently corrupt every average.
 */
export class CombatEvent {
  private constructor(private readonly props: CombatEventPropsType) {}

  static create(props: CombatEventPropsType): CombatEvent {
    return new CombatEvent(props);
  }

  get kind(): CombatEventKind {
    return this.props.kind;
  }

  get vocation(): Vocation {
    return this.props.vocation;
  }

  get foeName(): string | undefined {
    return this.props.foeName;
  }

  get foeInstanceId(): number | undefined {
    return this.props.foeInstanceId;
  }

  get sourceKind(): CombatSourceKind | undefined {
    return this.props.sourceKind;
  }

  get abilityId(): number | undefined {
    return this.props.abilityId;
  }

  get element(): Element | undefined {
    return this.props.element;
  }

  get amount(): number | undefined {
    return this.props.amount;
  }

  get hp(): number | undefined {
    return this.props.hp;
  }

  get mana(): number | undefined {
    return this.props.mana;
  }

  get crit(): boolean {
    return this.props.crit;
  }

  get fatal(): boolean {
    return this.props.fatal;
  }

  get killed(): boolean {
    return this.props.killed;
  }

  get at(): Date {
    return this.props.at;
  }
}
