import { CombatEventKind } from '../../domain/value-object/combat-event-kind.enum';
import { Element } from '../../domain/value-object/element.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import {
  mockCombatlogFrame,
  mockLogWaveFrame,
  MOCK_CAPTURE_START_MS,
  MOCK_COMBATLOG_ENTRIES,
} from './capture-frame.mock';
import { parseFrame } from './capture-frame.util';
import { readCombatlogEntries, toCombatEvent } from './combatlog-frame.util';

function makeSut() {
  const read = (line: string) => readCombatlogEntries(parseFrame(line)!);

  return { sut: read, mockEntries: MOCK_COMBATLOG_ENTRIES };
}

describe('combatlog-frame.util', () => {
  describe('readCombatlogEntries', () => {
    it('should read every entry in the batched array payload', () => {
      const { sut, mockEntries } = makeSut();

      const entries = sut(
        mockCombatlogFrame([mockEntries.potion, mockEntries.dealt, mockEntries.taken]),
      );

      expect(entries).toHaveLength(3);
      expect(entries.map((entry) => entry.kind)).toEqual([
        CombatEventKind.POTION,
        CombatEventKind.DEALT,
        CombatEventKind.TAKEN,
      ]);
    });

    it('should stamp every entry with the frame envelope timestamp', () => {
      const { sut, mockEntries } = makeSut();

      const entries = sut(mockCombatlogFrame([mockEntries.dealt, mockEntries.healSelf]));

      expect(entries.map((entry) => entry.at)).toEqual([
        new Date(MOCK_CAPTURE_START_MS),
        new Date(MOCK_CAPTURE_START_MS),
      ]);
    });

    it('should keep amount, crit, fatal and killed on a dealt entry', () => {
      const { sut, mockEntries } = makeSut();

      const [entry] = sut(
        mockCombatlogFrame([{ ...mockEntries.dealt, crit: true, fatal: true, killed: true }]),
      );

      expect(entry).toEqual(
        expect.objectContaining({
          amount: 247,
          element: 'holy',
          foeName: 'Glooth Brigand',
          crit: true,
          fatal: true,
          killed: true,
        }),
      );
      // `dealt` has no hp/mana of its own — absent stays absent, never zero.
      expect(entry?.hp).toBeUndefined();
      expect(entry?.mana).toBeUndefined();
    });

    it('should keep hp and mana on a taken entry, including a genuine zero', () => {
      const { sut, mockEntries } = makeSut();

      const [entry] = sut(mockCombatlogFrame([mockEntries.taken]));

      expect(entry).toEqual(
        expect.objectContaining({ hp: 349, mana: 0, foeName: 'Glooth Bandit' }),
      );
      expect(entry?.amount).toBeUndefined();
    });

    it('should route a mana potion amount to mana and leave hp absent', () => {
      const { sut, mockEntries } = makeSut();

      const [entry] = sut(mockCombatlogFrame([mockEntries.potion]));

      expect(entry).toEqual(expect.objectContaining({ amount: 400, mana: 400 }));
      expect(entry?.hp).toBeUndefined();
    });

    it('should route a health potion amount to hp and leave mana absent', () => {
      const { sut, mockEntries } = makeSut();

      const [entry] = sut(mockCombatlogFrame([{ ...mockEntries.potion, mana: false }]));

      expect(entry).toEqual(expect.objectContaining({ amount: 400, hp: 400 }));
      expect(entry?.mana).toBeUndefined();
    });

    it('should leave a heal entry without a foe', () => {
      const { sut, mockEntries } = makeSut();

      const [entry] = sut(mockCombatlogFrame([mockEntries.healOther]));

      expect(entry).toEqual(
        expect.objectContaining({ kind: CombatEventKind.HEAL_OTHER, amount: 498 }),
      );
      expect(entry?.foeName).toBeUndefined();
    });

    it('should skip an entry whose kind the game added after this loader', () => {
      const { sut, mockEntries } = makeSut();

      const entries = sut(
        mockCombatlogFrame([{ k: 'lifeleech', voc: 'paladin', amount: 12 }, mockEntries.dealt]),
      );

      expect(entries).toHaveLength(1);
      expect(entries[0]?.kind).toBe(CombatEventKind.DEALT);
    });

    it('should return nothing for a frame that is not a combatlog', () => {
      const { sut } = makeSut();

      expect(sut(mockLogWaveFrame())).toEqual([]);
    });
  });

  describe('toCombatEvent', () => {
    it('should narrow the raw strings onto the domain enums', () => {
      const { sut, mockEntries } = makeSut();
      const [entry] = sut(mockCombatlogFrame([mockEntries.dealt]));

      const event = toCombatEvent(entry!);

      expect(event?.vocation).toBe(Vocation.PALADIN);
      expect(event?.element).toBe(Element.HOLY);
    });

    it('should drop an entry naming a vocation the domain does not know', () => {
      const { sut, mockEntries } = makeSut();
      const [entry] = sut(mockCombatlogFrame([{ ...mockEntries.dealt, voc: 'necromancer' }]));

      expect(toCombatEvent(entry!)).toBeUndefined();
    });

    it('should keep the event but drop an unknown element rather than inventing one', () => {
      const { sut, mockEntries } = makeSut();
      const [entry] = sut(mockCombatlogFrame([{ ...mockEntries.dealt, el: 'plasma' }]));

      const event = toCombatEvent(entry!);

      expect(event).toBeDefined();
      expect(event?.element).toBeUndefined();
    });
  });
});
