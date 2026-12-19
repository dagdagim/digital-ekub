import { expect, test, type Browser, type Page } from '@playwright/test';
import {
  ADMIN_URL,
  bff,
  cspViolations,
  hasStaff,
  ID_IMAGE,
  newPhone,
  newPin,
  register,
  rules,
  staff,
  totp,
  watchCsp,
  WEB_URL,
} from './support';

/**
 * The launch journey across both portals (docs/16 Phase 6 exit, docs/13 critical flows): two
 * customers register and submit an ID; a compliance officer approves both in the admin portal;
 * one, now able to organise, creates a private Ekub and invites the other by code, who previews
 * the agreement and joins.
 */
test.describe.serial('organiser journey', () => {
  test.skip(
    !hasStaff,
    'set E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD and E2E_STAFF_TOTP_SECRET (a COMPLIANCE_OFFICER)',
  );

  const people = [
    { name: 'Abebe', phone: newPhone(), pin: newPin() },
    { name: 'Almaz', phone: newPhone(), pin: newPin() },
  ];
  const pages: Page[] = [];
  const submissions: string[] = [];
  let groupId = '';
  let inviteCode = '';

  const newPage = async (browser: Browser) =>
    watchCsp(await (await browser.newContext({ baseURL: WEB_URL })).newPage());

  test.afterAll(() => {
    expect(cspViolations, 'pages must work under their Content-Security-Policy').toEqual([]);
  });

  test('two customers register, complete their profile and submit an ID', async ({ browser, request }) => {
    for (const person of people) {
      const page = await newPage(browser);
      pages.push(page);
      await register(page, request, person.phone, person.pin);

      await page.goto('/profile');
      await page.getByRole('button', { name: 'Edit profile' }).click();
      await page.getByLabel('Given name', { exact: true }).fill(person.name);
      await page.getByLabel('Father name', { exact: true }).fill('Kebede');
      await page.getByLabel('Date of birth').fill('1990-05-17');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(page.getByText(person.name).first()).toBeVisible();

      await page.getByLabel('Identity document').selectOption('FAYDA_NATIONAL_ID');
      await page.getByLabel('Photo or scan of the document').setInputFiles({
        name: 'national-id.png',
        mimeType: 'image/png',
        buffer: ID_IMAGE,
      });
      await expect(page.getByRole('status').filter({ hasText: 'Ready' })).toBeVisible({ timeout: 60_000 });
      await page.getByRole('button', { name: 'Submit for review' }).click();
      await expect(page.getByText('Submitted. We will let you know when it is reviewed.')).toBeVisible();

      const status = await bff<{ latest: { id: string; status: string } }>(
        page,
        'GET',
        '/api/v1/users/me/verification',
      );
      expect(status.latest.status).toBe('SUBMITTED');
      submissions.push(status.latest.id);
    }
  });

  test('a compliance officer approves both in the admin portal', async ({ page }) => {
    watchCsp(page);
    await page.goto(`${ADMIN_URL}/login`);
    await page.getByLabel('Work email').fill(staff.email);
    await page.getByLabel('Password').fill(staff.password);
    await page.getByLabel('Authenticator code').fill(totp(staff.totpSecret));
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).not.toHaveURL(/\/login/);

    await page.goto(`${ADMIN_URL}/kyc?status=SUBMITTED`);
    await expect(page.getByText(/You do not have permission/), 'needs kyc:review').toHaveCount(0);
    await expect(page.getByRole('row').filter({ hasText: 'L1 basic' }).first()).toBeVisible();

    for (const id of submissions) {
      await page.goto(`${ADMIN_URL}/kyc/${id}`);
      const actions = page.locator('.detail-actions');
      await actions.getByRole('button', { name: 'Claim' }).click();
      await actions.getByRole('button', { name: 'Claim' }).last().click();
      await expect(page.getByText('In review', { exact: true }).first()).toBeVisible();
      await actions.getByRole('button', { name: 'Approve' }).click();
      await actions.getByRole('button', { name: 'Approve' }).last().click();
      await expect(page.getByText('Approved', { exact: true }).first()).toBeVisible();
    }
  });

  test('the first customer can now organise: creates an Ekub, invites, opens it for joining', async () => {
    const page = pages[0]!;
    await page.goto('/ekubs/new');
    await expect(page.getByRole('button', { name: 'Create draft' })).toBeVisible();

    const group = await bff<{ id: string }>(page, 'POST', '/api/v1/ekubs', {
      name: `E2E circle ${people[0]!.phone.slice(-4)}`,
      visibility: 'PRIVATE',
      operatingMode: 'TRACKING',
      rules: rules(),
    });
    groupId = group.id;

    await page.goto(`/ekubs/${groupId}`);
    await page.getByRole('button', { name: 'Invite a member' }).click();
    await page.getByLabel('How to invite').selectOption('CODE');
    const created = page.waitForResponse(
      (r) => r.url().endsWith(`/ekubs/${groupId}/invitations`) && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Create invitation' }).click();
    const res = await created;
    expect(res.status()).toBe(201);
    inviteCode = ((await res.json()) as { code: string }).code;
    expect(inviteCode).toBeTruthy();
    await expect(page.getByText(inviteCode).first()).toBeVisible();

    // A link invitation opens the join page; a signed-out visitor signs in first and comes back.
    const link = await bff<{ link: string }>(page, 'POST', `/api/v1/ekubs/${groupId}/invitations`, {
      channel: 'LINK',
    });
    const path = new URL(link.link).pathname;
    expect(path).toMatch(/^\/i\/[A-Za-z0-9_-]{16,}$/);
    const stranger = await newPage(page.context().browser()!);
    await stranger.goto(path);
    await expect(stranger).toHaveURL(/\/login\?next=%2Fi%2F/);
    await stranger.context().close();
    await page.goto(path);
    await expect(page).toHaveURL(/\/invitations$/);
    await expect(page.getByLabel('Invitation code')).toHaveValue(path.slice(3));

    // Invitations can be sent while drafting; joining opens once the organiser submits
    // (a private Ekub goes straight to recruiting).
    await page.goto(`/ekubs/${groupId}`);
    await page.getByRole('button', { name: 'Open for joining' }).click();
    await page.getByRole('button', { name: 'Open for joining' }).last().click();
    await expect(page.getByText('RECRUITING').first()).toBeVisible();
  });

  test('the second customer previews the agreement and joins with the code', async () => {
    const page = pages[1]!;
    await page.goto('/invitations');
    await page.getByLabel('Invitation code').fill(inviteCode);
    await page.getByRole('button', { name: 'Preview' }).click();
    await expect(page.getByText(/receives the pool once/).first()).toBeVisible();
    await page.getByRole('button', { name: 'Accept and join' }).click();
    await expect(page).toHaveURL(new RegExp(`/ekubs/${groupId}`));
    await expect(page.getByText(/E2E circle/).first()).toBeVisible();
  });
});
