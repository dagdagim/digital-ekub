import { expect, test } from '@playwright/test';
import { ADMIN_URL } from './support';

test.describe('screen guides', () => {
  test('open on the first visit, step through, and stay closed after Skip', async ({ page }) => {
    await page.goto('/login');
    const guide = page.getByRole('dialog');
    await expect(guide).toBeVisible();
    await guide.getByRole('button', { name: 'Next' }).click();
    await expect(guide.getByRole('heading', { name: 'New here, or forgot your PIN?' })).toBeVisible();
    await guide.getByRole('button', { name: 'Back' }).click();
    await guide.getByRole('button', { name: 'Skip' }).click();
    await expect(guide).toHaveCount(0);

    await page.reload();
    await expect(page.getByLabel('Phone number')).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(guide).toHaveCount(0);

    // The button brings it back; another screen still has its own first visit.
    await page.getByRole('button', { name: 'Show the guide to this screen' }).click();
    await expect(guide).toBeVisible();
    await page.goto('/register');
    await expect(guide.getByRole('heading', { name: 'Create your account' })).toBeVisible();
    await guide.getByRole('button', { name: 'Do not show guides again' }).click();
    await page.goto('/reset-pin');
    await page.waitForTimeout(1500);
    await expect(guide).toHaveCount(0);
  });

  test('never open over someone who has started typing', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Phone number').fill('0911');
    await page.waitForTimeout(1500);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('help staff on the sign-in page', async ({ page }) => {
    await page.goto(`${ADMIN_URL}/login`);
    await expect(page.getByRole('dialog')).toContainText('authenticator app');
  });
});
