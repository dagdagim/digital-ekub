import { join } from 'node:path';

/** Connection details + throwaway secrets written by global-setup, read by each test file. */
export const TEST_ENV_FILE = join(__dirname, '../../.test-tmp/env.json');
