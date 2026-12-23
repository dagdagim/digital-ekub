import type { EntryDirection, LedgerBook, LedgerTransactionType } from '@prisma/client';
import { Money } from '../../../common/money/money';
import { Accounts, PlatformAccount } from './accounts';

/**
 * Journal templates (docs/08 §4). Each domain event maps to exactly one template; every template
 * balances by construction (property-tested in templates.spec.ts) and the posting service checks
 * again before writing. Templates hold no I/O and no business decisions.
 */
export interface JournalLine {
  accountCode: string;
  direction: EntryDirection;
  amount: Money;
}

export interface JournalDraft {
  book: LedgerBook;
  type: LedgerTransactionType;
  idempotencyKey: string;
  source: { type: string; id: string };
  groupId?: string | null;
  description: string;
  lines: JournalLine[];
  metadata?: Record<string, unknown>;
}

const dr = (accountCode: string, amount: Money): JournalLine => ({ accountCode, direction: 'DEBIT', amount });
const cr = (accountCode: string, amount: Money): JournalLine => ({
  accountCode,
  direction: 'CREDIT',
  amount,
});

/** 1. Verified contribution: clearing receives principal (+ fee); the pool owes the principal. */
export function contributionReceived(p: {
  paymentId: string;
  provider: string;
  groupId: string;
  amount: Money;
  fee?: Money;
}): JournalDraft {
  const fee = p.fee ?? Money.zero();
  const lines = [
    dr(Accounts.providerClearing(p.provider), p.amount.add(fee)),
    cr(Accounts.custodyPool(p.groupId), p.amount),
  ];
  if (fee.isPositive()) lines.push(cr(PlatformAccount.SERVICE_FEES, fee));
  return {
    book: 'CUSTODY',
    type: 'CONTRIBUTION_RECEIVED',
    idempotencyKey: `contribution:${p.paymentId}`,
    source: { type: 'PAYMENT', id: p.paymentId },
    groupId: p.groupId,
    description: 'Verified contribution received',
    lines,
  };
}

/** 2. Late fee collected with a contribution; it belongs to the group pool. */
export function lateFeeReceived(p: {
  paymentId: string;
  provider: string;
  groupId: string;
  amount: Money;
}): JournalDraft {
  return {
    book: 'CUSTODY',
    type: 'LATE_FEE_RECEIVED',
    idempotencyKey: `latefee:${p.paymentId}`,
    source: { type: 'PAYMENT', id: p.paymentId },
    groupId: p.groupId,
    description: 'Late fee received for the group pool',
    lines: [
      dr(Accounts.providerClearing(p.provider), p.amount),
      cr(Accounts.custodyPool(p.groupId), p.amount),
    ],
  };
}

/** 3. Payout reserved at execution: the pool can no longer fund anything else with it. */
export function payoutReserved(p: {
  payoutId: string;
  provider: string;
  groupId: string;
  amount: Money;
}): JournalDraft {
  return {
    book: 'CUSTODY',
    type: 'PAYOUT_RESERVED',
    idempotencyKey: `payout-reserve:${p.payoutId}`,
    source: { type: 'PAYOUT', id: p.payoutId },
    groupId: p.groupId,
    description: 'Payout reserved',
    lines: [
      dr(Accounts.custodyPool(p.groupId), p.amount),
      cr(Accounts.payoutsInTransit(p.provider), p.amount),
    ],
  };
}

/** 4. Provider confirmed the disbursement: the money left the clearing account. */
export function payoutSettled(p: {
  payoutId: string;
  provider: string;
  groupId: string;
  amount: Money;
}): JournalDraft {
  return {
    book: 'CUSTODY',
    type: 'PAYOUT_SETTLED',
    idempotencyKey: `payout-settle:${p.payoutId}`,
    source: { type: 'PAYOUT', id: p.payoutId },
    groupId: p.groupId,
    description: 'Payout confirmed by provider',
    lines: [
      dr(Accounts.payoutsInTransit(p.provider), p.amount),
      cr(Accounts.providerClearing(p.provider), p.amount),
    ],
  };
}

