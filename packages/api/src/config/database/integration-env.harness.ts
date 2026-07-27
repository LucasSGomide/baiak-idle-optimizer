import { IntegrationTestHarness } from './integration-test.harness';

/**
 * Jest 30 **ignores `testTimeout` set inside a `projects[]` entry**, so the integration project ran
 * on the 5s default no matter what `jest.config.ts` declared. Every integration test talks to a real
 * Postgres in Docker, where 5s is borderline — the symptom was a different handful of suites failing
 * at random each run, with cascading "failed query" errors from the transactions the timed-out tests
 * left open.
 *
 * `jest.setTimeout` in `setupFilesAfterEnv` is the placement Jest honours, and this file is already
 * registered for the integration project alone.
 */
jest.setTimeout(60_000);

// Registered as `setupFilesAfterEnv` for the integration Jest project: the container is stopped once
// per worker, so no test file ever owns `shutdown()`.
afterAll(async () => {
  if (IntegrationTestHarness.isBooted) {
    await (await IntegrationTestHarness.getInstance()).shutdown();
  }
});
