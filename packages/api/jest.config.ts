import type { Config } from 'jest';

const tsJestTransform: Config['transform'] = {
  '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.json' }],
};

const config: Config = {
  // Generated migrations and test-only scaffolding are not production code — counting them makes
  // the coverage number say nothing about the code that matters.
  collectCoverageFrom: [
    '<rootDir>/src/**/*.ts',
    '!<rootDir>/src/config/database/migrations/**',
    '!<rootDir>/src/**/*.test.ts',
    '!<rootDir>/src/**/*.mock.ts',
    '!<rootDir>/src/**/*.harness.ts',
  ],
  projects: [
    {
      displayName: 'unit',
      rootDir: '.',
      testEnvironment: 'node',
      transform: tsJestTransform,
      testMatch: ['<rootDir>/src/**/*.test.ts'],
      testPathIgnorePatterns: ['\\.integration\\.test\\.ts$'],
    },
    {
      displayName: 'integration',
      rootDir: '.',
      testEnvironment: 'node',
      transform: tsJestTransform,
      testMatch: ['<rootDir>/src/**/*.integration.test.ts'],
      // The timeout is set with `jest.setTimeout` inside this file, not here: Jest 30 silently
      // ignores `testTimeout` in a `projects[]` entry, which left the suite on the 5s default.
      setupFilesAfterEnv: ['<rootDir>/src/config/database/integration-env.harness.ts'],
    },
  ],
};

export default config;
