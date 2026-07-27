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
