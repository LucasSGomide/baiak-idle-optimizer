import { BadRequestException, HttpException, InternalServerErrorException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { Capture } from '../../domain/aggregate/capture.aggregate';
import { Vocation } from '../../domain/value-object/vocation.enum';
import {
  CAPTURE_REPOSITORY,
  type CaptureRepository,
} from '../../domain/repository/capture.repository';
import {
  MOCK_SAVED_CAPTURE_ID,
  mockCaptureRepositoryFactory,
} from '../../domain/repository/capture.repository.mock';
import { CaptureKind } from '../../domain/value-object/capture-kind.enum';
import { HeterogeneityReason } from '../../domain/value-object/heterogeneity-reason.enum';
import { CHARACTER_DAO, type CharacterBracketReadModel } from '../dao/character.dao';
import { mockCharacterDaoFactory } from '../dao/character.dao.mock';
import { MISSILE_ABILITY_DAO } from '../dao/missile-ability.dao';
import { mockMissileAbilityDaoFactory } from '../dao/missile-ability.dao.mock';
import { CAPTURE_PORT } from '../port/capture.port';
import { mockCaptureLines, mockCapturePortFactory } from '../port/capture.port.mock';
import {
  mockCombatlogFrame,
  mockFxFrame,
  mockJoinedFrame,
  mockLevelupLogFrame,
  mockLogTextFrame,
  mockLogWaveFrame,
  mockSharedFxFrames,
  mockV1_2_0FxFrames,
  MOCK_CAPTURE_START_MS,
  MOCK_COMBATLOG_ENTRIES,
  MOCK_FX_PAYLOADS,
} from './capture-frame.mock';
import { LoadCaptureUseCase } from './load-capture.use-case';

/** A window uuid is a temp filename and nothing more — it never reaches a row. */
const MOCK_WINDOW_UUID = '0f3c1d9e-6a2b-4c8f-9d10-7e5b4a2c1f66';

type MakeSutPropsType = {
  lines?: string[];
  brackets?: CharacterBracketReadModel[];
};

/**
 * One character's snapshots on either side of the capture window. Snapshot linking folded into
 * this use case from a service, and these are its cases — driven through `execute` now, because
 * the linking is private to the use case that owns it.
 */
function bracket(props?: {
  characterId?: number;
  beforeHash?: string;
  afterHash?: string;
  omitBefore?: boolean;
  omitAfter?: boolean;
}): CharacterBracketReadModel {
  const characterId = props?.characterId ?? 7;

  return {
    characterId,
    before:
      props?.omitBefore === true
        ? undefined
        : {
            snapshotId: 100 + characterId,
            characterId,
            capturedAt: new Date('2025-12-31T23:00:00.000Z'),
            lastSeenAt: new Date('2025-12-31T23:00:00.000Z'),
            buildHash: props?.beforeHash ?? 'a'.repeat(64),
          },
    after:
      props?.omitAfter === true
        ? undefined
        : {
            snapshotId: 200 + characterId,
            characterId,
            capturedAt: new Date('2026-01-01T03:00:00.000Z'),
            lastSeenAt: new Date('2026-01-01T03:00:00.000Z'),
            buildHash: props?.afterHash ?? 'a'.repeat(64),
          },
  };
}

/** A minimal but structurally real capture: joined, two announced waves, some fx. */
function v1_3_0Lines(): string[] {
  return [
    mockJoinedFrame(),
    mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
    ...mockSharedFxFrames(MOCK_CAPTURE_START_MS + 1_000),
    mockLogTextFrame({ at: MOCK_CAPTURE_START_MS + 13_000 }),
    mockLogWaveFrame({ w: 2, at: MOCK_CAPTURE_START_MS + 14_000 }),
  ];
}

async function makeSut(props?: MakeSutPropsType) {
  const { mockCapturePort } = mockCapturePortFactory();
  const { mockCaptureRepository } = mockCaptureRepositoryFactory();
  const { mockCharacterDao } = mockCharacterDaoFactory();
  const { mockMissileAbilityDao } = mockMissileAbilityDaoFactory();

  mockCapturePort.readLines.mockReturnValue(mockCaptureLines(props?.lines ?? v1_3_0Lines()));
  mockCharacterDao.listSnapshotBrackets.mockResolvedValue(props?.brackets ?? [bracket()]);

  const module = await Test.createTestingModule({
    providers: [
      LoadCaptureUseCase,
      { provide: CAPTURE_PORT, useValue: mockCapturePort },
      { provide: CAPTURE_REPOSITORY, useValue: mockCaptureRepository },
      { provide: CHARACTER_DAO, useValue: mockCharacterDao },
      { provide: MISSILE_ABILITY_DAO, useValue: mockMissileAbilityDao },
    ],
  }).compile();

  return {
    sut: module.get(LoadCaptureUseCase),
    mockMissileAbilityDao,
    mockCapturePort,
    mockCaptureRepository,
    mockCharacterDao,
    mockWindowUuid: MOCK_WINDOW_UUID,
  };
}

/** What `findBySha256` returns for a file that was already ingested. */
function alreadyLoadedCapture(): Capture {
  return Capture.create({
    fileSha256: 'a'.repeat(64),
    kind: CaptureKind.HUNT,
    name: undefined,
    filePath: '/any-capture-root/aaaa.ndjson',
    userscriptVersion: '1.3.0',
    recorderFxDrop: undefined,
    huntGameKey: 'glooth-cave',
    huntName: 'Glooth Bandit',
    startedAt: new Date(MOCK_CAPTURE_START_MS),
    endedAt: new Date(MOCK_CAPTURE_START_MS + 14_000),
    waves: [],
  });
}

/** The attributed combat events on the aggregate the use case handed the repository. */
function savedEvents(mockCaptureRepository: jest.Mocked<CaptureRepository>) {
  return savedCapture(mockCaptureRepository).combatEvents;
}

/** The wave index of an attributed event, which the aggregate now expresses as a Wave. */
function waveIndexOf(capture: Capture, wave: (typeof capture.waves)[number]): number {
  return capture.waves.indexOf(wave);
}

/** The aggregate the use case handed the repository. */
function savedCapture(mockCaptureRepository: jest.Mocked<CaptureRepository>): Capture {
  const [saved] = mockCaptureRepository.save.mock.calls[0] ?? [];

  if (saved === undefined) {
    throw new Error('Expected the use case to have saved a capture, but save was never called');
  }

  return saved;
}

describe('LoadCaptureUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should store the file and persist a capture with one wave per announcement', async () => {
      const { sut, mockCapturePort, mockCaptureRepository, mockWindowUuid } = await makeSut();
      const result = await sut.execute(mockWindowUuid);

      expect(mockCapturePort.store).toHaveBeenCalledTimes(1);
      // Addressed by uuid; the path came from the port, never from the caller.
      expect(mockCapturePort.tempPathFor).toHaveBeenCalledWith(mockWindowUuid);
      expect(mockCapturePort.store).toHaveBeenCalledWith(
        `/any-capture-temp/${mockWindowUuid}.ndjson`,
      );
      expect(mockCaptureRepository.save).toHaveBeenCalledTimes(1);
      expect(savedCapture(mockCaptureRepository).waves).toHaveLength(2);
      // Counted off the aggregate, so these are what the default fixture's frames actually carry —
      // the repository no longer supplies a tally the mock could invent.
      expect(result).toEqual({
        captureId: MOCK_SAVED_CAPTURE_ID,
        waveCount: 2,
        combatEventCount: 0,
        castCount: 1,
        attackTickCount: 1,
        yieldCount: 1,
        levelupCount: 0,
        memberCount: 0,
        skippedLines: 0,
        droppedEvents: 0,
        attributedSources: 0,
        alreadyLoaded: false,
      });
    });

    it('should record the hunt game key from the joined frame', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut();

      await sut.execute(mockWindowUuid);

      expect(savedCapture(mockCaptureRepository).huntGameKey).toBe('glooth-cave');
    });

    /**
     * Roadmap 19 gated buffering on Record, so a window opened after the room was joined never sees a
     * `joined` frame. The wave announcements name the hunt every ten seconds, which is the only thing
     * left to read it from.
     */
    it('should resolve the hunt name from a wave announcement when no joined frame arrived', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        lines: [mockLogWaveFrame({ w: 4, hunt: 'Orclops', at: MOCK_CAPTURE_START_MS })],
      });

      await sut.execute(mockWindowUuid);

      const capture = savedCapture(mockCaptureRepository);
      expect(capture.huntName).toBe('Orclops');
      expect(capture.huntGameKey).toBeUndefined();
    });

    it('should prefer the joined frame game key over the announced hunt name', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut();

      await sut.execute(mockWindowUuid);

      const capture = savedCapture(mockCaptureRepository);
      expect(capture.huntGameKey).toBe('glooth-cave');
      // Carried too, so the repository can fall back on it if the key has no reference row.
      expect(capture.huntName).toBe('Glooth Bandit');
    });

    it('should reject a capture whose wave announcements name two different hunts', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        lines: [
          mockLogWaveFrame({ w: 9, hunt: 'Orclops', at: MOCK_CAPTURE_START_MS }),
          mockLogWaveFrame({ w: 10, hunt: 'Wyrm', at: MOCK_CAPTURE_START_MS + 9_000 }),
        ],
      });

      await expect(sut.execute(mockWindowUuid)).rejects.toThrow(BadRequestException);

      expect(mockCaptureRepository.save).not.toHaveBeenCalled();
    });

    it('should still announce a wave whose frame carries no hunt name', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        lines: [
          mockJoinedFrame(),
          mockLogWaveFrame({ w: 1, hunt: '', at: MOCK_CAPTURE_START_MS }),
          mockLogWaveFrame({ w: 2, hunt: '', at: MOCK_CAPTURE_START_MS + 9_000 }),
        ],
      });

      await sut.execute(mockWindowUuid);

      const capture = savedCapture(mockCaptureRepository);
      expect(capture.waves).toHaveLength(2);
      expect(capture.huntName).toBeUndefined();
    });

    /** A null `capture.hunt_id` is what let roadmap 19's regression ship unnoticed. */
    it('should reject a capture that resolves no hunt from either source', async () => {
      const { sut, mockCapturePort, mockCaptureRepository, mockWindowUuid } = await makeSut({
        lines: [mockLogTextFrame(), ...mockSharedFxFrames(MOCK_CAPTURE_START_MS + 1_000)],
      });

      await expect(sut.execute(mockWindowUuid)).rejects.toThrow(BadRequestException);

      expect(mockCaptureRepository.save).not.toHaveBeenCalled();
      expect(mockCapturePort.deleteTemp).toHaveBeenCalledWith(mockWindowUuid);
    });

    it('should bound the capture by the first and last frame timestamps', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut();

      await sut.execute(mockWindowUuid);

      const capture = savedCapture(mockCaptureRepository);
      expect(capture.startedAt).toEqual(new Date(MOCK_CAPTURE_START_MS));
      expect(capture.endedAt).toEqual(new Date(MOCK_CAPTURE_START_MS + 14_000));
    });

    it('should skip re-loading a file already in the database', async () => {
      const { sut, mockCapturePort, mockCaptureRepository, mockWindowUuid } = await makeSut();
      mockCaptureRepository.findBySha256.mockResolvedValue(alreadyLoadedCapture());

      const result = await sut.execute(mockWindowUuid);

      expect(result).toEqual({
        captureId: undefined,
        waveCount: 0,
        combatEventCount: 0,
        castCount: 0,
        attackTickCount: 0,
        yieldCount: 0,
        levelupCount: 0,
        memberCount: 0,
        skippedLines: 0,
        droppedEvents: 0,
        attributedSources: 0,
        alreadyLoaded: true,
      });
      expect(mockCaptureRepository.save).not.toHaveBeenCalled();
      // Short-circuits before spending a pass over 37 MB.
      expect(mockCapturePort.readLines).not.toHaveBeenCalled();
      // …and still clears the temp file, rather than leaving it for the boot sweep.
      expect(mockCapturePort.deleteTemp).toHaveBeenCalledWith(mockWindowUuid);
    });

    it('should parse a v1.2.0 capture and date it by the dropped fx subtypes', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        lines: [
          mockJoinedFrame(),
          mockLogWaveFrame({ w: 1 }),
          ...mockV1_2_0FxFrames(MOCK_CAPTURE_START_MS + 500),
          ...mockSharedFxFrames(MOCK_CAPTURE_START_MS + 1_000),
        ],
      });

      await sut.execute(mockWindowUuid);

      expect(savedCapture(mockCaptureRepository).userscriptVersion).toBe('1.2.0');
    });

    it('should date a capture without the dropped fx subtypes as v1.3.0', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut();

      await sut.execute(mockWindowUuid);

      expect(savedCapture(mockCaptureRepository).userscriptVersion).toBe('1.3.0');
    });

    it('should leave the version unknown when the capture carries no fx at all', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        lines: [mockJoinedFrame(), mockLogWaveFrame({ w: 1 })],
      });

      await sut.execute(mockWindowUuid);

      expect(savedCapture(mockCaptureRepository).userscriptVersion).toBeUndefined();
    });

    it('should count a truncated trailing line as skipped rather than failing the load', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        lines: [
          mockJoinedFrame(),
          mockLogWaveFrame({ w: 1 }),
          '{"kind":"msg","socket":1,"type":"fx","payl',
        ],
      });

      const result = await sut.execute(mockWindowUuid);

      expect(result.skippedLines).toBe(1);
      expect(mockCaptureRepository.save).toHaveBeenCalledTimes(1);
    });

    it('should load a capture that announced no waves rather than failing', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        lines: [mockJoinedFrame(), mockLogTextFrame()],
      });

      await sut.execute(mockWindowUuid);

      expect(savedCapture(mockCaptureRepository).waves).toEqual([]);
    });

    it('should keep the acting vocation on each entry for the repository to resolve', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        lines: [
          mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
          mockCombatlogFrame(
            [MOCK_COMBATLOG_ENTRIES.dealt, MOCK_COMBATLOG_ENTRIES.healOther],
            MOCK_CAPTURE_START_MS + 1_000,
          ),
        ],
      });

      await sut.execute(mockWindowUuid);

      // The aggregate carries the vocation; mapping it onto a character row is persistence.
      expect(savedEvents(mockCaptureRepository).map((each) => each.event.vocation)).toEqual([
        Vocation.PALADIN,
        Vocation.DRUID,
      ]);
    });

    it('should attribute each entry to the wave live at its timestamp', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        lines: [
          mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
          mockCombatlogFrame([MOCK_COMBATLOG_ENTRIES.dealt], MOCK_CAPTURE_START_MS + 1_000),
          mockLogWaveFrame({ w: 2, at: MOCK_CAPTURE_START_MS + 14_000 }),
          mockCombatlogFrame([MOCK_COMBATLOG_ENTRIES.dealt], MOCK_CAPTURE_START_MS + 15_000),
        ],
      });

      await sut.execute(mockWindowUuid);

      const capture = savedCapture(mockCaptureRepository);
      expect(capture.combatEvents.map((each) => waveIndexOf(capture, each.wave))).toEqual([0, 1]);
    });

    it('should drop an entry preceding the first wave announcement rather than attaching it to wave 1', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        lines: [
          mockCombatlogFrame([MOCK_COMBATLOG_ENTRIES.dealt], MOCK_CAPTURE_START_MS - 5_000),
          mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
          mockCombatlogFrame([MOCK_COMBATLOG_ENTRIES.dealt], MOCK_CAPTURE_START_MS + 1_000),
        ],
      });

      const result = await sut.execute(mockWindowUuid);

      expect(savedEvents(mockCaptureRepository)).toHaveLength(1);
      expect(result.droppedEvents).toBe(1);
    });

    it('should skip an entry whose vocation has no character instead of throwing', async () => {
      const { sut, mockCaptureRepository, mockCharacterDao, mockWindowUuid } = await makeSut({
        lines: [
          mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
          mockCombatlogFrame(
            [MOCK_COMBATLOG_ENTRIES.dealt, MOCK_COMBATLOG_ENTRIES.healOther],
            MOCK_CAPTURE_START_MS + 1_000,
          ),
        ],
      });
      // A party with no druid — the healOther entry can resolve to nobody.
      mockCharacterDao.listPartyMembers.mockResolvedValue([
        { characterId: 7, name: 'Finório', vocation: Vocation.PALADIN },
      ]);

      const result = await sut.execute(mockWindowUuid);

      expect(savedEvents(mockCaptureRepository)).toHaveLength(1);
      expect(result.droppedEvents).toBe(1);
      expect(mockCaptureRepository.save).toHaveBeenCalledTimes(1);
    });

    it('should keep a heal naming somebody outside the party and leave its target unresolved', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        lines: [
          mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
          mockCombatlogFrame(
            [{ ...MOCK_COMBATLOG_ENTRIES.healOther, target: 'Someone Else' }],
            MOCK_CAPTURE_START_MS + 1_000,
          ),
        ],
      });

      const result = await sut.execute(mockWindowUuid);

      // The heal still happened and still counts for its healer — only `healing_received` loses a
      // beneficiary, so this is not a dropped event.
      const [saved] = savedEvents(mockCaptureRepository);
      expect(saved?.event.vocation).toBe(Vocation.DRUID);
      // The name is kept verbatim; it resolves to no character row, which is persistence's problem.
      expect(saved?.targetName).toBe('Someone Else');
      expect(result.droppedEvents).toBe(0);
    });

    it('should report the combat event count off the aggregate it built', async () => {
      const { sut, mockWindowUuid } = await makeSut({
        lines: [
          mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
          mockCombatlogFrame([MOCK_COMBATLOG_ENTRIES.dealt], MOCK_CAPTURE_START_MS + 1_000),
        ],
      });
      await expect(sut.execute(mockWindowUuid)).resolves.toEqual(
        expect.objectContaining({ combatEventCount: 1, droppedEvents: 0 }),
      );
    });

    it('should derive the roster from the cast vote and persist it with its evidence', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        lines: [
          mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
          mockFxFrame(MOCK_FX_PAYLOADS.cast, MOCK_CAPTURE_START_MS + 1_000),
          mockCombatlogFrame([MOCK_COMBATLOG_ENTRIES.dealt], MOCK_CAPTURE_START_MS + 1_010),
        ],
      });

      await sut.execute(mockWindowUuid);

      // slot 0 cast and the paladin acted at the same instant, so the vote names the vocation.
      expect(savedCapture(mockCaptureRepository).roster?.members).toEqual([
        {
          memberId: 0,
          vocation: 'paladin',
          name: undefined,
          resolvedBy: 'cast_vote',
          voteCount: 1,
        },
      ]);
    });

    it('should attribute fx events to their wave and keep their member index', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        lines: [
          mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
          mockFxFrame(MOCK_FX_PAYLOADS.cast, MOCK_CAPTURE_START_MS + 1_000),
          mockCombatlogFrame([MOCK_COMBATLOG_ENTRIES.dealt], MOCK_CAPTURE_START_MS + 1_010),
          mockFxFrame(MOCK_FX_PAYLOADS.attack, MOCK_CAPTURE_START_MS + 2_000),
          mockFxFrame(MOCK_FX_PAYLOADS.xp, MOCK_CAPTURE_START_MS + 3_000),
          mockFxFrame(MOCK_FX_PAYLOADS.gold, MOCK_CAPTURE_START_MS + 3_500),
        ],
      });

      await sut.execute(mockWindowUuid);

      const capture = savedCapture(mockCaptureRepository);
      expect(capture.casts).toHaveLength(1);
      expect(waveIndexOf(capture, capture.casts[0]!.wave)).toBe(0);
      expect(capture.casts[0]?.event.memberId).toBe(0);
      expect(capture.attackTicks[0]?.event.intervalMs).toBe(1606.425702811245);
      expect(capture.yields.map((each) => each.event.kind)).toEqual(['xp', 'gold']);
    });

    it('should record a levelup with the level from its co-timed log frame', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        lines: [
          mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
          mockFxFrame(MOCK_FX_PAYLOADS.levelup, MOCK_CAPTURE_START_MS + 1_000),
          mockLevelupLogFrame({ name: 'Finéco', level: 161, at: MOCK_CAPTURE_START_MS + 1_000 }),
        ],
      });

      await sut.execute(mockWindowUuid);

      const capture = savedCapture(mockCaptureRepository);
      expect(capture.levelups).toHaveLength(1);
      expect(capture.levelups[0]?.event.level).toBe(161);
      // The levelup signal named Finéco, so the roster carries the name for the repository to map.
      expect(capture.roster?.members).toEqual([
        expect.objectContaining({ memberId: 1, name: 'Finéco', resolvedBy: 'levelup' }),
      ]);
    });

    it('should read the level from a log frame a millisecond off the levelup frame', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        lines: [
          mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
          mockFxFrame(MOCK_FX_PAYLOADS.levelup, MOCK_CAPTURE_START_MS + 1_000),
          // Three of the eight pairs in the reference capture are offset by exactly this much;
          // matching on timestamp equality silently lost their levels.
          mockLevelupLogFrame({ name: 'Finéco', level: 161, at: MOCK_CAPTURE_START_MS + 1_001 }),
        ],
      });

      await sut.execute(mockWindowUuid);

      expect(savedCapture(mockCaptureRepository).levelups[0]?.event.level).toBe(161);
    });

    it('should leave an unresolved member null on its fx rows rather than dropping them', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        lines: [
          mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
          // A cast with nothing co-timed — no signal can name this member.
          mockFxFrame(MOCK_FX_PAYLOADS.cast, MOCK_CAPTURE_START_MS + 1_000),
        ],
      });

      await sut.execute(mockWindowUuid);

      const capture = savedCapture(mockCaptureRepository);
      // The cast still happened and still belongs to its wave; nobody owns it.
      expect(capture.casts).toHaveLength(1);
      expect(capture.roster?.members).toEqual([]);
    });

    it('should store an unknown spell group as absent rather than failing the load', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        lines: [
          mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
          mockFxFrame(
            { ...MOCK_FX_PAYLOADS.cast, group: 'someNewGroup' },
            MOCK_CAPTURE_START_MS + 1_000,
          ),
        ],
      });

      await sut.execute(mockWindowUuid);

      const capture = savedCapture(mockCaptureRepository);
      expect(capture.casts[0]?.event.group).toBeUndefined();
      expect(capture.casts[0]?.event.words).toBe('exori dir san');
    });

    it('should orchestrate named steps only, holding no attribution of its own', async () => {
      const { sut } = await makeSut();
      const own = Object.getOwnPropertyNames(Object.getPrototypeOf(sut));

      // The 533-line version did all of this inline. Attribution lives on `Capture` now, frame
      // reading on `CaptureFrameMapper` and roster voting on `Roster`.
      expect(own).not.toContain('parse');
      expect(own).not.toContain('attribute');
      expect(own).not.toContain('attributeFx');
      expect(own).not.toContain('resolveMembers');
    });

    it('should reject a file with no readable frames and leave no temp file behind', async () => {
      const { sut, mockCapturePort, mockCaptureRepository, mockWindowUuid } = await makeSut({
        lines: ['', '   '],
      });

      await expect(sut.execute(mockWindowUuid)).rejects.toThrow(BadRequestException);

      expect(mockCaptureRepository.save).not.toHaveBeenCalled();
      // The content-addressed copy already exists, so there is nothing a retry could read.
      expect(mockCapturePort.deleteTemp).toHaveBeenCalledWith(mockWindowUuid);
    });

    it('should delete the temp file once the store succeeds, keeping only the addressed copy', async () => {
      const { sut, mockCapturePort, mockWindowUuid } = await makeSut();

      await sut.execute(mockWindowUuid);

      expect(mockCapturePort.deleteTemp).toHaveBeenCalledTimes(1);
      expect(mockCapturePort.deleteTemp).toHaveBeenCalledWith(mockWindowUuid);
      expect(mockCapturePort.store.mock.invocationCallOrder[0]).toBeLessThan(
        mockCapturePort.deleteTemp.mock.invocationCallOrder[0] as number,
      );
    });

    it('should surface a uuid with no temp file as an HTTP exception and write nothing', async () => {
      const { sut, mockCapturePort, mockCaptureRepository, mockWindowUuid } = await makeSut();
      // What the adapter throws for a source that is not there — no bespoke error type exists.
      mockCapturePort.store.mockRejectedValue(
        new InternalServerErrorException('Failed to store capture file'),
      );

      await expect(sut.execute(mockWindowUuid)).rejects.toThrow(HttpException);

      expect(mockCaptureRepository.save).not.toHaveBeenCalled();
      // Nothing was stored, so nothing is deleted — the failure is not mistaken for a close.
      expect(mockCapturePort.deleteTemp).not.toHaveBeenCalled();
    });

    it('should take a uuid rather than a path, resolving every path through the port', async () => {
      const { sut, mockCapturePort, mockWindowUuid } = await makeSut();

      await sut.execute(mockWindowUuid);

      const [storedPath] = mockCapturePort.store.mock.calls[0] ?? [];
      // The only thing `execute` was told is the uuid; the path it stored came back from the port.
      expect(mockCapturePort.tempPathFor).toHaveBeenCalledWith(mockWindowUuid);
      expect(storedPath).toBe(mockCapturePort.tempPathFor.mock.results[0]?.value);
    });
  });

  describe('snapshot linking', () => {
    it('should link the snapshots bracketing the capture window', async () => {
      const { sut, mockCaptureRepository, mockCharacterDao, mockWindowUuid } = await makeSut();

      await sut.execute(mockWindowUuid);

      expect(mockCharacterDao.listSnapshotBrackets).toHaveBeenCalledTimes(1);
      // The verdict rides on the aggregate, so it commits with everything else.
      const links = savedCapture(mockCaptureRepository).snapshotLinks;

      expect(links?.startSnapshotId).toBe(107);
      expect(links?.endSnapshotId).toBe(207);
    });

    it('should report a capture homogeneous when the build hash held still', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut();

      await sut.execute(mockWindowUuid);

      expect(savedCapture(mockCaptureRepository).snapshotLinks).toEqual(
        expect.objectContaining({
          isHeterogeneous: false,
          reason: null,
          heterogeneousAt: null,
        }),
      );
    });

    it('should flag a build change when the bracketing hashes differ', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        brackets: [bracket({ beforeHash: 'a'.repeat(64), afterHash: 'b'.repeat(64) })],
      });

      await sut.execute(mockWindowUuid);

      expect(savedCapture(mockCaptureRepository).snapshotLinks).toEqual(
        expect.objectContaining({
          isHeterogeneous: true,
          reason: HeterogeneityReason.BUILD_CHANGE,
          heterogeneousAt: new Date('2026-01-01T03:00:00.000Z'),
        }),
      );
    });

    it('should flag a levelup with its own instant, ahead of any build comparison', async () => {
      const levelupAtMs = MOCK_CAPTURE_START_MS + 2_000;
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        brackets: [bracket({ beforeHash: 'a'.repeat(64), afterHash: 'b'.repeat(64) })],
        lines: [
          ...v1_3_0Lines(),
          mockFxFrame(MOCK_FX_PAYLOADS.levelup, MOCK_CAPTURE_START_MS + 9_000),
          mockFxFrame(MOCK_FX_PAYLOADS.levelup, levelupAtMs),
        ],
      });

      await sut.execute(mockWindowUuid);

      // The earliest levelup is when the state stopped being uniform, and it outranks the hashes.
      expect(savedCapture(mockCaptureRepository).snapshotLinks).toEqual(
        expect.objectContaining({
          isHeterogeneous: true,
          reason: HeterogeneityReason.LEVELUP,
          heterogeneousAt: new Date(levelupAtMs),
        }),
      );
    });

    it('should flag heterogeneity when any one of several characters changed build', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        brackets: [
          bracket({ characterId: 7 }),
          bracket({ characterId: 9, beforeHash: 'c'.repeat(64), afterHash: 'd'.repeat(64) }),
        ],
      });

      await sut.execute(mockWindowUuid);

      const links = savedCapture(mockCaptureRepository).snapshotLinks;

      expect(links?.isHeterogeneous).toBe(true);
      expect(links?.reason).toBe(HeterogeneityReason.BUILD_CHANGE);
    });

    it('should link a null start when no snapshot precedes the capture', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        brackets: [bracket({ omitBefore: true })],
      });

      await sut.execute(mockWindowUuid);

      const links = savedCapture(mockCaptureRepository).snapshotLinks;

      expect(links?.startSnapshotId).toBeNull();
      expect(links?.endSnapshotId).toBe(207);
      // A missing side cannot prove a change, so the capture stays homogeneous.
      expect(links?.isHeterogeneous).toBe(false);
    });

    it('should link both sides null when the character has never been snapshotted', async () => {
      const { sut, mockCaptureRepository, mockWindowUuid } = await makeSut({
        brackets: [bracket({ omitBefore: true, omitAfter: true })],
      });

      await sut.execute(mockWindowUuid);

      const links = savedCapture(mockCaptureRepository).snapshotLinks;

      expect(links?.startSnapshotId).toBeNull();
      expect(links?.endSnapshotId).toBeNull();
    });

    it('should treat a capture that never closed as a zero-length window', async () => {
      const { sut, mockCharacterDao, mockWindowUuid } = await makeSut({
        lines: [mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS })],
      });

      await sut.execute(mockWindowUuid);

      const startedAt = new Date(MOCK_CAPTURE_START_MS);

      expect(mockCharacterDao.listSnapshotBrackets).toHaveBeenCalledWith(startedAt, startedAt);
    });
  });
});
