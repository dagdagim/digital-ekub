/** Mobile-money wallets are identified by the holder's Ethiopian phone number. */
export const WALLETS = ['TELEBIRR', 'CBE_BIRR', 'MPESA_ET'] as const;
/** Banks: `BANK:<code>`, identified by an account number. */
export const BANK_PROVIDER = /^BANK:[A-Z0-9_]{2,20}$/;

export const isWallet = (code: string): boolean => (WALLETS as readonly string[]).includes(code);
export const isKnownProvider = (code: string): boolean => isWallet(code) || BANK_PROVIDER.test(code);

/**
 * Where members of an organizer-collected Ekub send their contributions: one of the organizer's
 * own payout accounts. The rules keep only the reference and the masked number; the full number
 * stays encrypted in `payout_accounts` and is decrypted only for members who owe a payment.
 */
export interface PayTo {
  payoutAccountId: string;
  providerCode: string;
  accountMasked: string;
  accountName: string;
}

/** A receiving account as members see it when they are about to transfer. */
export interface ReceivingAccount {
  /** ORGANIZER: the organizer's account; RECIPIENT: the round recipient's; COMPANY: the company's. */
  owner: 'ORGANIZER' | 'RECIPIENT' | 'COMPANY';
  id: string;
  providerCode: string;
  accountNumber: string;
  accountName: string;
}

/**
 * A transaction ID in comparable form: upper case, without spaces, dashes or dots. The same
 * transfer typed twice, however it is spaced, gives the same key. Scoped by provider, because two
 * wallets may issue the same short code.
 */
export function referenceKey(providerCode: string, reference: string | null | undefined): string | null {
  if (!reference) return null;
  const key = reference.toUpperCase().replace(/[\s\-_.#:/]/g, '');
  return key.length >= 4 ? `${providerCode}:${key}` : null;
}
