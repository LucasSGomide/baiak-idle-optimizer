import type { CombatEventKind } from '../value-object/combat-event-kind.enum';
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
