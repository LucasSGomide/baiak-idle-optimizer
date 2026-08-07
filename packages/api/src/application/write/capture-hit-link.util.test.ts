import { CombatEventKind } from '../../domain/value-object/combat-event-kind.enum';
import type { CombatlogEntryType, FxHitType } from './capture-frame.mapper';
import { linkHitsToEntries } from './capture-hit-link.util';

const AT_MS = 1786065012926;

function makeEntry(props?: Partial<CombatlogEntryType>): CombatlogEntryType {
  return {
    kind: CombatEventKind.DEALT,
    vocation: 'paladin',
    targetName: undefined,
    foeName: 'Demon Outcast',
    element: 'holy',
    amount: 1067,
    hp: undefined,
    mana: undefined,
    crit: false,
    fatal: false,
    killed: false,
    at: new Date(AT_MS),
    ...props,
  };
}

function makeHit(props?: Partial<FxHitType>): FxHitType {
  return {
    targetId: 336,
    x: 7,
    y: 3,
    amount: 1067,
    crit: false,
    element: 'holy',
    at: new Date(AT_MS),
    ...props,
  };
}

describe('linkHitsToEntries', () => {
  it('should link a hit to the one entry reporting the same strike', () => {
    const entry = makeEntry();

    expect(linkHitsToEntries([entry], [makeHit()]).get(entry)?.targetId).toBe(336);
  });

  it('should link two mobs sharing a display name to two distinct instance ids', () => {
    const first = makeEntry({ amount: 1067 });
    const second = makeEntry({ amount: 812 });

    const linked = linkHitsToEntries(
      [first, second],
      [makeHit({ targetId: 336, amount: 1067 }), makeHit({ targetId: 341, amount: 812 })],
    );

    expect([linked.get(first)?.targetId, linked.get(second)?.targetId]).toEqual([336, 341]);
  });

  it.each([
    ['a different amount', { amount: 999 }],
    ['a different element', { element: 'ice' }],
    ['a different crit flag', { crit: true }],
  ])('should not link a hit reporting %s', (_case, difference) => {
    const entry = makeEntry();

    expect(linkHitsToEntries([entry], [makeHit(difference)]).get(entry)).toBeUndefined();
  });

  it('should not link a hit outside the 500 ms window', () => {
    const entry = makeEntry();

    expect(
      linkHitsToEntries([entry], [makeHit({ at: new Date(AT_MS + 501) })]).get(entry),
    ).toBeUndefined();
  });

  it('should link a hit at the edge of the window', () => {
    const entry = makeEntry();

    expect(
      linkHitsToEntries([entry], [makeHit({ at: new Date(AT_MS + 500) })]).get(entry)?.targetId,
    ).toBe(336);
  });

  it('should leave both unlinked when two identical entries could claim one hit', () => {
    const first = makeEntry();
    const second = makeEntry({ at: new Date(AT_MS + 10) });

    const linked = linkHitsToEntries([first, second], [makeHit()]);

    expect([linked.get(first), linked.get(second)]).toEqual([undefined, undefined]);
  });

  it('should leave the entry unlinked when two identical hits could both claim it', () => {
    const entry = makeEntry();

    const linked = linkHitsToEntries(
      [entry],
      [makeHit({ targetId: 336 }), makeHit({ targetId: 341, at: new Date(AT_MS + 10) })],
    );

    expect(linked.get(entry)).toBeUndefined();
  });

  it.each([
    CombatEventKind.TAKEN,
    CombatEventKind.HEAL_OTHER,
    CombatEventKind.HEAL_SELF,
    CombatEventKind.POTION,
  ])('should never link a %s entry — only dealt names a foe', (kind) => {
    const entry = makeEntry({ kind });

    expect(linkHitsToEntries([entry], [makeHit()]).get(entry)).toBeUndefined();
  });

  it("should ignore target id 0 — the party's own damage taken names no mob", () => {
    const entry = makeEntry();

    expect(linkHitsToEntries([entry], [makeHit({ targetId: 0 })]).get(entry)).toBeUndefined();
  });

  it('should link nothing when the capture carried no hit frames at all', () => {
    expect(linkHitsToEntries([makeEntry()], []).size).toBe(0);
  });
});
