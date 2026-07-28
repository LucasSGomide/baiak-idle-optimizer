import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';

import type { CapturePort } from '../../application/port/capture.port';
import { CAPTURE_PORT } from '../../application/port/capture.port';
import { LocalCaptureAdapter } from '../../infrastructure/adapter/capture.local.adapter';
import { IntegrationTestHarness } from '../database/integration-test.harness';
import { CaptureModule } from './capture.module';
import { DatabaseModule } from './database.module';

async function makeSut() {
  const harness = await IntegrationTestHarness.getInstance();

  const module = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [
          () => ({
            DATABASE_URL: harness.connectionUri,
            CAPTURE_STORAGE_ROOT: '/any-capture-root',
          }),
        ],
      }),
      DatabaseModule,
      CaptureModule,
    ],
  }).compile();

  return { module };
}

describe('CaptureModule', () => {
  // The token and the class were renamed together (storage → port/adapter). A half-applied rename
  // still compiles — it only fails when the container resolves, which is what this asserts.
  it('should resolve the capture port token to the local adapter', async () => {
    const { module } = await makeSut();

    const sut = module.get<CapturePort>(CAPTURE_PORT);

    expect(sut).toBeInstanceOf(LocalCaptureAdapter);

    await module.close();
  });
});
