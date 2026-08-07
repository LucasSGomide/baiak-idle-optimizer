import { BadRequestException } from '@nestjs/common';

import { CombatEvent } from '../entity/combat-event.entity';
import { SpellGroup, YieldKind } from '../entity/fx-event.entity';
import { Roster } from '../entity/roster.entity';
import { Wave } from '../entity/wave.entity';
import { CaptureKind } from '../value-object/capture-kind.enum';
import { CombatEventKind } from '../value-object/combat-event-kind.enum';
import { Vocation } from '../value-object/vocation.enum';
import {
  Capture,
  type CapturePropsType,
  type CombatEntryType,
  type FxReadingsType,
  type PartyShapeType,
  type WaveAnnouncementType,
} from './capture.aggregate';

const START = new Date('2026-01-01T00:00:00.000Z');
const START_MS = START.getTime();

function announcement(overrides?: Partial<WaveAnnouncementType>): WaveAnnouncementType {
  return { waveNo: 1, isBoss: false, at: START, ...overrides };
}

/** Announces `count` waves 10 seconds apart, marking wave 10 of 10 as the stage boss. */
function cycleAnnouncements(cycleIndex: number, count = 10): WaveAnnouncementType[] {
  return Array.from({ length: count }, (_unused, index) => {
    const waveNo = index + 1;

    return announcement({
      waveNo,
      isBoss: waveNo === 10,
      at: new Date(START_MS + (cycleIndex * 10 + index) * 10_000),
    });
  });
}

type MakeSutPropsType = {
  overrides?: Partial<CapturePropsType>;
};

function makeSut(props?: MakeSutPropsType) {
  const mockWaves = [
    Wave.create({
      cycle: 1,
      waveNo: 1,
      isBoss: false,
      startedAt: START,
      endedAt: new Date('2026-01-01T00:00:14.000Z'),
    }),
    Wave.create({
      cycle: 1,
      waveNo: 2,
      isBoss: false,
      startedAt: new Date('2026-01-01T00:00:14.000Z'),
      endedAt: undefined,
    }),
  ];

  const mockProps: CapturePropsType = {
    fileSha256: 'a'.repeat(64),
    kind: CaptureKind.HUNT,
    name: undefined,
    filePath: '/any-capture-root/aaaa.ndjson',
    userscriptVersion: '1.3.0',
    recorderFxDrop: undefined,
    huntGameKey: 'glooth-cave',
    huntName: 'Glooth Bandit',
    startedAt: START,
    endedAt: new Date('2026-01-01T02:03:00.000Z'),
    waves: mockWaves,
    ...props?.overrides,
  };

  return { sut: Capture.create(mockProps), mockProps, mockWaves };
}

/** How long capture 68's Rupture fight ran before the kill — 470 seconds, to the second. */
const BOSS_KILL_OFFSET_MS = 470_000;

/**
 * Capture 68's shape: no wave announced while the boss is fought, one synthetic phase covering the
 * fight, and the single announcement the game makes when the player is returned to the hunt.
 */
function makeBossRunSut() {
  const killedAt = new Date(START_MS + BOSS_KILL_OFFSET_MS);
  const waves = Capture.segmentBossRun(
    START,
    [{ name: 'Rupture', at: killedAt }],
    [announcement({ at: killedAt })],
  );

  return {
    sut: Capture.create({
      fileSha256: 'a'.repeat(64),
      kind: CaptureKind.BOSS_RUN,
      name: 'Rupture - 1',
      filePath: '/any-capture-root/aaaa.ndjson',
      userscriptVersion: '1.3.0',
      recorderFxDrop: undefined,
      huntGameKey: undefined,
      huntName: 'Cobras',
      startedAt: START,
      endedAt: killedAt,
      waves,
    }),
    killedAt,
  };
}

/** The reference captures' party — paladin and druid, one character per vocation. */
const mockParty: PartyShapeType = {
  vocations: new Set([Vocation.PALADIN, Vocation.DRUID]),
  names: new Set(['Finório', 'Finéco']),
};

function combatEntry(
  offsetMs: number,
  overrides?: Partial<CombatEntryType & { vocation: Vocation }>,
): CombatEntryType {
  return {
    event: CombatEvent.create({
      kind: CombatEventKind.DEALT,
      vocation: overrides?.vocation ?? Vocation.PALADIN,
      foeName: 'Glooth Bandit',
      foeInstanceId: undefined,
      sourceKind: undefined,
      abilityId: undefined,
      element: undefined,
      amount: 247,
      hp: undefined,
      mana: undefined,
      crit: false,
      fatal: false,
      killed: false,
      at: new Date(START_MS + offsetMs),
    }),
    targetName: overrides?.targetName,
  };
}

