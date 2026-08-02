import { Module } from '@nestjs/common';

import { FILTER_PRESET_DAO } from '../../application/dao/filter-preset.dao';
import { STAT_CALIBRATION_DAO } from '../../application/dao/stat-calibration.dao';
import { STAT_REFERENCE_DAO } from '../../application/dao/stat-reference.dao';
import { TARGET_REFERENCE_DAO } from '../../application/dao/target-reference.dao';
import { TALENT_TREE_DAO } from '../../application/dao/talent-tree.dao';
import { BuildMarginalLadderUseCase } from '../../application/read/build-marginal-ladder.use-case';
import { EvaluateTalentAllocationUseCase } from '../../application/read/evaluate-talent-allocation.use-case';
import { GetTalentTreeUseCase } from '../../application/read/get-talent-tree.use-case';
import { ImportBuildCodeUseCase } from '../../application/read/import-build-code.use-case';
import { ListFilterPresetsUseCase } from '../../application/read/list-filter-presets.use-case';
import { ProjectRespecUseCase } from '../../application/read/project-respec.use-case';
import { ScoreTalentTreeUseCase } from '../../application/read/score-talent-tree.use-case';
import { TalentController } from '../../entry-point/http/controller/talent.controller';
import { DrizzleFilterPresetDao } from '../../infrastructure/dao/filter-preset.drizzle.dao';
import { DrizzleStatCalibrationDao } from '../../infrastructure/dao/stat-calibration.drizzle.dao';
import { DrizzleStatReferenceDao } from '../../infrastructure/dao/stat-reference.drizzle.dao';
import { DrizzleTargetReferenceDao } from '../../infrastructure/dao/target-reference.drizzle.dao';
import { DrizzleTalentTreeDao } from '../../infrastructure/dao/talent-tree.drizzle.dao';

@Module({
  controllers: [TalentController],
  providers: [
    GetTalentTreeUseCase,
    EvaluateTalentAllocationUseCase,
    BuildMarginalLadderUseCase,
    ProjectRespecUseCase,
    ListFilterPresetsUseCase,
    ScoreTalentTreeUseCase,
    ImportBuildCodeUseCase,
    { provide: TALENT_TREE_DAO, useClass: DrizzleTalentTreeDao },
    { provide: STAT_REFERENCE_DAO, useClass: DrizzleStatReferenceDao },
    { provide: STAT_CALIBRATION_DAO, useClass: DrizzleStatCalibrationDao },
    { provide: TARGET_REFERENCE_DAO, useClass: DrizzleTargetReferenceDao },
    { provide: FILTER_PRESET_DAO, useClass: DrizzleFilterPresetDao },
  ],
})
export class TalentModule {}