/** 5. Provider confirmed the disbursement failed: the reservation returns to the pool. */
export function payoutReleased(p: {
  payoutId: string;
  provider: string;
  groupId: string;
  amount: Money;
}): JournalDraft {
  return {
    book: 'CUSTODY',
    type: 'PAYOUT_RELEASED',
    idempotencyKey: `payout-release:${p.payoutId}`,
    source: { type: 'PAYOUT', id: p.payoutId },
    groupId: p.groupId,
    description: 'Failed payout released to the pool',
    lines: [
      dr(Accounts.payoutsInTransit(p.provider), p.amount),
      cr(Accounts.custodyPool(p.groupId), p.amount),
    ],
  };
}

/** 6. Provider fee shown on a statement line. */
export function providerFee(p: { reconRecordId: string; provider: string; amount: Money }): JournalDraft {
  return {
    book: 'CUSTODY',
    type: 'PROVIDER_FEE',
    idempotencyKey: `provider-fee:${p.reconRecordId}`,
    source: { type: 'RECON_RECORD', id: p.reconRecordId },
    description: 'Provider fee from statement',
    lines: [dr(PlatformAccount.PROVIDER_FEES, p.amount), cr(Accounts.providerClearing(p.provider), p.amount)],
  };
}

/** 7. Real money received that cannot be attributed (wrong amount, late success, unknown reference). */
export function suspenseReceipt(p: {
  key: string;
  sourceId: string;
  provider: string;
  amount: Money;
  groupId?: string | null;
  reason: string;
}): JournalDraft {
  return {
    book: 'CUSTODY',
    type: 'SUSPENSE_RECEIPT',
    idempotencyKey: `suspense:${p.key}`,
    source: { type: 'PAYMENT', id: p.sourceId },
    groupId: p.groupId ?? null,
    description: `Unattributed receipt held in suspense (${p.reason})`,
    lines: [dr(Accounts.providerClearing(p.provider), p.amount), cr(PlatformAccount.SUSPENSE, p.amount)],
  };
}

/** 8. Suspense applied to an obligation after an approved resolution. */
export function suspenseResolution(p: { approvalId: string; groupId: string; amount: Money }): JournalDraft {
  return {
    book: 'CUSTODY',
    type: 'SUSPENSE_RESOLUTION',
    idempotencyKey: `suspense-apply:${p.approvalId}`,
    source: { type: 'APPROVAL', id: p.approvalId },
    groupId: p.groupId,
    description: 'Suspense applied to group pool',
    lines: [dr(PlatformAccount.SUSPENSE, p.amount), cr(Accounts.custodyPool(p.groupId), p.amount)],
  };
}

/** 9a. Refund reserved from the pool or from suspense. */
export function refundReserved(p: {
  refundId: string;
  provider: string;
  from: { groupId: string } | 'SUSPENSE';
  amount: Money;
}): JournalDraft {
  const source = p.from === 'SUSPENSE' ? PlatformAccount.SUSPENSE : Accounts.custodyPool(p.from.groupId);
  return {
    book: 'CUSTODY',
    type: 'REFUND_RESERVED',
    idempotencyKey: `refund-reserve:${p.refundId}`,
    source: { type: 'REFUND', id: p.refundId },
    groupId: p.from === 'SUSPENSE' ? null : p.from.groupId,
    description: 'Refund reserved',
    lines: [dr(source, p.amount), cr(Accounts.refundsInTransit(p.provider), p.amount)],
  };
}

/** 9b. Provider confirmed the refund. */
export function refundSettled(p: {
  refundId: string;
  provider: string;
  amount: Money;
  groupId?: string | null;
}): JournalDraft {
  return {
    book: 'CUSTODY',
    type: 'REFUND_SETTLED',
    idempotencyKey: `refund-settle:${p.refundId}`,
    source: { type: 'REFUND', id: p.refundId },
    groupId: p.groupId ?? null,
    description: 'Refund confirmed by provider',
    lines: [
      dr(Accounts.refundsInTransit(p.provider), p.amount),
      cr(Accounts.providerClearing(p.provider), p.amount),
    ],
  };
}

