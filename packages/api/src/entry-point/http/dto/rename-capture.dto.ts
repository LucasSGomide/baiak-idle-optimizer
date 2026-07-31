import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';

import { MAX_CAPTURE_NAME_LENGTH } from './start-recording.dto';

export class RenameCaptureDto {
  // Explicitly `nullable`, because clearing the label is a first-class request: a run named in
  // haste at record time should be un-nameable again, and null is what "unnamed" is on the row.
  @ApiProperty({
    type: String,
    example: 'respec B — shielding',
    nullable: true,
    maxLength: MAX_CAPTURE_NAME_LENGTH,
    description: 'The new label. Null or blank clears it.',
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(MAX_CAPTURE_NAME_LENGTH)
  name!: string | null;
}
