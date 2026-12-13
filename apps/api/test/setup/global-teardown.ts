import { rmSync } from 'node:fs';
import { TEST_ENV_FILE } from './paths';

export default async function globalTeardown(): Promise<void> {
  const handles =
    (globalThis as { __TEST_CONTAINERS__?: Array<{ stop: () => Promise<unknown> }> }).__TEST_CONTAINERS__ ??
    [];
  await Promise.all(handles.map((h) => h.stop()));
  rmSync(TEST_ENV_FILE, { force: true });
}
