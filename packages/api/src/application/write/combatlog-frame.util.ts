import { CombatEvent } from '../../domain/entity/combat-event.entity';
import {
  combatEventKindFromGameValue,
  CombatEventKind,
} from '../../domain/value-object/combat-event-kind.enum';
import { Element } from '../../domain/value-object/element.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import type { CaptureFrameType } from './capture-frame.type';

/**
 * A parsed entry, still unattributed. The vocation is kept as the raw string so the caller can log
 * an unresolvable one with context instead of the parser throwing it away.
 */
export interface CombatlogEntryType {
  kind: CombatEventKind;
  vocation: string;
  /**
   * `healOther`'s `target` — a literal character name. Not persisted on `combat_event` (the healed
   * character is not the actor), but it is the evidence the roster's heal-target signal votes on.
   */
  targetName: string | undefined;
  foeName: string | undefined;
  element: string | undefined;
  amount: number | undefined;
  hp: number | undefined;
  mana: number | undefined;
  crit: boolean;
  fatal: boolean;
  killed: boolean;
  at: Date;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readNumber(source: Record<string, unknown>, key: string): number | undefined {
  const value = source[key];

  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function readBoolean(source: Record<string, unknown>, key: string): boolean {
  return source[key] === true;
}

/** `foe` is an object — `{"kind":"mob","name":"Glooth Brigand"}` — so the display name is nested. */
function readFoeName(entry: Record<string, unknown>): string | undefined {
  const foe = entry['foe'];

  if (!isRecord(foe)) return undefined;

  const name = foe['name'];

  return typeof name === 'string' && name.length > 0 ? name : undefined;
}

function readElement(entry: Record<string, unknown>): string | undefined {
  const element = entry['el'];

  return typeof element === 'string' ? element : undefined;
}

/**
 * `potion` reports *which pool* it refilled with a boolean `mana`, while `taken` reports actual
 * numbers in `hp`/`mana`. Both land in the same two columns so "mana restored" and "hp lost" stay
 * directly summable: a mana potion writes its amount to `mana`, a health potion to `hp`.
 */
function readPotionPools(entry: Record<string, unknown>, amount: number | undefined) {
  const isMana = readBoolean(entry, 'mana');

  return {
    hp: isMana ? undefined : amount,
    mana: isMana ? amount : undefined,
  };
}

/**
 * Reads the entries out of one `combatlog` frame.
 *
 * The payload is an **array** — one frame batches every line the game emitted in that tick — and
 * each entry discriminates on `k`. Entries carry no timestamp of their own, so they all inherit the
 * frame envelope's `t`; that is the instant the wave attribution uses.
 */
export function readCombatlogEntries(frame: CaptureFrameType): CombatlogEntryType[] {
  if (frame.type !== 'combatlog' || !Array.isArray(frame.payload)) return [];

  const at = new Date(frame.t);

  return frame.payload.flatMap((raw: unknown) => {
    if (!isRecord(raw)) return [];

    const k = raw['k'];
    const voc = raw['voc'];

    if (typeof k !== 'string' || typeof voc !== 'string') return [];

    const kind = combatEventKindFromGameValue(k);

    // An unrecognised kind is a game addition, not a corrupt file — skip it, never fail the load.
    if (kind === undefined) return [];

    const amount = readNumber(raw, 'amount');
    const pools =
      kind === CombatEventKind.POTION
        ? readPotionPools(raw, amount)
        : { hp: readNumber(raw, 'hp'), mana: readNumber(raw, 'mana') };

    return [
      {
        kind,
        vocation: voc,
        targetName: typeof raw['target'] === 'string' ? raw['target'] : undefined,
        foeName: readFoeName(raw),
        element: readElement(raw),
        amount,
        hp: pools.hp,
        mana: pools.mana,
        crit: readBoolean(raw, 'crit'),
        fatal: readBoolean(raw, 'fatal'),
        killed: readBoolean(raw, 'killed'),
        at,
      },
    ];
  });
}

/** Narrows the raw strings onto the domain enums, or undefined when the game used a value we lack. */
export function toCombatEvent(entry: CombatlogEntryType): CombatEvent | undefined {
  const vocation = (Object.values(Vocation) as string[]).includes(entry.vocation)
    ? (entry.vocation as Vocation)
    : undefined;

  if (vocation === undefined) return undefined;

  const element = (Object.values(Element) as string[]).includes(entry.element ?? '')
    ? (entry.element as Element)
    : undefined;

  return CombatEvent.create({
    kind: entry.kind,
    vocation,
    foeName: entry.foeName,
    element,
    amount: entry.amount,
    hp: entry.hp,
    mana: entry.mana,
    crit: entry.crit,
    fatal: entry.fatal,
    killed: entry.killed,
    at: entry.at,
  });
}
