/** @type {import('jest').Config} */

/**
 * Integration/e2e tests against real PostgreSQL 18 + Redis (Testcontainers, or the
 * compose services when TEST_USE_COMPOSE=1). Run in band: tests share one database.
 */
const config = {
  rootDir: '.',
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  testRegex: '\.e2e-spec\.ts$',
  transform: { '^.+\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json' }] },
  globalSetup: '<rootDir>/test/setup/global-setup.ts',
  globalTeardown: '<rootDir>/test/setup/global-teardown.ts',
  setupFiles: ['<rootDir>/test/setup/load-env.ts'],
  testTimeout: 60_000,
};

module.exports = config;
