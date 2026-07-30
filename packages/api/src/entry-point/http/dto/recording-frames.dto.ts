import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray } from 'class-validator';

/** One flush from the userscript. Past this the batch is a body Fastify should not be holding. */
const MAX_FRAMES_PER_BATCH = 20000;

/**
 * A batch of raw frames, exactly as the page decoded them.
 *
 * The elements are deliberately unvalidated and untyped. The wire format is the game's, it changes
 * without notice, and a frame this API does not recognise today is one it may need tomorrow — so
 * the batch is checked for being a batch and nothing else. Each element is re-serialised to one
 * NDJSON line and is not looked at again until the window closes.
 */
export class RecordingFramesDto {
  @ApiProperty({
    type: 'array',
    items: { type: 'object', additionalProperties: true },
    description: 'Decoded frames, one JSON object each, in the order they arrived.',
  })
  @IsArray()
  @ArrayMaxSize(MAX_FRAMES_PER_BATCH)
  frames!: Record<string, unknown>[];
}
