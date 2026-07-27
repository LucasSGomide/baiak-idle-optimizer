/**
 * The four small `fx`-derived event kinds. They share a file because they share everything that
 * matters — a wave, an optional actor and an instant — and differ only in their payload.
 *
 * All four keep `characterId` optional at the domain level for the same reason: the capture file
 * never declares its roster, so a member no signal resolved has no character, and inventing one
 * would silently misattribute a rotation (roadmap 04 blocker, resolved).
 */

/** Twin of the `SpellGroup` Postgres enum — values byte-identical, declarations separate. */
export enum SpellGroup {
  ATTACK = 'attack',
  HEAL = 'heal',
  SUPPORT = 'support',
}

export function spellGroupFromGameValue(value: string | undefined): SpellGroup | undefined {
  if (value === undefined) return undefined;

  return (Object.values(SpellGroup) as string[]).includes(value)
    ? (value as SpellGroup)
    : undefined;
}

/** Twin of the `YieldKind` Postgres enum. */
export enum YieldKind {
  XP = 'xp',
  GOLD = 'gold',
}

export interface CastEventPropsType {
  /** The game's member index — `slot` on `fx.cd`, the same space as `memberId`. */
  memberId: number;
  words: string;
  cdMs: number | undefined;
  gcdMs: number | undefined;
  /** Undefined when the game reported a group outside the enum — stored null, never guessed. */
  group: SpellGroup | undefined;
  at: Date;
}

export class CastEvent {
  private constructor(private readonly props: CastEventPropsType) {}

  static create(props: CastEventPropsType): CastEvent {
    return new CastEvent(props);
  }

  get memberId(): number {
    return this.props.memberId;
  }

  get words(): string {
    return this.props.words;
  }

  get cdMs(): number | undefined {
    return this.props.cdMs;
  }

  get gcdMs(): number | undefined {
    return this.props.gcdMs;
  }

  get group(): SpellGroup | undefined {
    return this.props.group;
  }

  get at(): Date {
    return this.props.at;
  }
}

export interface AttackTickPropsType {
  memberId: number;
  /** Fractional by nature — 1606.425702811245 ms. Truncating discards the measurement's point. */
  intervalMs: number;
  at: Date;
}

export class AttackTick {
  private constructor(private readonly props: AttackTickPropsType) {}

  static create(props: AttackTickPropsType): AttackTick {
    return new AttackTick(props);
  }

  get memberId(): number {
    return this.props.memberId;
  }

  get intervalMs(): number {
    return this.props.intervalMs;
  }

  get at(): Date {
    return this.props.at;
  }
}

export interface YieldEventPropsType {
  kind: YieldKind;
  amount: number;
  at: Date;
}

/** `fx.xp` / `fx.gold` carry no member — the yield belongs to the party, not to a character. */
export class YieldEvent {
  private constructor(private readonly props: YieldEventPropsType) {}

  static create(props: YieldEventPropsType): YieldEvent {
    return new YieldEvent(props);
  }

  get kind(): YieldKind {
    return this.props.kind;
  }

  get amount(): number {
    return this.props.amount;
  }

  get at(): Date {
    return this.props.at;
  }
}

export interface LevelupEventPropsType {
  memberId: number;
  /** From the co-timed `log` frame; undefined when that frame is missing. */
  level: number | undefined;
  at: Date;
}

export class LevelupEvent {
  private constructor(private readonly props: LevelupEventPropsType) {}

  static create(props: LevelupEventPropsType): LevelupEvent {
    return new LevelupEvent(props);
  }

  get memberId(): number {
    return this.props.memberId;
  }

  get level(): number | undefined {
    return this.props.level;
  }

  get at(): Date {
    return this.props.at;
  }
}