/** 10. Subscription invoice paid: revenue net of tax, tax payable separately. */
export function subscriptionPayment(p: {
  paymentId: string;
  provider: string;
  net: Money;
  tax: Money;
}): JournalDraft {
  const lines = [
    dr(Accounts.providerClearing(p.provider), p.net.add(p.tax)),
    cr(PlatformAccount.SUBSCRIPTIONS, p.net),
  ];
  if (p.tax.isPositive()) lines.push(cr(PlatformAccount.TAX_PAYABLE, p.tax));
  return {
    book: 'CUSTODY',
    type: 'SUBSCRIPTION_PAYMENT',
    idempotencyKey: `subscription:${p.paymentId}`,
    source: { type: 'PAYMENT', id: p.paymentId },
    description: 'Subscription invoice paid',
    lines,
  };
}

/** 11. Off-platform contribution confirmed by both parties (memo book). */
export function offplatformContribution(p: {
  contributionId: string;
  groupId: string;
  amount: Money;
}): JournalDraft {
  return {
    book: 'TRACKING',
    type: 'OFFPLATFORM_CONTRIBUTION',
    idempotencyKey: `offplatform:${p.contributionId}`,
    source: { type: 'CONTRIBUTION', id: p.contributionId },
    groupId: p.groupId,
    description: 'Off-platform contribution attested',
    lines: [dr(Accounts.trackingPaid(p.groupId), p.amount), cr(Accounts.trackingPool(p.groupId), p.amount)],
  };
}

/** 12. Off-platform payout confirmed by the recipient (memo book). */
export function offplatformPayout(p: { payoutId: string; groupId: string; amount: Money }): JournalDraft {
  return {
    book: 'TRACKING',
    type: 'OFFPLATFORM_PAYOUT',
    idempotencyKey: `offplatform-payout:${p.payoutId}`,
    source: { type: 'PAYOUT', id: p.payoutId },
    groupId: p.groupId,
    description: 'Off-platform payout confirmed by recipient',
    lines: [dr(Accounts.trackingPool(p.groupId), p.amount), cr(Accounts.trackingPaid(p.groupId), p.amount)],
  };
}

/** 12a. A member's deposit into a company account, approved by staff: the group's pool owes it. */
export function companyDeposit(p: { contributionId: string; groupId: string; amount: Money }): JournalDraft {
  return {
    book: 'CUSTODY',
    type: 'COMPANY_DEPOSIT',
    idempotencyKey: `company-deposit:${p.contributionId}`,
    source: { type: 'CONTRIBUTION', id: p.contributionId },
    groupId: p.groupId,
    description: 'Deposit into a company account approved',
    lines: [dr(PlatformAccount.COMPANY_FUNDS, p.amount), cr(Accounts.custodyPool(p.groupId), p.amount)],
  };
}

/**
 * 12b. A company-managed round paid out: the pool gives up the whole pot; the recipient's transfer
 * leaves the company accounts; the platform's fees become revenue and the guarantee share moves to
 * the fund. Zero lines are left out.
 */
export function companyPayout(p: {
  payoutId: string;
  groupId: string;
  gross: Money;
  net: Money;
  serviceFee: Money;
  lateFeeShare: Money;
  guaranteeFund: Money;
}): JournalDraft {
  const lines = [dr(Accounts.custodyPool(p.groupId), p.gross), cr(PlatformAccount.COMPANY_FUNDS, p.net)];
  if (p.serviceFee.isPositive()) lines.push(cr(PlatformAccount.SERVICE_FEES, p.serviceFee));
  if (p.lateFeeShare.isPositive()) lines.push(cr(PlatformAccount.LATE_FEE_SHARE, p.lateFeeShare));
  if (p.guaranteeFund.isPositive()) lines.push(cr(PlatformAccount.GUARANTEE_FUND, p.guaranteeFund));
  return {
    book: 'CUSTODY',
    type: 'COMPANY_PAYOUT',
    idempotencyKey: `company-payout:${p.payoutId}`,
    source: { type: 'PAYOUT', id: p.payoutId },
    groupId: p.groupId,
    description: 'Company-managed payout sent, net of platform fees',
    lines,
  };
}

