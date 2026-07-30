import { ApiProperty } from '@nestjs/swagger';

/**
 * What the widget renders, told rather than inferred. Every field the page would otherwise have to
 * derive — how long is left, whether anything is recording at all — is decided here.
 *
 * Nullable properties state their `type` (gotcha #7); without it Orval emits `any`.
 */
export class RecordingStatusResponseDto {
  @ApiProperty({ example: true, description: 'Whether a window is open right now' })
  recording!: boolean;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '0f3c1d9e-6a2b-4c8f-9d10-7e5b4a2c1f66',
    description: 'The open window, or null. A temp filename only — it is never persisted.',
  })
  uuid!: string | null;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    example: '2026-07-29T12:00:00.000Z',
    description: 'When Record was pressed, which is where the capture starts',
  })
  startedAt!: string | null;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    example: '2026-07-29T12:10:00.000Z',
    description: 'When the server will close the window on its own',
  })
  expiresAt!: string | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 583,
    description: 'Seconds until the deadline, floored at zero. Null when nothing is recording.',
  })
  secondsLeft!: number | null;
}
