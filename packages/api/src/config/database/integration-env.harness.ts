import { IntegrationTestHarness } from './integration-test.harness';

// Registered as `setupFilesAfterEnv` for the integration Jest project: the container is stopped once
// per worker, so no test file ever owns `shutdown()`.
afterAll(async () => {
  if (IntegrationTestHarness.isBooted) {
    await (await IntegrationTestHarness.getInstance()).shutdown();
  }
});
