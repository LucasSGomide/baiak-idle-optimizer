import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { ENV_FILE_PATH, validateEnvironment } from '../environment.config';
import { CaptureModule } from './capture.module';
import { CharacterModule } from './character.module';
import { DatabaseModule } from './database.module';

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
  ],
})
export class AppModule {}
