import { Wave } from '../../domain/entity/wave.entity';
import type { WaveLogParamsType } from './capture-frame.type';

/** The game marks the stage boss by appending this to the wave announcement. */
export const BOSS_MARKER = '(BOSS)';

export interface WaveAnnouncementType {
  params: WaveLogParamsType;
  /** Epoch milliseconds from the frame envelope. */
  at: number;
}

/**
 * Accumulates wave announcements in file order and folds them into closed waves.
 *
 * Each announcement opens a wave and closes the previous one — the game says "wave 3/10" when
 * wave 3 begins, so wave 2 ran from its own announcement until this instant. The last wave stays
 * open, because the recording stopped before the game announced the next one.
 *
 * `cycle` exists because `w` resets to 1 after every stage: a two-hour capture announces "wave 1"
 * 51 times, and without a cycle they would all collide on `(capture_id, wave_no)`.
 */
export class WaveSegmentation {
  private readonly announcements: WaveAnnouncementType[] = [];

  add(params: WaveLogParamsType, at: number): void {
    this.announcements.push({ params, at });
  }

  get isEmpty(): boolean {
    return this.announcements.length === 0;
  }

  /** The hunt display name the announcements carry (`Glooth Bandit`), for logging context. */
  get huntName(): string | undefined {
    return this.announcements[0]?.params.hunt;
  }

  build(): Wave[] {
    let cycle = 1;
    let previousWaveNo = 0;

    return this.announcements.map((announcement, index) => {
      const waveNo = announcement.params.w;

      // A wave number that does not advance means the stage restarted — the next cycle began.
      if (waveNo <= previousWaveNo) cycle += 1;
      previousWaveNo = waveNo;

      const next = this.announcements[index + 1];

      return Wave.create({
        cycle,
        waveNo,
        isBoss: announcement.params.boss.includes(BOSS_MARKER),
        startedAt: new Date(announcement.at),
        endedAt: next === undefined ? undefined : new Date(next.at),
      });
    });
  }
}
