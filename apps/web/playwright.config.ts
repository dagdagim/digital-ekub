import { defineConfig, devices } from '@playwright/test';

/**
 * Critical flows in a real browser against a running stack (docs/13: Playwright, nightly and on
 * staging). Nothing is started here: point WEB_URL, ADMIN_URL and API_URL at the stack.
 *   pnpm --filter @digital-ekub/web e2e
 * Locally PW_CHANNEL=chrome (or msedge) uses the installed browser instead of a download.
 */
export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.WEB_URL ?? 'http://localhost:3200',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...devices['Desktop Chrome'],
    channel: process.env.PW_CHANNEL || undefined,
  },
});
