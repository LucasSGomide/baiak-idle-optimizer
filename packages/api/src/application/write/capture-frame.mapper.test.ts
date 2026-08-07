import { CombatEventKind } from '../../domain/value-object/combat-event-kind.enum';
import { Element } from '../../domain/value-object/element.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import {
  mockCombatlogFrame,
  mockFxFrame,
  mockJoinedFrame,
  mockRecorderConfigFrame,
  mockLevelupLogFrame,
  mockLogTextFrame,
  mockLogWaveFrame,
  mockV1_2_0FxFrames,
  MOCK_CAPTURE_START_MS,
  MOCK_COMBATLOG_ENTRIES,
  MOCK_FX_PAYLOADS,
} from './capture-frame.mock';
import { CaptureFrameMapper, toCombatEvent } from './capture-frame.mapper';

function makeSut() {
  const sut = new CaptureFrameMapper();

  return {
    sut,
    /** One line in, one reading out — the shape every assertion below reads from. */
    read: (line: string) => sut.read(line),
    readFx: (payload: Record<string, unknown>) => sut.read(mockFxFrame(payload)),
    readCombatlog: (entries: Record<string, unknown>[]) =>
      sut.read(mockCombatlogFrame(entries))?.entries ?? [],
    mockEntries: MOCK_COMBATLOG_ENTRIES,
    mockPayloads: MOCK_FX_PAYLOADS,
    mockWaveLine: mockLogWaveFrame({ w: 10, total: 10, boss: true }),
    mockUnknownTypeLine: JSON.stringify({
      kind: 'msg',
      socket: 2,
      type: 'someFutureMessage',
      payload: { anything: true },
      seq: 41,
      t: MOCK_CAPTURE_START_MS,
    }),
    // A capture is a recording of a live socket — the process is killed mid-write.
    mockTruncatedLine: '{"kind":"msg","socket":1,"type":"fx","payl',
  };
}

