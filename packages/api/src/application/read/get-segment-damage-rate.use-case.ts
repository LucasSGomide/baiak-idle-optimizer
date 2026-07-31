import { Inject, Injectable, NotFoundException } from '@nestjs/common';

import { SEGMENT_DAMAGE_DAO, type SegmentDamageDao } from '../dao/segment-damage.dao';
import { toSegmentDamageRate, type SegmentDamageRateType } from './segment-damage.util';

export type {
  SegmentCharacterRateType,
  SegmentDamageRateType,
  SegmentElementRateType,
} from './segment-damage.util';

/**
 * Damage per second per element per character, over the stretch of a capture where nothing about
 * the character changed.
 *
 * This is the figure every A/B comparison divides, and it is useful on its own capture before any
 * pair exists. What it will not do is quote a rate over a window it cannot vouch for: the segment's
 * duration and the share of the capture discarded to get it ride on every response.
 */
@Injectable()
export class GetSegmentDamageRateUseCase {
  constructor(@Inject(SEGMENT_DAMAGE_DAO) private readonly segmentDamageDao: SegmentDamageDao) {}

  async execute(captureId: number): Promise<SegmentDamageRateType> {
    const readModel = await this.segmentDamageDao.findSegmentDamage(captureId);

    if (readModel === undefined) {
      throw new NotFoundException(`No capture with id ${captureId}`);
    }

    return toSegmentDamageRate(readModel);
  }
}