/** 12c. A payment to a company account for platform revenue (featured listing, subscription). */
export function companyRevenueReceipt(p: {
  manualPaymentId: string;
  purpose: 'FEATURED_LISTING' | 'SUBSCRIPTION_INVOICE';
  /** Net of tax, credited to revenue. */
  amount: Money;
  /** VAT collected with a subscription invoice (owed to the tax authority, not revenue). */
  tax?: Money;
}): JournalDraft {
  const featured = p.purpose === 'FEATURED_LISTING';
  const tax = p.tax ?? Money.zero();
  return {
    book: 'CUSTODY',
    type: featured ? 'FEATURED_LISTING_PAYMENT' : 'SUBSCRIPTION_MANUAL_PAYMENT',
    idempotencyKey: `manual-payment:${p.manualPaymentId}`,
    source: { type: 'MANUAL_PAYMENT', id: p.manualPaymentId },
    description: featured ? 'Featured listing paid' : 'Subscription paid by transfer',
    lines: [
      dr(PlatformAccount.COMPANY_FUNDS, p.amount.add(tax)),
      cr(featured ? PlatformAccount.FEATURED_LISTINGS : PlatformAccount.SUBSCRIPTIONS, p.amount),
      ...(tax.isPositive() ? [cr(PlatformAccount.TAX_PAYABLE, tax)] : []),
    ],
  };
}

/** 12e. The same cover in the group's memo book, so its collected total matches the pot paid out. */
export function guaranteeCoverMemo(p: { approvalId: string; groupId: string; amount: Money }): JournalDraft {
  return {
    book: 'TRACKING',
    type: 'GUARANTEE_COVER',
    idempotencyKey: `guarantee-cover-memo:${p.approvalId}`,
    source: { type: 'APPROVAL', id: p.approvalId },
    groupId: p.groupId,
    description: 'Guarantee fund covered a missed contribution',
    lines: [dr(Accounts.trackingPaid(p.groupId), p.amount), cr(Accounts.trackingPool(p.groupId), p.amount)],
  };
}

/** 12d. The guarantee fund pays a defaulted member's contribution into the group's pool. */
export function guaranteeCover(p: { approvalId: string; groupId: string; amount: Money }): JournalDraft {
  return {
    book: 'CUSTODY',
    type: 'GUARANTEE_COVER',
    idempotencyKey: `guarantee-cover:${p.approvalId}`,
    source: { type: 'APPROVAL', id: p.approvalId },
    groupId: p.groupId,
    description: 'Guarantee fund covers a defaulted contribution',
    lines: [dr(PlatformAccount.GUARANTEE_FUND, p.amount), cr(Accounts.custodyPool(p.groupId), p.amount)],
  };
}

/** 13. Approved reconciliation adjustment: case-specific lines, balanced by the poster. */
export function reconciliationAdjustment(p: {
  approvalId: string;
  book: LedgerBook;
  groupId?: string | null;
  description: string;
  lines: JournalLine[];
}): JournalDraft {
  return {
    book: p.book,
    type: 'RECONCILIATION_ADJUSTMENT',
    idempotencyKey: `recon-adjust:${p.approvalId}`,
    source: { type: 'APPROVAL', id: p.approvalId },
    groupId: p.groupId ?? null,
    description: p.description,
    lines: p.lines,
  };
}

/** 14. Mirror of a posted journal (debits ↔ credits). */
export function reversalOf(original: {
  id: string;
  book: LedgerBook;
  sourceType: string;
  sourceId: string;
  groupId: string | null;
  lines: JournalLine[];
  reason: string;
}): JournalDraft {
  return {
    book: original.book,
    type: 'REVERSAL',
    idempotencyKey: `reversal:${original.id}`,
    source: { type: original.sourceType, id: original.sourceId },
    groupId: original.groupId,
    description: `Reversal: ${original.reason}`.slice(0, 500),
    lines: original.lines.map((l) => ({
      ...l,
      direction: l.direction === 'DEBIT' ? ('CREDIT' as const) : ('DEBIT' as const),
    })),
  };
}

/** Σdebits − Σcredits (zero for a balanced journal). */
export function imbalance(lines: JournalLine[]): bigint {
  return lines.reduce((acc, l) => acc + (l.direction === 'DEBIT' ? l.amount.santim : -l.amount.santim), 0n);
}
