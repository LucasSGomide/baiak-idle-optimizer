import { ApiProperty } from '@nestjs/swagger';

/** What the window that just closed turned into. Nullable properties state their `type` (gotcha #7). */
export class RecordingClosedResponseDto {
  @ApiProperty({
    example: '0f3c1d9e-6a2b-4c8f-9d10-7e5b4a2c1f66',
    description: 'The window that closed',
  })
  uuid!: string;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 12,
    description: 'The capture written, or null when these bytes were already stored',
  })
  captureId!: number | null;

  @ApiProperty({ example: 20, description: 'Waves the capture announced' })
  waveCount!: number;

  @ApiProperty({ example: 4213, description: 'Combat events attributed to a wave and a character' })
  combatEventCount!: number;

  @ApiProperty({
    example: 1,
    description:
      'Lines that were not usable JSON. A truncated tail is normal, a large count is not.',
  })
  skippedLines!: number;

  @ApiProperty({
    example: 0,
    description:
      'Entries that resolved to no wave or no character. Counted, never silently dropped.',
  })
  droppedEvents!: number;

  @ApiProperty({
    example: false,
    description: 'True when these exact bytes were already loaded and nothing was written',
  })
  alreadyLoaded!: boolean;
}
