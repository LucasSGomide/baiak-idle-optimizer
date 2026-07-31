import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, MaxLength, Max, Min } from 'class-validator';

/** The lower bound is "long enough to be a measurement"; the upper is one hunting session. */
const MIN_RECORDING_SECONDS = 10;
const MAX_RECORDING_SECONDS = 7200;

/** Long enough for "respec A — full magic, no shielding"; short enough to read in a table row. */
export const MAX_CAPTURE_NAME_LENGTH = 120;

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

  @ApiPropertyOptional({
    example: 'respec A — full magic',
    maxLength: MAX_CAPTURE_NAME_LENGTH,
    description:
      "The operator's label for this run, set at the moment they know what it is for. A label, " +
      'never an identity — two captures may share one, and it can be edited afterwards.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_CAPTURE_NAME_LENGTH)
  name?: string;
}
