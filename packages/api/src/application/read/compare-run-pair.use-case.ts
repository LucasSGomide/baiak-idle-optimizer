import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';

import { RunPairComparability } from '../../domain/value-object/run-pair-comparability.vo';
import { RUN_PAIR_DAO, type RunPairDao } from '../dao/run-pair.dao';
import { SEGMENT_DAMAGE_DAO, type SegmentDamageDao } from '../dao/segment-damage.dao';
import { toRunPairComparison, type RunPairComparisonType } from './run-pair-comparison.util';
import { toSegmentDamageRate } from './segment-damage.util';

export type {
  CharacterDeltaType,
  ElementDeltaType,
  RunPairComparisonType,
} from './run-pair-comparison.util';

/**
 * Two captures read as one experiment — or refused, by name, when they are not.
 *
 * The refusal is the point. Both earlier attempts at an A/B run produced captures that looked
 * structurally perfect and recorded a respec no snapshot ever saw; a comparison that trusted the
 * label would have reported a difference and credited it to the wrong node. So the verdict comes
 * first, every problem is listed rather than the first one found, and the damage delta is only
 * computed once the pair has earned it.
 */
@Injectable()
export class CompareRunPairUseCase {
  constructor(
    @Inject(RUN_PAIR_DAO) private readonly runPairDao: RunPairDao,
    @Inject(SEGMENT_DAMAGE_DAO) private readonly segmentDamageDao: SegmentDamageDao,
  ) {}

  async execute(beforeCaptureId: number, afterCaptureId: number): Promise<RunPairComparisonType> {
    if (beforeCaptureId === afterCaptureId) {
      throw new BadRequestException('A capture cannot be compared with itself');
    }

    const [before, after] = await Promise.all([
      this.sideOf(beforeCaptureId),
      this.sideOf(afterCaptureId),
    ]);

    const comparability = RunPairComparability.between(before.side, after.side);

    return toRunPairComparison({
      before: before.rate,
      after: after.rate,
      isComparable: comparability.isComparable,
      problems: comparability.problems,
      warnings: comparability.warnings,
      independentVariable: comparability.independentVariable,
    });
  }

  private async sideOf(captureId: number) {
    const [side, damage] = await Promise.all([
      this.runPairDao.findRunSide(captureId),
      this.segmentDamageDao.findSegmentDamage(captureId),
    ]);

    if (side === undefined || damage === undefined) {
      throw new NotFoundException(`No capture with id ${captureId}`);
    }

    return { side, rate: toSegmentDamageRate(damage) };
  }
}
