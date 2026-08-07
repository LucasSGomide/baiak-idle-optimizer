import { MOCK_HUNT } from '../../config/database/schemas/hunt.schema.integration.mock';
import {
  mockBossDefeatFrame,
  mockCombatlogFrame,
  mockFxFrame,
  mockJoinedFrame,
  mockLogTextFrame,
  mockLogWaveFrame,
  mockRecorderConfigFrame,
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
 * The two `missileId` values the attributed fixture fires, and what explorations/08 measured them
 * to be: 38 is `exori dir san` — the spell `mockSharedFxFrames` casts once per wave — and 37 is the
 * paladin's basic attack, which pairs with no cast at all because nothing casts a swing.
 */
export const ATTRIBUTED_SPELL_MISSILE_ID = 38;
export const ATTRIBUTED_BASIC_MISSILE_ID = 37;

/**
 * The two mobs the attributed fixture's hits land on. **Both are called `Glooth Brigand`** — that is
 * the point of the pair: `foe_name` collapses them into one and `fx.hit.targetId` does not.
 */
export const ATTRIBUTED_SPELL_TARGET_ID = 336;
export const ATTRIBUTED_BASIC_TARGET_ID = 341;

/** Distinct per source, so the hit and its `combatlog` entry pair unambiguously on the amount. */
export const ATTRIBUTED_SPELL_AMOUNT = 247;
export const ATTRIBUTED_BASIC_AMOUNT = 512;

/** `exura sio` casts per wave — the healer whose casts blanket the timeline (explorations/08). */
const HEAL_CASTS_PER_WAVE = 3;

/**
 * The same hunt window as `huntFixtureLines`, recorded under userscript 2.7.0 — so it declares its
 * recorder config and carries the two `fx` subtypes 2.6.0 started keeping.
 *
 * Its numbers are the `Prison` diagnostic in miniature, and deliberately so:
 *
 * - **Equal counts.** One `exori dir san` cast and one `missileId` 38 projectile per wave, so the
 *   ordered match has the exact bijection explorations/08 found across 32 casts.
 * - **A basic attack that no cast explains.** `missileId` 37 fires once per wave against zero casts
 *   of anything that could be it.
 * - **A healer blanketing the timeline.** Three `exura sio` casts per wave, which is what made
 *   nearest-preceding-cast return `exura sio` for 37–64% of every missile id.
 * - **Two mobs behind one display name**, which is the whole case for `foe_instance_id`.
 *
 * `fxDrop` is a parameter because "the recorder dropped it" and "the game never sent it" have to be
 * distinguishable, and a capture declaring `projectile` dropped must load exactly as it does today.
 */
export function attributedHuntFixtureLines(props?: { fxDrop?: string[] }): string[] {
  const dropped = new Set(props?.fxDrop ?? ['effect', 'death']);
  const lines = [
    mockRecorderConfigFrame({
      at: MOCK_CAPTURE_START_MS,
      fxDrop: props?.fxDrop ?? ['effect', 'death'],
    }),
    mockJoinedFrame({ at: MOCK_CAPTURE_START_MS }),
  ];

  for (let cycle = 0; cycle < HUNT_CYCLES; cycle += 1) {
    for (let waveNo = 1; waveNo <= HUNT_WAVES_PER_CYCLE; waveNo += 1) {
      const at = MOCK_CAPTURE_START_MS + (cycle * HUNT_WAVES_PER_CYCLE + waveNo - 1) * 14_000;

      lines.push(mockLogWaveFrame({ w: waveNo, boss: waveNo === HUNT_WAVES_PER_CYCLE, at }));
      lines.push(...mockSharedFxFrames(at + 1_000));

      for (let heal = 0; heal < HEAL_CASTS_PER_WAVE; heal += 1) {
        lines.push(
          mockFxFrame(
            { t: 'cd', slot: 2, words: 'exura sio', cd: 1000, group: 'heal', gcd: 500 },
            at + 1_000 + heal * 300,
          ),
        );
      }

      // The spell's projectile, then the swing's — each with the hit it lands, on the tile it flew
      // to and a couple of milliseconds later, exactly as the wire reports the pair.
      if (!dropped.has('projectile')) {
        lines.push(
          mockFxFrame(
            {
              t: 'projectile',
              fromX: 13,
              fromY: 4,
              toX: 7,
              toY: 3,
              missileId: ATTRIBUTED_SPELL_MISSILE_ID,
            },
            at + 1_100,
          ),
          mockFxFrame(
            {
              t: 'projectile',
              fromX: 13,
              fromY: 4,
              toX: 5,
              toY: 4,
              missileId: ATTRIBUTED_BASIC_MISSILE_ID,
            },
            at + 1_200,
          ),
        );
      }

      if (!dropped.has('hit')) {
        lines.push(
          mockFxFrame(
            {
              t: 'hit',
              targetId: ATTRIBUTED_SPELL_TARGET_ID,
              x: 7,
              y: 3,
              amount: ATTRIBUTED_SPELL_AMOUNT,
              crit: false,
              element: 'holy',
            },
            at + 1_102,
          ),
          mockFxFrame(
            {
              t: 'hit',
              targetId: ATTRIBUTED_BASIC_TARGET_ID,
              x: 5,
              y: 4,
              amount: ATTRIBUTED_BASIC_AMOUNT,
              crit: false,
              element: 'physical',
            },
            at + 1_202,
          ),
        );
      }

      lines.push(
        mockCombatlogFrame(
          [
            MOCK_COMBATLOG_ENTRIES.dealt,
            {
              ...MOCK_COMBATLOG_ENTRIES.dealt,
              amount: ATTRIBUTED_BASIC_AMOUNT,
              el: 'physical',
            },
            MOCK_COMBATLOG_ENTRIES.taken,
          ],
          at + 1_300,
        ),
      );

      if (waveNo === HUNT_WAVES_PER_CYCLE) lines.push(mockLogTextFrame({ at: at + 3_000 }));
    }
  }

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
