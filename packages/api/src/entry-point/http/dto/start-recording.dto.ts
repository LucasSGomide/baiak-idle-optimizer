import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

/** The lower bound is "long enough to be a measurement"; the upper is one hunting session. */
const MIN_RECORDING_SECONDS = 10;
const MAX_RECORDING_SECONDS = 7200;

export class StartRecordingDto {
  @ApiPropertyOptional({
    example: 600,
    minimum: MIN_RECORDING_SECONDS,
    maximum: MAX_RECORDING_SECONDS,
    description: 'How long the window runs before the server closes it. Defaults to 600 seconds.',
  })
  @IsOptional()
  @IsInt()
  @Min(MIN_RECORDING_SECONDS)
  @Max(MAX_RECORDING_SECONDS)
  durationSeconds?: number;
}