describe('CaptureFrameMapper', () => {
  describe('read', () => {
    it('should read the envelope of a well-formed frame', () => {
      const { read, mockWaveLine } = makeSut();

      expect(read(mockWaveLine)?.atMs).toBe(MOCK_CAPTURE_START_MS);
    });

    it('should read a frame of an unknown type rather than rejecting it', () => {
      const { read, mockUnknownTypeLine } = makeSut();

      expect(read(mockUnknownTypeLine)).toBeDefined();
    });

    it.each([
      ['a truncated trailing line', '{"kind":"msg","socket":1,"type":"fx","payl'],
      ['a JSON array', '[1,2,3]'],
      ['a frame with no kind', '{"type":"fx","t":1}'],
      ['a frame with no usable timestamp', '{"kind":"msg","t":"not-a-number"}'],
    ])('should read %s as undefined', (_label, line) => {
      const { read } = makeSut();

      expect(read(line)).toBeUndefined();
    });

    it('should count an unusable line as skipped but not a blank one', () => {
      const { sut, read, mockTruncatedLine } = makeSut();

      read(mockTruncatedLine);
      read('');
      read('   ');

      expect(sut.skippedLines).toBe(1);
    });
  });

  describe('wave announcements', () => {
    it('should read the wave announcement parameters of a log frame carrying them', () => {
      const { read, mockWaveLine } = makeSut();

      expect(read(mockWaveLine)?.wave).toEqual({
        hunt: 'Glooth Bandit',
        w: 10,
        total: 10,
        isBoss: true,
      });
    });

    it('should read a wave without the boss marker as not a boss', () => {
      const { read } = makeSut();

      expect(read(mockLogWaveFrame({ w: 10 }))?.wave?.isBoss).toBe(false);
    });

    it('should read no wave from a log frame that carries no params', () => {
      const { read } = makeSut();

      expect(read(mockLogTextFrame())?.wave).toBeUndefined();
    });

    it('should read a levelup log as a levelup, not as a wave announcement', () => {
      const { read } = makeSut();

      const reading = read(mockLevelupLogFrame());

      expect(reading?.wave).toBeUndefined();
      expect(reading?.levelupLog).toEqual({
        name: 'Finório',
        level: 180,
        at: new Date(MOCK_CAPTURE_START_MS),
      });
    });

    it('should read no levelup from a wave announcement, which has params but no name', () => {
      const { read, mockWaveLine } = makeSut();

      expect(read(mockWaveLine)?.levelupLog).toBeUndefined();
    });
  });

  describe('joined', () => {
    it('should read the hunt game key', () => {
      const { read } = makeSut();

      expect(read(mockJoinedFrame())?.joined).toEqual({ huntId: 'glooth-cave' });
    });
  });

  describe('fx subtypes', () => {
    it('should read an fx.cd frame into its words, cooldowns and group', () => {
      const { readFx, mockPayloads } = makeSut();

      expect(readFx(mockPayloads.cast)?.cast).toEqual({
        slot: 0,
        words: 'exori dir san',
        cdMs: 4000,
        gcdMs: 2000,
        group: 'attack',
        at: new Date(MOCK_CAPTURE_START_MS),
      });
    });

    it('should preserve the fractional measured attack interval', () => {
      const { readFx, mockPayloads } = makeSut();

      expect(readFx(mockPayloads.attack)?.attack).toEqual({
        memberId: 0,
        intervalMs: 1606.425702811245,
        at: new Date(MOCK_CAPTURE_START_MS),
      });
    });

    it.each([
      ['xp', 2280],
      ['gold', 127],
    ])('should read an fx.%s frame into a yield of that kind', (kind, amount) => {
      const { readFx, mockPayloads } = makeSut();
      const payload = kind === 'xp' ? mockPayloads.xp : mockPayloads.gold;

      expect(readFx(payload)?.yielded).toEqual(expect.objectContaining({ kind, amount }));
    });

    it('should read an fx.levelup frame into its member', () => {
      const { readFx, mockPayloads } = makeSut();

      expect(readFx(mockPayloads.levelup)?.levelup).toEqual({
        memberId: 1,
        at: new Date(MOCK_CAPTURE_START_MS),
      });
    });

    it('should read an fx.heal frame into its target and amount', () => {
      const { readFx, mockPayloads } = makeSut();

      expect(readFx(mockPayloads.heal)?.heal).toEqual({
        targetId: 0,
        amount: 498,
        at: new Date(MOCK_CAPTURE_START_MS),
      });
    });

    it('should read an fx.projectile frame into its missile id and destination tile', () => {
      const { readFx, mockPayloads } = makeSut();

      expect(readFx(mockPayloads.projectile)?.projectile).toEqual({
        missileId: 38,
        fromX: 13,
        fromY: 4,
        toX: 7,
        toY: 3,
        at: new Date(MOCK_CAPTURE_START_MS),
      });
    });

    it('should read an fx.hit frame into its target, tile and amount', () => {
      const { readFx, mockPayloads } = makeSut();

      expect(readFx(mockPayloads.hit)?.hit).toEqual({
        targetId: 336,
        x: 7,
        y: 3,
        amount: 1067,
        crit: false,
        element: 'holy',
        at: new Date(MOCK_CAPTURE_START_MS),
      });
    });

    it.each([
      ['a projectile with no missile id', { t: 'projectile', fromX: 1, fromY: 2, toX: 3, toY: 4 }],
      ['a projectile with no destination', { t: 'projectile', missileId: 38, fromX: 1, fromY: 2 }],
      ['a hit with no target id', { t: 'hit', x: 7, y: 3, amount: 12, crit: false }],
      ['a hit with no tile', { t: 'hit', targetId: 336, amount: 12, crit: false }],
    ])('should skip %s rather than reading half of it', (_case, payload) => {
      const { readFx } = makeSut();

      const reading = readFx(payload);

      expect(reading).toBeDefined();
      expect([reading?.projectile, reading?.hit]).toEqual([undefined, undefined]);
    });

    it('should read an unknown subtype into none of the seven shapes rather than failing', () => {
      const { readFx } = makeSut();

      const reading = readFx({ t: 'someFutureFx', whatever: 1 });

      expect(reading).toBeDefined();
      expect([
        reading?.cast,
        reading?.attack,
        reading?.yielded,
        reading?.levelup,
        reading?.heal,
        reading?.projectile,
        reading?.hit,
      ]).toEqual([undefined, undefined, undefined, undefined, undefined, undefined, undefined]);
    });
  });

  describe('userscriptVersion', () => {
    it('should infer v1.2.0 from any of the subtypes v1.3.0 dropped', () => {
      const { sut, read } = makeSut();

      for (const line of mockV1_2_0FxFrames()) read(line);

      expect(sut.userscriptVersion).toBe('1.2.0');
    });

    it('should infer v1.3.0 from fx frames carrying none of them', () => {
      const { sut, readFx, mockPayloads } = makeSut();

      readFx(mockPayloads.cast);

      expect(sut.userscriptVersion).toBe('1.3.0');
    });

    it('should leave the version unknown when the capture carries no fx at all', () => {
      const { sut, read } = makeSut();

      read(mockJoinedFrame());
      read(mockLogWaveFrame());

      expect(sut.userscriptVersion).toBeUndefined();
    });

    it('should prefer the version the recorder declared over the one inferred from fx', () => {
      const { sut, read } = makeSut();

      read(mockRecorderConfigFrame({ userscriptVersion: '2.7.0' }));
      // The very frames that date a capture to 1.2.0 by inference. 2.6.0 re-enabled them, so the
      // inference is now actively wrong for a modern capture — the declaration must win.
      for (const line of mockV1_2_0FxFrames()) read(line);

      expect(sut.userscriptVersion).toBe('2.7.0');
    });

    it('should still infer for a capture recorded before the declaration existed', () => {
      const { sut, read } = makeSut();

      for (const line of mockV1_2_0FxFrames()) read(line);

      expect([sut.userscriptVersion, sut.recorderFxDrop]).toEqual(['1.2.0', undefined]);
    });
  });

  describe('recorderFxDrop', () => {
    it('should read the filter the recorder declared', () => {
      const { sut, read } = makeSut();

      read(mockRecorderConfigFrame({ fxDrop: ['effect', 'death'] }));

      expect(sut.recorderFxDrop).toEqual(['effect', 'death']);
    });

    it('should read an empty filter as dropping nothing, not as absent', () => {
      const { sut, read } = makeSut();

      read(mockRecorderConfigFrame({ fxDrop: [] }));

      expect(sut.recorderFxDrop).toEqual([]);
    });

    it('should ignore a malformed filter rather than record half of it', () => {
      const { sut, read } = makeSut();

      read(mockRecorderConfigFrame({ fxDrop: ['effect', 7] }));

      expect(sut.recorderFxDrop).toBeUndefined();
    });
  });

  describe('combatlog entries', () => {
    it('should read every entry in the batched array payload', () => {
      const { readCombatlog, mockEntries } = makeSut();

      const entries = readCombatlog([mockEntries.potion, mockEntries.dealt, mockEntries.taken]);

      expect(entries).toHaveLength(3);
      expect(entries.map((entry) => entry.kind)).toEqual([
        CombatEventKind.POTION,
        CombatEventKind.DEALT,
        CombatEventKind.TAKEN,
      ]);
    });

    it('should stamp every entry with the frame envelope timestamp', () => {
      const { readCombatlog, mockEntries } = makeSut();

      const entries = readCombatlog([mockEntries.dealt, mockEntries.healSelf]);

      expect(entries.map((entry) => entry.at)).toEqual([
        new Date(MOCK_CAPTURE_START_MS),
        new Date(MOCK_CAPTURE_START_MS),
      ]);
    });

    it('should keep amount, crit, fatal and killed on a dealt entry', () => {
      const { readCombatlog, mockEntries } = makeSut();

      const [entry] = readCombatlog([
        { ...mockEntries.dealt, crit: true, fatal: true, killed: true },
      ]);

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
      const { readCombatlog, mockEntries } = makeSut();

      const [entry] = readCombatlog([mockEntries.taken]);

      expect(entry).toEqual(
        expect.objectContaining({ hp: 349, mana: 0, foeName: 'Glooth Bandit' }),
      );
      expect(entry?.amount).toBeUndefined();
    });

    it('should route a mana potion amount to mana and leave hp absent', () => {
      const { readCombatlog, mockEntries } = makeSut();

      const [entry] = readCombatlog([mockEntries.potion]);

      expect(entry).toEqual(expect.objectContaining({ amount: 400, mana: 400 }));
      expect(entry?.hp).toBeUndefined();
    });

    it('should route a health potion amount to hp and leave mana absent', () => {
      const { readCombatlog, mockEntries } = makeSut();

      const [entry] = readCombatlog([{ ...mockEntries.potion, mana: false }]);

      expect(entry).toEqual(expect.objectContaining({ amount: 400, hp: 400 }));
      expect(entry?.mana).toBeUndefined();
    });

    it('should leave a heal entry without a foe', () => {
      const { readCombatlog, mockEntries } = makeSut();

      const [entry] = readCombatlog([mockEntries.healOther]);

      expect(entry).toEqual(
        expect.objectContaining({ kind: CombatEventKind.HEAL_OTHER, amount: 498 }),
      );
      expect(entry?.foeName).toBeUndefined();
    });

    it('should skip an entry whose kind the game added after this loader', () => {
      const { readCombatlog, mockEntries } = makeSut();

      const entries = readCombatlog([
        { k: 'lifeleech', voc: 'paladin', amount: 12 },
        mockEntries.dealt,
      ]);

      expect(entries).toHaveLength(1);
      expect(entries[0]?.kind).toBe(CombatEventKind.DEALT);
    });

    it('should read no entries from a frame that is not a combatlog', () => {
      const { read } = makeSut();

      expect(read(mockLogWaveFrame())?.entries).toEqual([]);
    });
  });

  describe('toCombatEvent', () => {
    it('should narrow the raw strings onto the domain enums', () => {
      const { readCombatlog, mockEntries } = makeSut();
      const [entry] = readCombatlog([mockEntries.dealt]);

      const event = toCombatEvent(entry!);

      expect(event?.vocation).toBe(Vocation.PALADIN);
      expect(event?.element).toBe(Element.HOLY);
    });

    it('should drop an entry naming a vocation the domain does not know', () => {
      const { readCombatlog, mockEntries } = makeSut();
      const [entry] = readCombatlog([{ ...mockEntries.dealt, voc: 'necromancer' }]);

      expect(toCombatEvent(entry!)).toBeUndefined();
    });

    it('should keep the event but drop an unknown element rather than inventing one', () => {
      const { readCombatlog, mockEntries } = makeSut();
      const [entry] = readCombatlog([{ ...mockEntries.dealt, el: 'plasma' }]);

      const event = toCombatEvent(entry!);

      expect(event).toBeDefined();
      expect(event?.element).toBeUndefined();
    });
  });
});
