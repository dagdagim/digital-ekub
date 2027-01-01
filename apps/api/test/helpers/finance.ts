import { RoundsService } from '../../src/modules/ekub/application/rounds.service';
import { PaymentsService } from '../../src/modules/payments/application/payments.service';
import { WebhooksService } from '../../src/modules/payments/application/webhooks.service';
import { SandboxPaymentAdapter } from '../../src/modules/payments/infrastructure/providers/sandbox.adapter';
import { expectStatus, idem, readyGroup, stepUp, verifiedUser } from './ekub';
import { bearer, RegisteredUser, TestApp } from './test-app';

export const api = (p: string) => `/api/v1${p}`;

export const CUSTODY_ENV = { CUSTODY_ENABLED: 'true', CUSTODY_AUTHORISATION_REF: 'TEST-AUTH-REF' };

/** Members pay the company's account outside the app; custody stays off. */
export const COMPANY_ACCOUNT_ENV = { COMPANY_ACCOUNT_EKUBS_ENABLED: 'true', CUSTODY_ENABLED: 'false' };

let walletSeq = Date.now() % 1_000_000;

/** An ACTIVE payout account (the cooldown is covered by the users tests). */
export async function activePayoutAccount(t: TestApp, u: RegisteredUser): Promise<string> {
  await stepUp(t, u);
  walletSeq++;
  const res = await t.http
    .post(api('/users/me/payout-accounts'))
    .set(bearer(u.accessToken))
    .set(idem())
    .send({
      providerCode: 'TELEBIRR',
      accountIdentifier: `09${String(walletSeq).padStart(8, '0')}`,
      accountHolderName: 'Abebe Kebede',
      makeDefault: true,
    });
  expectStatus(res, 201);
  await t.prisma.payoutAccount.update({
    where: { id: res.body.id },
    data: { status: 'ACTIVE', cooldownUntil: new Date(Date.now() - 60_000) },
  });
  return res.body.id as string;
}

export interface ActiveGroup {
  id: string;
  organizer: RegisteredUser;
  members: RegisteredUser[];
  roundId: string;
}

/**
 * An ACTIVE group with round 1 COLLECTING (its obligations DUE). Custodial groups collect through
 * the platform and every member has an active payout account.
 */
export async function activeGroup(
  t: TestApp,
  opts: { custodial?: boolean; rules?: Record<string, unknown> } = {},
): Promise<ActiveGroup> {
  const custodial = opts.custodial ?? false;
  const rules: Record<string, unknown> = {
    contributionCollector: custodial ? 'PLATFORM' : 'RECIPIENT_DIRECT',
    ...opts.rules,
  };
  // Members of an organizer-collected Ekub pay into the organizer's own active account.
  let organizer: RegisteredUser | undefined;
  if (rules.contributionCollector === 'ORGANIZER' && !rules.payTo) {
    organizer = await verifiedUser(t);
    rules.payTo = { payoutAccountId: await activePayoutAccount(t, organizer) };
  }
  const { g, members } = await readyGroup(t, {
    operatingMode: custodial ? 'PROVIDER_COLLECTED' : 'TRACKING',
    rules,
    organizer,
  });
  if (custodial) for (const m of members) await activePayoutAccount(t, m);
  expectStatus(
    await t.http
      .post(api(`/ekubs/${g.id}/activate`))
      .set(bearer(g.organizer.accessToken))
      .set(idem()),
    200,
  );
  const round = await t.prisma.round.findFirstOrThrow({ where: { groupId: g.id, roundNumber: 1 } });
  await t.prisma.round.update({ where: { id: round.id }, data: { startsAt: new Date(Date.now() - 60_000) } });
  await t.app.get(RoundsService).openDueRounds();
  return { id: g.id, organizer: g.organizer, members, roundId: round.id };
}

export async function obligationOf(t: TestApp, roundId: string, u: RegisteredUser) {
  return t.prisma.contributionObligation.findFirstOrThrow({
    where: { roundId, membership: { userId: u.userId } },
  });
}

export const sandbox = (t: TestApp) => t.app.get(SandboxPaymentAdapter);
export const payments = (t: TestApp) => t.app.get(PaymentsService);
export const webhooks = (t: TestApp) => t.app.get(WebhooksService);

/** Starts a custodial payment for the member's round-1 obligation. */
export async function startPayment(t: TestApp, g: ActiveGroup, u: RegisteredUser) {
  const ob = await obligationOf(t, g.roundId, u);
  const res = await t.http
    .post(api(`/contributions/${ob.id}/pay`))
    .set(bearer(u.accessToken))
    .set(idem())
    .send({ providerCode: 'SANDBOX', payerAccount: '+251911000001' });
  return { ob, res };
}

/** Delivers the sandbox's signed webhook(s) for a payment over HTTP, then runs the processing jobs. */
export async function deliverWebhooks(
  t: TestApp,
  reference: string,
  opts: { claimedStatus?: 'SUCCEEDED' | 'FAILED' | 'PENDING'; process?: boolean } = {},
) {
  const deliveries = await sandbox(t).webhooksFor(reference, { claimedStatus: opts.claimedStatus });
  const statuses: number[] = [];
  for (const d of deliveries) {
    const res = await t.http
      .post(api('/payments/webhooks/SANDBOX'))
      .set(d.headers)
      .set('Content-Type', 'application/json')
      .send(d.body);
    statuses.push(res.status);
  }
  if (opts.process !== false) await processReceivedWebhooks(t, reference);
  return statuses;
}

/** Runs the payments.process-webhook job inline for every RECEIVED webhook of a payment. */
export async function processReceivedWebhooks(t: TestApp, reference: string) {
  const payment = await t.prisma.paymentTransaction.findUniqueOrThrow({ where: { reference } });
  const hooks = await t.prisma.paymentWebhook.findMany({
    where: { paymentTransactionId: payment.id, status: 'RECEIVED' },
  });
  for (const h of hooks) await webhooks(t).process(h.id);
}
