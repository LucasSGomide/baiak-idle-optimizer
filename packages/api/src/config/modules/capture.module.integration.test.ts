import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';

import type { CapturePort } from '../../application/port/capture.port';
import { CAPTURE_PORT } from '../../application/port/capture.port';
import type { RecordingWindowPort } from '../../application/port/recording-window.port';
import { RECORDING_WINDOW_PORT } from '../../application/port/recording-window.port';
import { LocalCaptureAdapter } from '../../infrastructure/adapter/capture.local.adapter';
import { InMemoryRecordingWindowAdapter } from '../../infrastructure/adapter/recording-window.memory.adapter';
import { IntegrationTestSetup } from '../database/integration-test.setup';
import { CaptureModule } from './capture.module';
import { DatabaseModule } from './database.module';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  const module = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [
          () => ({
            DATABASE_URL: harness.connectionUri,
            CAPTURE_STORAGE_ROOT: '/any-capture-root',
            CAPTURE_TEMP_ROOT: '/any-capture-temp-root',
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

  it('should resolve the recording window token to the in-memory adapter', async () => {
    const { module } = await makeSut();

    const sut = module.get<RecordingWindowPort>(RECORDING_WINDOW_PORT);

    expect(sut).toBeInstanceOf(InMemoryRecordingWindowAdapter);
    // Nothing is recording until something opens a window — importantly, not even after a boot
    // sweep, which discards files rather than adopting them.
    expect(sut.current()).toBeUndefined();

    await module.close();
  });
});
