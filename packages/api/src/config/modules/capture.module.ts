import { Module } from '@nestjs/common';

import { ATTACK_RECONCILIATION_DAO } from '../../application/dao/attack-reconciliation.dao';
import { CAPTURE_REPORT_DAO } from '../../application/dao/capture-report.dao';
import { CRIT_MULTIPLIER_DAO } from '../../application/dao/crit-multiplier.dao';
import { CAPTURE_DAO } from '../../application/dao/capture.dao';
import { CHARACTER_DAO } from '../../application/dao/character.dao';
import { MISSILE_ABILITY_DAO } from '../../application/dao/missile-ability.dao';
import { RUN_PAIR_DAO } from '../../application/dao/run-pair.dao';
import { SEGMENT_DAMAGE_DAO } from '../../application/dao/segment-damage.dao';
import { CAPTURE_PORT } from '../../application/port/capture.port';
import { RECORDING_WINDOW_PORT } from '../../application/port/recording-window.port';
import { CompareRunPairUseCase } from '../../application/read/compare-run-pair.use-case';
import { DiffCapturesUseCase } from '../../application/read/diff-captures.use-case';
import { GetCaptureReportUseCase } from '../../application/read/get-capture-report.use-case';
import { GetRecordingStatusUseCase } from '../../application/read/get-recording-status.use-case';
import { GetSegmentDamageRateUseCase } from '../../application/read/get-segment-damage-rate.use-case';
import { ListCapturesUseCase } from '../../application/read/list-captures.use-case';
import { QualifyBossRunsUseCase } from '../../application/read/qualify-boss-runs.use-case';
import { AppendRecordingFramesUseCase } from '../../application/write/append-recording-frames.use-case';
import { DeleteCaptureUseCase } from '../../application/write/delete-capture.use-case';
import { LoadCaptureUseCase } from '../../application/write/load-capture.use-case';
import { ReloadCaptureUseCase } from '../../application/write/reload-capture.use-case';
import { RenameCaptureUseCase } from '../../application/write/rename-capture.use-case';
import { StartRecordingUseCase } from '../../application/write/start-recording.use-case';
import { StopRecordingUseCase } from '../../application/write/stop-recording.use-case';
import { CAPTURE_REPOSITORY } from '../../domain/repository/capture.repository';
import { CaptureRecordingController } from '../../entry-point/http/controller/capture-recording.controller';
import { CaptureController } from '../../entry-point/http/controller/capture.controller';
import { LocalCaptureAdapter } from '../../infrastructure/adapter/capture.local.adapter';
import { InMemoryRecordingWindowAdapter } from '../../infrastructure/adapter/recording-window.memory.adapter';
import { DrizzleAttackReconciliationDao } from '../../infrastructure/dao/attack-reconciliation.drizzle.dao';
import { DrizzleCaptureReportDao } from '../../infrastructure/dao/capture-report.drizzle.dao';
import { DrizzleCritMultiplierDao } from '../../infrastructure/dao/crit-multiplier.drizzle.dao';
import { DrizzleCaptureDao } from '../../infrastructure/dao/capture.drizzle.dao';
import { DrizzleCharacterDao } from '../../infrastructure/dao/character.drizzle.dao';
import { DrizzleMissileAbilityDao } from '../../infrastructure/dao/missile-ability.drizzle.dao';
import { DrizzleRunPairDao } from '../../infrastructure/dao/run-pair.drizzle.dao';
import { DrizzleSegmentDamageDao } from '../../infrastructure/dao/segment-damage.drizzle.dao';
import { DrizzleCaptureRepository } from '../../infrastructure/repository/capture.drizzle.repository';
import { CharacterModule } from './character.module';

@Module({
  // For `SnapshotCharactersUseCase` alone: a recording snapshots the party at both of its
  // boundaries, and the composition of the two lives at the entry point and in the window adapter,
  // never inside a use case (gotcha #4).
  imports: [CharacterModule],
  controllers: [CaptureController, CaptureRecordingController],
  providers: [
    LoadCaptureUseCase,
    // No controller reads it — `capture:reload` is its only caller, deliberately (roadmap 50).
    ReloadCaptureUseCase,
    RenameCaptureUseCase,
    DeleteCaptureUseCase,
    ListCapturesUseCase,
    GetCaptureReportUseCase,
    GetSegmentDamageRateUseCase,
    CompareRunPairUseCase,
    // Roadmap 49 task 01's pre-registration. No controller reads it — `boss:qualify` does, and it
    // is judged against the same wiring the app reads its damage through.
    QualifyBossRunsUseCase,
    DiffCapturesUseCase,
    StartRecordingUseCase,
    StopRecordingUseCase,
    AppendRecordingFramesUseCase,
    GetRecordingStatusUseCase,
    { provide: CAPTURE_PORT, useClass: LocalCaptureAdapter },
    // A singleton by definition: it *is* the one open window, and its boot hook is what discards
    // the temp files a crash left behind.
    { provide: RECORDING_WINDOW_PORT, useClass: InMemoryRecordingWindowAdapter },
    { provide: CAPTURE_DAO, useClass: DrizzleCaptureDao },
    { provide: CAPTURE_REPORT_DAO, useClass: DrizzleCaptureReportDao },
    { provide: SEGMENT_DAMAGE_DAO, useClass: DrizzleSegmentDamageDao },
    { provide: RUN_PAIR_DAO, useClass: DrizzleRunPairDao },
    // Roadmap 38 gap A's measurement. No controller reads it — `attack:reconcile` does, and it is
    // registered here so the reconciliation runs against the same wiring the app does.
    { provide: ATTACK_RECONCILIATION_DAO, useClass: DrizzleAttackReconciliationDao },
    // Gap B's, on the same terms: `crit:multiplier` is its only reader.
    { provide: CRIT_MULTIPLIER_DAO, useClass: DrizzleCritMultiplierDao },
    { provide: CAPTURE_REPOSITORY, useClass: DrizzleCaptureRepository },
    // Reference lookup for actor resolution, not aggregate loading — same shape as the snapshot
    // use case reading STAT_REFERENCE_DAO.
    { provide: CHARACTER_DAO, useClass: DrizzleCharacterDao },
    // The measured missile → ability map. Reference data the loader hydrates to attribute hits,
    // read the same way the party is (roadmap 52).
    { provide: MISSILE_ABILITY_DAO, useClass: DrizzleMissileAbilityDao },
  ],
})
export class CaptureModule {}
