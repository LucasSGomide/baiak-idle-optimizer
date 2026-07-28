import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';

import type { BaiakGamePort } from '../../application/port/baiak-game.port';
import { BAIAK_GAME_PORT } from '../../application/port/baiak-game.port';
import { BaiakGameHttpAdapter } from '../../infrastructure/adapter/baiak-game.http.adapter';
import { IntegrationTestHarness } from '../database/integration-test.harness';
import { CharacterModule } from './character.module';
import { DatabaseModule } from './database.module';

async function makeSut() {
  const harness = await IntegrationTestHarness.getInstance();

  const module = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [() => ({ DATABASE_URL: harness.connectionUri, BAIAK_TOKEN: 'any-token' })],
      }),
      DatabaseModule,
      CharacterModule,
    ],
  }).compile();

  return { module };
}

describe('CharacterModule', () => {
  // The token and the class were renamed together (client → port/adapter). A half-applied rename
  // still compiles — it only fails when the container resolves, which is what this asserts.
  it('should resolve the game port token to the HTTP adapter', async () => {
    const { module } = await makeSut();

    const sut = module.get<BaiakGamePort>(BAIAK_GAME_PORT);

    expect(sut).toBeInstanceOf(BaiakGameHttpAdapter);

    await module.close();
  });
});
