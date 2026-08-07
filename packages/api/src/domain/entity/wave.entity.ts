import { BadRequestException } from '@nestjs/common';

export interface WavePropsType {
  /**
   * Which pass through the stage this is. The game only announces `w`/`total`, which resets to 1
   * every ten waves, so the cycle is derived by counting resets — without it `(wave_no)` alone
   * collides ~51 times in a two-hour capture.
   */
  cycle: number;
  /** 1-based within the cycle, as the game announces it. */
  waveNo: number;
  isBoss: boolean;
  startedAt: Date;
  /** Null on the final wave of a capture — the recording stopped before the next `log` frame. */
  endedAt: Date | undefined;
}

/**
 * `cycle` and `wave_no` of the one phase a boss run's combat is attributed to. Zero is the sentinel
 * for "not an announced wave": announcements are 1-based, so nothing the game says can collide with
 * it, and `(capture_id, cycle, wave_no)` stays unique on a file that announces waves after the
 * fight — captures 69 and 71 both do.
 */
export const BOSS_PHASE_CYCLE = 0;
export const BOSS_PHASE_WAVE_NO = 0;

/** One announced wave. Boundaries come from the game's own `log` frames, never from inference. */
export class Wave {
  private constructor(private readonly props: WavePropsType) {}

  static create(props: WavePropsType): Wave {
    if (props.cycle < 1) {
      throw new BadRequestException('Wave cycle is 1-based');
    }

    if (props.waveNo < 1) {
      throw new BadRequestException('Wave number is 1-based');
    }

    if (props.endedAt !== undefined && props.endedAt < props.startedAt) {
      throw new BadRequestException('Wave ended before it started');
    }

    return new Wave(props);
  }

  /**
   * The single phase a standalone boss run's combat belongs to. A boss run announces no wave while
   * it is fought, so every hit on the boss matched no wave and was dropped — 4,515 of them across
   * captures 68–71 (roadmap 50). This is the row they now hang off.
   *
   * It is **not** `is_boss`. That flag means "wave 10 of 10 of a hunt stage" everywhere it is read
   * — `wave_capture_boss_idx`, every report split — and setting it here would fold standalone
   * bosses into every existing boss average without a single query changing.
   *
   * Its numbering bypasses the 1-based rule on purpose: the phase was never announced, so it has no
   * number of its own, and `create`'s guards exist to catch an announcement that was misread. **A
   * stored phase row must come back through here, not through `create`**, which would reject its own
   * sentinel — that is what reading a boss capture back does.
   */
  static bossPhase(props: { startedAt: Date; endedAt: Date | undefined }): Wave {
    if (props.endedAt !== undefined && props.endedAt < props.startedAt) {
      throw new BadRequestException('Boss phase ended before it started');
    }

    return new Wave({
      cycle: BOSS_PHASE_CYCLE,
      waveNo: BOSS_PHASE_WAVE_NO,
      isBoss: false,
      startedAt: props.startedAt,
      endedAt: props.endedAt,
    });
  }

  get cycle(): number {
    return this.props.cycle;
  }

  get waveNo(): number {
    return this.props.waveNo;
  }

  get isBoss(): boolean {
    return this.props.isBoss;
  }

  get startedAt(): Date {
    return this.props.startedAt;
  }

  get endedAt(): Date | undefined {
    return this.props.endedAt;
  }

  /**
   * A wave owns the instant it started and everything up to the next wave's start. The final wave
   * of a capture has no end, so it owns everything after it — anything later in the file happened
   * during it.
   */
  contains(at: Date): boolean {
    if (at < this.props.startedAt) return false;

    return this.props.endedAt === undefined || at < this.props.endedAt;
  }
}