function fxReadings(overrides?: Partial<FxReadingsType>): FxReadingsType {
  return { casts: [], attacks: [], yields: [], levelups: [], levelupLogs: [], ...overrides };
}

describe('Capture', () => {
  describe('create', () => {
    it('should reject a sha256 that is not 64 lowercase hex characters', () => {
      expect(() => makeSut({ overrides: { fileSha256: 'not-a-hash' } })).toThrow(
        BadRequestException,
      );
    });

    it('should reject a capture that ended before it started', () => {
      expect(() =>
        makeSut({ overrides: { endedAt: new Date('2025-12-31T00:00:00.000Z') } }),
      ).toThrow(BadRequestException);
    });

    it('should drop the hunt a boss run carries, whichever source named it', () => {
      // Captures 68–71 all resolved `Cobras` from announcements that arrived once the fight was
      // over. A boss run has no hunt, so neither source is kept (roadmap 50).
      const { sut } = makeSut({
        overrides: {
          kind: CaptureKind.BOSS_RUN,
          huntGameKey: 'glooth-cave',
          huntName: 'Cobras',
        },
      });

      expect(sut.kind).toBe(CaptureKind.BOSS_RUN);
      expect(sut.huntGameKey).toBeUndefined();
      expect(sut.huntName).toBeUndefined();
    });

    it('should keep the hunt a hunt capture carries', () => {
      const { sut } = makeSut();

      expect(sut.kind).toBe(CaptureKind.HUNT);
      expect(sut.huntGameKey).toBe('glooth-cave');
      expect(sut.huntName).toBe('Glooth Bandit');
    });

    it('should accept a capture with no end, which is how a killed recording looks', () => {
      const { sut } = makeSut({ overrides: { endedAt: undefined } });

      expect(sut.endedAt).toBeUndefined();
    });

    it('should reject two waves whose windows overlap', () => {
      const overlapping = [
        Wave.create({
          cycle: 1,
          waveNo: 1,
          isBoss: false,
          startedAt: START,
          // Runs five seconds past the moment wave 2 opens.
          endedAt: new Date('2026-01-01T00:00:19.000Z'),
        }),
        Wave.create({
          cycle: 1,
          waveNo: 2,
          isBoss: false,
          startedAt: new Date('2026-01-01T00:00:14.000Z'),
          endedAt: undefined,
        }),
      ];

      expect(() => makeSut({ overrides: { waves: overlapping } })).toThrow(BadRequestException);
    });

    it('should reject waves whose start times are not monotonically increasing', () => {
      const backwards = [
        Wave.create({
          cycle: 1,
          waveNo: 1,
          isBoss: false,
          startedAt: new Date('2026-01-01T00:00:14.000Z'),
          endedAt: undefined,
        }),
        Wave.create({ cycle: 1, waveNo: 2, isBoss: false, startedAt: START, endedAt: undefined }),
      ];

      expect(() => makeSut({ overrides: { waves: backwards } })).toThrow(BadRequestException);
    });

    it('should accept a capture that announced no waves — that is short, not corrupt', () => {
      const { sut } = makeSut({ overrides: { waves: [] } });

      expect(sut.waves).toEqual([]);
    });
  });

  describe('inferKind', () => {
    it('should read a capture whose waves are announced as a hunt', () => {
      expect(Capture.inferKind([], cycleAnnouncements(0))).toBe(CaptureKind.HUNT);
    });

    it('should read a stage boss killed inside the announced run as a hunt', () => {
      // Wave 10 of 10 of an ordinary stage — the name carries the ` Boss` suffix, and the kill
      // lands well after wave 1 was announced.
      const defeats = [{ name: 'Draken Warmaster Boss', at: new Date(START_MS + 90_000) }];

      expect(Capture.inferKind(defeats, cycleAnnouncements(0))).toBe(CaptureKind.HUNT);
    });

    it('should read a standalone boss killed before any wave was announced as a boss run', () => {
      // Capture 68's shape: eight minutes of Rupture, then the game returns the player to the hunt
      // and announces wave 1 on the same millisecond as the kill.
      const killedAt = new Date(START_MS + 500_000);
      const defeats = [{ name: 'Rupture', at: killedAt }];

      expect(Capture.inferKind(defeats, [announcement({ at: killedAt })])).toBe(
        CaptureKind.BOSS_RUN,
      );
    });

    it('should read a standalone boss in a file that announced no wave at all as a boss run', () => {
      const defeats = [{ name: 'Vladrukh', at: new Date(START_MS + 60_000) }];

      expect(Capture.inferKind(defeats, [])).toBe(CaptureKind.BOSS_RUN);
    });

    it('should read a capture with no boss kill at all as a hunt', () => {
      expect(Capture.inferKind([], [])).toBe(CaptureKind.HUNT);
    });
  });

  describe('segmentBossRun', () => {
    const killedAt = new Date(START_MS + 470_000);
    const bossDefeats = [{ name: 'Rupture', at: killedAt }];

    it('should cover the fight with one phase running from the first frame to the kill', () => {
      const [phase] = Capture.segmentBossRun(START, bossDefeats, []);

      expect(phase?.startedAt).toEqual(START);
      expect(phase?.endedAt).toEqual(killedAt);
    });

    it('should not mark the phase as a boss wave, which means a hunt stage boss', () => {
      const [phase] = Capture.segmentBossRun(START, bossDefeats, []);

      expect(phase?.isBoss).toBe(false);
      expect([phase?.cycle, phase?.waveNo]).toEqual([0, 0]);
    });

    it('should keep the waves announced after the kill, which are the hunt walked back into', () => {
      // Capture 71's shape: the boss, then six announced Cobras waves.
      const announcements = [
        announcement({ waveNo: 1, at: killedAt }),
        announcement({ waveNo: 2, at: new Date(START_MS + 500_000) }),
      ];

      const waves = Capture.segmentBossRun(START, bossDefeats, announcements);

      expect(waves).toHaveLength(3);
      expect(waves.map((each) => [each.cycle, each.waveNo])).toEqual([
        [0, 0],
        [1, 1],
        [1, 2],
      ]);
    });

    it('should end the phase at the later kill when one window recorded two bosses', () => {
      const laterKill = new Date(START_MS + 900_000);
      const waves = Capture.segmentBossRun(
        START,
        [...bossDefeats, { name: 'Vladrukh', at: laterKill }],
        [],
      );

      expect(waves[0]?.endedAt).toEqual(laterKill);
    });
  });

  describe('segment', () => {
    it('should close each wave at the next announcement and leave the last one open', () => {
      const waves = Capture.segment([
        announcement({ waveNo: 1 }),
        announcement({ waveNo: 2, at: new Date(START_MS + 14_000) }),
      ]);

      expect(waves[0]?.startedAt).toEqual(START);
      expect(waves[0]?.endedAt).toEqual(new Date(START_MS + 14_000));
      expect(waves[1]?.endedAt).toBeUndefined();
    });

    it('should mark wave 10 of 10 as the boss when the announcement carries the marker', () => {
      const [wave] = Capture.segment([announcement({ waveNo: 10, isBoss: true })]);

      expect(wave?.isBoss).toBe(true);
    });

    it('should not mark wave 10 as the boss without the marker', () => {
      const [wave] = Capture.segment([announcement({ waveNo: 10 })]);

      expect(wave?.isBoss).toBe(false);
    });

    it('should start a new cycle when the wave number stops advancing', () => {
      const waves = Capture.segment([...cycleAnnouncements(0), ...cycleAnnouncements(1)]);

      expect(waves).toHaveLength(20);
      expect(waves.slice(0, 10).every((wave) => wave.cycle === 1)).toBe(true);
      expect(waves.slice(10).every((wave) => wave.cycle === 2)).toBe(true);
      // The pair that would collide on (capture_id, wave_no) without a cycle.
      expect(waves[0]?.waveNo).toBe(waves[10]?.waveNo);
    });

    it('should treat a repeated wave number as a new cycle', () => {
      const waves = Capture.segment([
        announcement({ waveNo: 3 }),
        announcement({ waveNo: 3, at: new Date(START_MS + 10_000) }),
      ]);

      expect(waves.map((wave) => wave.cycle)).toEqual([1, 2]);
    });

    it('should cut nothing when no wave was ever announced', () => {
      expect(Capture.segment([])).toEqual([]);
    });

    it('should cut waves a capture accepts — segmentation cannot produce an invalid list', () => {
      const waves = Capture.segment([...cycleAnnouncements(0), ...cycleAnnouncements(1)]);

      expect(() => makeSut({ overrides: { waves } })).not.toThrow();
    });
  });

  describe('waveAt', () => {
    it('should return the wave live at the instant', () => {
      const { sut } = makeSut();

      expect(sut.waveAt(new Date('2026-01-01T00:00:05.000Z'))?.waveNo).toBe(1);
    });

    it('should attribute an instant after the last announcement to the still-open final wave', () => {
      const { sut } = makeSut();

      expect(sut.waveAt(new Date('2026-01-01T01:00:00.000Z'))?.waveNo).toBe(2);
    });

    it('should return undefined before the first announced wave, so the event is dropped not misattributed', () => {
      const { sut } = makeSut();

      expect(sut.waveAt(new Date('2025-12-31T23:59:59.000Z'))).toBeUndefined();
    });

    it('should return the synthetic phase throughout a boss run', () => {
      const { sut } = makeBossRunSut();

      // The instants that used to resolve to nothing: the start of the fight, the middle of it, and
      // the millisecond before the kill.
      for (const offsetMs of [0, 235_000, BOSS_KILL_OFFSET_MS - 1]) {
        expect(sut.waveAt(new Date(START_MS + offsetMs))?.waveNo).toBe(0);
      }
    });
  });

  describe('attribute', () => {
    it('should attach each entry to the wave live at its timestamp, without being told an index', () => {
      const { sut } = makeSut();

      sut.attribute([combatEntry(5_000), combatEntry(20_000)], mockParty);

      expect(sut.combatEvents.map((each) => each.wave.waveNo)).toEqual([1, 2]);
    });

    it('should keep the acting vocation on the event rather than a character id', () => {
      const { sut } = makeSut();

      sut.attribute([combatEntry(5_000, { vocation: Vocation.DRUID })], mockParty);

      expect(sut.combatEvents[0]?.event.vocation).toBe(Vocation.DRUID);
    });

    it('should count an entry preceding the first wave and attach it to none', () => {
      const { sut } = makeSut();

      const report = sut.attribute([combatEntry(-5_000), combatEntry(5_000)], mockParty);

      expect(sut.combatEvents).toHaveLength(1);
      expect(report.noWave).toBe(1);
      expect(report.droppedEvents).toBe(1);
    });

    /**
     * The assertion that proves roadmap 50. Every one of these entries used to be counted into
     * `noWave` and thrown away — 1,375 hits on Rupture, 1,360 on Vladrukh, none of them loaded.
     */
    it('should drop nothing from a boss run, where no wave was ever announced', () => {
      const { sut } = makeBossRunSut();

      const report = sut.attribute(
        [combatEntry(0), combatEntry(235_000), combatEntry(BOSS_KILL_OFFSET_MS - 1)],
        mockParty,
      );

      expect(report.noWave).toBe(0);
      expect(report.droppedEvents).toBe(0);
      expect(sut.combatEvents).toHaveLength(3);
    });

    it('should count an entry whose vocation the party does not cover and drop it', () => {
      const { sut } = makeSut();

      const report = sut.attribute(
        [combatEntry(5_000), combatEntry(6_000, { vocation: Vocation.KNIGHT })],
        mockParty,
      );

      expect(sut.combatEvents).toHaveLength(1);
      expect(report.unresolvedVocations).toEqual([Vocation.KNIGHT]);
      expect(report.droppedEvents).toBe(1);
    });

    it('should report each unresolved vocation once, so the caller logs one line not one per row', () => {
      const { sut } = makeSut();

      const report = sut.attribute(
        [
          combatEntry(5_000, { vocation: Vocation.KNIGHT }),
          combatEntry(6_000, { vocation: Vocation.KNIGHT }),
          combatEntry(7_000, { vocation: Vocation.KNIGHT }),
        ],
        mockParty,
      );

      expect(report.unresolvedVocations).toEqual([Vocation.KNIGHT]);
      expect(report.droppedEvents).toBe(3);
    });

    it('should keep a heal naming somebody outside the party and report the target', () => {
      const { sut } = makeSut();

      const report = sut.attribute([combatEntry(5_000, { targetName: 'Someone Else' })], mockParty);

      // The heal still happened and still counts for its healer — not a dropped event.
      expect(sut.combatEvents).toHaveLength(1);
      expect(report.droppedEvents).toBe(0);
      expect(report.unresolvedTargets).toEqual(['Someone Else']);
    });

    it('should not report a heal target the party does cover', () => {
      const { sut } = makeSut();

      const report = sut.attribute([combatEntry(5_000, { targetName: 'Finório' })], mockParty);

      expect(report.unresolvedTargets).toEqual([]);
    });
  });

  describe('attributeFx', () => {
    it('should attach each fx kind to the wave live at its timestamp', () => {
      const { sut } = makeSut();

      sut.attributeFx(
        fxReadings({
          casts: [
            {
              memberId: 0,
              words: 'exori dir san',
              cdMs: 4000,
              gcdMs: 2000,
              group: SpellGroup.ATTACK,
              at: new Date(START_MS + 5_000),
            },
          ],
          attacks: [{ memberId: 0, intervalMs: 1606.4, at: new Date(START_MS + 20_000) }],
          yields: [{ kind: YieldKind.XP, amount: 2280, at: new Date(START_MS + 5_000) }],
        }),
      );

      expect(sut.casts[0]?.wave.waveNo).toBe(1);
      expect(sut.attackTicks[0]?.wave.waveNo).toBe(2);
      expect(sut.yields[0]?.event.amount).toBe(2280);
    });

    it('should drop an fx row that precedes the first wave', () => {
      const { sut } = makeSut();

      sut.attributeFx(
        fxReadings({
          yields: [{ kind: YieldKind.GOLD, amount: 127, at: new Date(START_MS - 5_000) }],
        }),
      );

      expect(sut.yields).toEqual([]);
    });

    it('should keep an fx row whose member no roster signal resolved', () => {
      const { sut } = makeSut();

      sut.attributeFx(
        fxReadings({
          casts: [
            {
              memberId: 3,
              words: 'exura sio',
              cdMs: undefined,
              gcdMs: undefined,
              group: undefined,
              at: new Date(START_MS + 5_000),
            },
          ],
        }),
      );

      // The cast still happened and still belongs to its wave; who cast it is the roster's problem.
      expect(sut.casts).toHaveLength(1);
      expect(sut.casts[0]?.event.memberId).toBe(3);
    });

    it('should pair a levelup with a log frame a millisecond away', () => {
      const { sut } = makeSut();

      sut.attributeFx(
        fxReadings({
          levelups: [{ memberId: 1, at: new Date(START_MS + 5_000) }],
          // Three of the eight pairs in the reference capture are offset by exactly this much.
          levelupLogs: [{ level: 161, at: new Date(START_MS + 5_001) }],
        }),
      );

      expect(sut.levelups[0]?.event.level).toBe(161);
    });

    it('should leave the level unattributed when two members levelled in the same window', () => {
      const { sut } = makeSut();

      sut.attributeFx(
        fxReadings({
          levelups: [{ memberId: 1, at: new Date(START_MS + 5_000) }],
          levelupLogs: [
            { level: 161, at: new Date(START_MS + 5_000) },
            { level: 92, at: new Date(START_MS + 5_010) },
          ],
        }),
      );

      expect(sut.levelups[0]?.event.level).toBeUndefined();
    });

    it('should leave the level unattributed when no log frame is near the levelup', () => {
      const { sut } = makeSut();

      sut.attributeFx(
        fxReadings({
          levelups: [{ memberId: 1, at: new Date(START_MS + 5_000) }],
          levelupLogs: [{ level: 161, at: new Date(START_MS + 9_000) }],
        }),
      );

      expect(sut.levelups[0]?.event.level).toBeUndefined();
    });
  });

  describe('assignId', () => {
    it('should have no id until the capture has been stored', () => {
      const { sut } = makeSut();

      expect(sut.id).toBeUndefined();
    });

    it('should carry the stored row id once assigned', () => {
      const { sut } = makeSut();

      sut.assignId(42);

      expect(sut.id).toBe(42);
    });

    it('should accept the same id twice, so a re-load of the same row is not a conflict', () => {
      const { sut } = makeSut();

      sut.assignId(42);

      expect(() => sut.assignId(42)).not.toThrow();
    });

    it('should refuse a second, different id — two rows cannot claim one aggregate', () => {
      const { sut } = makeSut();
      sut.assignId(42);

      expect(() => sut.assignId(43)).toThrow(BadRequestException);
    });
  });

  describe('assignRoster', () => {
    it('should hold the party the capture was recorded with', () => {
      const { sut } = makeSut();
      const roster = Roster.resolve({
        casts: [{ memberId: 0, at: new Date(START_MS + 5_000) }],
        actions: [
          {
            vocation: Vocation.PALADIN,
            targetName: undefined,
            amount: 247,
            at: new Date(START_MS + 5_010),
          },
        ],
        heals: [],
        levelups: [],
        levelupLogs: [],
      });

      sut.assignRoster(roster);

      expect(sut.roster?.members).toEqual([
        expect.objectContaining({ memberId: 0, vocation: Vocation.PALADIN }),
      ]);
    });
  });
});
