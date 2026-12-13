/** @type {import('jest').Config} */

/** Unit tests: pure domain logic, no database or Redis. Files: src, *.spec.ts */
const config = {
  rootDir: '.',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testRegex: '\.spec\.ts$',
  transform: { '^.+\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json' }] },
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.spec.ts',
    '!src/main.ts',
    '!src/worker.ts',
    '!src/telemetry.ts',
  ],
};

module.exports = config;
