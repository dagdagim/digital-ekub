import { readFileSync } from 'node:fs';
import { TEST_ENV_FILE } from './paths';

Object.assign(process.env, JSON.parse(readFileSync(TEST_ENV_FILE, 'utf8')) as Record<string, string>);
