import { Module } from '@nestjs/common';

import { TARGET_REFERENCE_DAO } from '../../application/dao/target-reference.dao';
import { BuildHuntContextUseCase } from '../../application/read/build-hunt-context.use-case';
import { BuildMonsterContextUseCase } from '../../application/read/build-monster-context.use-case';
import { TargetContextController } from '../../entry-point/http/controller/target-context.controller';
import { DrizzleTargetReferenceDao } from '../../infrastructure/dao/target-reference.drizzle.dao';

@Module({
  controllers: [TargetContextController],
  providers: [
    BuildMonsterContextUseCase,
    BuildHuntContextUseCase,
    { provide: TARGET_REFERENCE_DAO, useClass: DrizzleTargetReferenceDao },
  ],
})
export class TargetContextModule {}
