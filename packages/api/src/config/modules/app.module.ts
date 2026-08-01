import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';

import { TransactionInterceptor } from '../../entry-point/http/interceptor/transaction.interceptor';
import { ENV_FILE_PATH, validateEnvironment } from '../environment.config';
import { BossCatalogModule } from './boss-catalog.module';
import { CaptureModule } from './capture.module';
import { CharacterModule } from './character.module';
import { DatabaseModule } from './database.module';
import { TalentModule } from './talent.module';
import { TargetContextModule } from './target-context.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ENV_FILE_PATH,
      validate: validateEnvironment,
    }),
    DatabaseModule,
    CharacterModule,
    CaptureModule,
    TargetContextModule,
    TalentModule,
    BossCatalogModule,
  ],
  // Global rather than per controller: a route that forgets it would silently autocommit.
  providers: [{ provide: APP_INTERCEPTOR, useClass: TransactionInterceptor }],
})
export class AppModule {}
