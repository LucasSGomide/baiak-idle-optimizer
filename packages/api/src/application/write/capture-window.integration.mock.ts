import { MOCK_HUNT } from '../../config/database/schemas/hunt.schema.integration.mock';
import {
  mockBossDefeatFrame,
  mockCombatlogFrame,
  mockJoinedFrame,
  mockLogTextFrame,
  mockLogWaveFrame,
  mockSharedFxFrames,
  MOCK_CAPTURE_START_MS,
  MOCK_COMBATLOG_ENTRIES,
} from './capture-frame.mock';

/**
 * Whole recording windows, as the two commands that read one see them. Shared by the load and the
 * re-load suites so both are proven against the same bytes — a re-load that produced different
 * numbers from the same file would be the bug, and it cannot show up if each suite invents its own
 * fixture.
 */

/**
 * Two full cycles of ten waves, so the fixture covers the `w` reset that `cycle` exists to
 * disambiguate — 20 announcements whose wave numbers repeat exactly once.
 */
export const HUNT_CYCLES = 2;
export const HUNT_WAVES_PER_CYCLE = 10;

/** The instant the boss run's fixture kills its boss — eight minutes in, like capture 68. */
export const BOSS_KILL_AT_MS = MOCK_CAPTURE_START_MS + 8 * 60_000;

/** Combat entries the boss fixture holds, and attack ticks — one of each per minute of the fight. */
export const BOSS_COMBAT_ENTRY_COUNT = 16;
export const BOSS_ATTACK_TICK_COUNT = 8;

export function huntFixtureLines(combatEntries?: Record<string, unknown>[]): string[] {
  const lines = [mockJoinedFrame({ at: MOCK_CAPTURE_START_MS })];

  for (let cycle = 0; cycle < HUNT_CYCLES; cycle += 1) {
    for (let waveNo = 1; waveNo <= HUNT_WAVES_PER_CYCLE; waveNo += 1) {
      const at = MOCK_CAPTURE_START_MS + (cycle * HUNT_WAVES_PER_CYCLE + waveNo - 1) * 14_000;

      lines.push(mockLogWaveFrame({ w: waveNo, boss: waveNo === HUNT_WAVES_PER_CYCLE, at }));
      lines.push(...mockSharedFxFrames(at + 1_000));
      lines.push(
        mockCombatlogFrame(
          combatEntries ?? [MOCK_COMBATLOG_ENTRIES.dealt, MOCK_COMBATLOG_ENTRIES.taken],
          at + 2_000,
        ),
      );

      if (waveNo === HUNT_WAVES_PER_CYCLE) lines.push(mockLogTextFrame({ at: at + 3_000 }));
    }
  }

  // A truncated tail, which is how a killed recording really ends.
  lines.push('{"kind":"msg","socket":1,"type":"fx","payl');

  return lines;
}

/**
 * Capture 68's shape, as `.captures/` holds it: eight minutes of combat with no wave announced at
 * all, then the boss dies and the game returns the player to the hunt they came from — announcing
 * wave 1 on the same millisecond as the kill.
 *
 * The real file is gitignored (a 2.4 MB recording), so this reproduces its frames rather than
 * reading it; the file itself is checked by hand in task 04 of roadmap 50.
 */
export function bossRunFixtureLines(): string[] {
  const lines: string[] = [];

  for (let tick = 0; tick < BOSS_ATTACK_TICK_COUNT; tick += 1) {
    const at = MOCK_CAPTURE_START_MS + tick * 60_000;

    lines.push(...mockSharedFxFrames(at));
    lines.push(
      mockCombatlogFrame(
        [
          { ...MOCK_COMBATLOG_ENTRIES.dealt, foe: { kind: 'mob', name: 'Rupture' } },
          { ...MOCK_COMBATLOG_ENTRIES.taken, foe: { kind: 'mob', name: 'Rupture' } },
        ],
        at + 1_000,
      ),
    );
  }

  lines.push(mockLogTextFrame({ at: BOSS_KILL_AT_MS, text: 'Boss derrotado!' }));
  lines.push(mockBossDefeatFrame({ at: BOSS_KILL_AT_MS, name: 'Rupture' }));
  // The hunt the player was returned to. This is the announcement that used to make the capture a
  // `Cobras` hunt — it names the wrong hunt, and it arrives after every hit on the boss.
  lines.push(mockLogWaveFrame({ at: BOSS_KILL_AT_MS, w: 1, hunt: MOCK_HUNT.name }));

  return lines;
}
