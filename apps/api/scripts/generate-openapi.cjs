// Regenerates packages/api-contracts (OpenAPI + error codes) by booting the app in the
// integration harness. Cross-platform replacement for `UPDATE_CONTRACTS=1 jest ...`.
const { spawnSync } = require('node:child_process');
const jest = require.resolve('jest/bin/jest');
const r = spawnSync(process.execPath, [jest, '-c', 'jest.integration.config.js', '--runInBand', 'openapi'], {
  stdio: 'inherit',
  env: { ...process.env, UPDATE_CONTRACTS: '1' },
});
process.exit(r.status ?? 1);
