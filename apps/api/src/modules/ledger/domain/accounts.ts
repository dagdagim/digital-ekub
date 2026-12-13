import type { EntryDirection, LedgerAccountType, LedgerBook, LedgerOwnerType } from '@prisma/client';

/**
 * Chart of accounts (docs/08 §3). Codes are `BOOK:TYPE:PURPOSE[:OWNER]`. Platform accounts are
 * seeded; group and provider accounts are created on first use (idempotent upsert).
 */
export const PlatformAccount = {
  BANK_OPERATING: 'CUSTODY:ASSET:BANK_OPERATING',
  SUSPENSE: 'CUSTODY:LIABILITY:SUSPENSE',
  TAX_PAYABLE: 'CUSTODY:LIABILITY:TAX_PAYABLE',
  SUBSCRIPTIONS: 'CUSTODY:REVENUE:SUBSCRIPTIONS',
  SERVICE_FEES: 'CUSTODY:REVENUE:SERVICE_FEES',
  PROVIDER_FEES: 'CUSTODY:EXPENSE:PROVIDER_FEES',
  LOSSES: 'CUSTODY:EXPENSE:LOSSES',
  PLATFORM_CAPITAL: 'CUSTODY:EQUITY:PLATFORM_CAPITAL',
} as const;

export const Accounts = {
  providerClearing: (provider: string) => `CUSTODY:ASSET:PROVIDER_CLEARING:${provider}`,
  payoutsInTransit: (provider: string) => `CUSTODY:LIABILITY:PAYOUTS_IN_TRANSIT:${provider}`,
  refundsInTransit: (provider: string) => `CUSTODY:LIABILITY:REFUNDS_IN_TRANSIT:${provider}`,
  custodyPool: (groupId: string) => `CUSTODY:LIABILITY:GROUP_POOL:${groupId}`,
  trackingPaid: (groupId: string) => `TRACKING:ASSET:MEMBER_PAID_OFFPLATFORM:${groupId}`,
  trackingPool: (groupId: string) => `TRACKING:LIABILITY:GROUP_POOL:${groupId}`,
  arrears: (membershipId: string) => `TRACKING:ASSET:ARREARS_RECEIVABLE:${membershipId}`,
};

export interface AccountDefinition {
  code: string;
  book: LedgerBook;
  type: LedgerAccountType;
  normalBalance: EntryDirection;
  ownerType: LedgerOwnerType;
  ownerId: string | null;
  name: string;
  allowNegative: boolean;
}

/**
 * Per-provider accounts. Clearing mirrors real funds at the provider, so a provider-confirmed
 * event is never refused for it; in-transit accounts are reservations and must never go negative.
 */
export function providerAccounts(providerCode: string, providerId: string): AccountDefinition[] {
  const base = { book: 'CUSTODY' as const, ownerType: 'PROVIDER' as const, ownerId: providerId };
  return [
    {
      ...base,
      code: Accounts.providerClearing(providerCode),
      type: 'ASSET',
      normalBalance: 'DEBIT',
      name: `${providerCode} clearing`,
      allowNegative: true,
    },
    {
      ...base,
      code: Accounts.payoutsInTransit(providerCode),
      type: 'LIABILITY',
      normalBalance: 'CREDIT',
      name: `${providerCode} payouts in transit`,
      allowNegative: false,
    },
    {
      ...base,
      code: Accounts.refundsInTransit(providerCode),
      type: 'LIABILITY',
      normalBalance: 'CREDIT',
      name: `${providerCode} refunds in transit`,
      allowNegative: false,
    },
  ];
}

/** The book an account code belongs to (its first segment). */
export function bookOf(code: string): LedgerBook {
  const book = code.split(':', 1)[0];
  if (book !== 'CUSTODY' && book !== 'TRACKING') throw new Error(`account code without a book: ${code}`);
  return book;
}

/** Per-group accounts: the custody pool (custodial modes) or the memo-book pair (tracking). */
export function groupAccounts(groupId: string, custodial: boolean): AccountDefinition[] {
  const base = { ownerType: 'GROUP' as const, ownerId: groupId, allowNegative: false };
  if (custodial) {
    return [
      {
        ...base,
        book: 'CUSTODY',
        code: Accounts.custodyPool(groupId),
        type: 'LIABILITY',
        normalBalance: 'CREDIT',
        name: 'Group pool (custody)',
      },
    ];
  }
  return [
    {
      ...base,
      book: 'TRACKING',
      code: Accounts.trackingPaid(groupId),
      type: 'ASSET',
      normalBalance: 'DEBIT',
      name: 'Members paid off-platform',
    },
    {
      ...base,
      book: 'TRACKING',
      code: Accounts.trackingPool(groupId),
      type: 'LIABILITY',
      normalBalance: 'CREDIT',
      name: 'Group pool (memo)',
    },
  ];
}
