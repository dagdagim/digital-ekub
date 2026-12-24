import { msg } from '@/i18n/translate';

/** Wallets are found by phone number, banks by account number (the API checks the same rules). */
export const isBank = (provider: string) => provider.startsWith('BANK:');

export interface AccountAnswers {
  provider: string;
  number: string;
  holder: string;
}
export type AccountErrors = Partial<Record<keyof AccountAnswers, string>>;

const digits = (v: string) => v.replace(/[\s\-().]/g, '');
const isPhone = (v: string) => /^(?:\+?251|0)?[79]\d{8}$/.test(digits(v));

/** What is wrong with the answers, in words that say what to do. `{}` when they can be sent. */
export function checkAccount({ provider, number, holder }: AccountAnswers): AccountErrors {
  const e: AccountErrors = {};
  if (!provider) e.provider = msg('Choose your wallet or bank');
  const n = digits(number);
  if (provider === 'CBE_BIRR' && /^1000\d{9}$/.test(n)) {
    e.number = msg(
      'This is a CBE bank account number. Choose “Commercial Bank of Ethiopia” above to use it.',
    );
  } else if (isBank(provider)) {
    if (isPhone(number) && n.length <= 13 && !/^1000/.test(n))
      e.number = msg('This looks like a phone number. Enter the account number of the bank.');
    else if (!/^\d{8,20}$/.test(n)) e.number = msg('Enter the account number: 8 to 20 digits');
  } else if (!isPhone(number)) {
    e.number = msg('Enter the phone number of the wallet, like 0911 234 567');
  }
  if (!/^[\p{L}\p{M}][\p{L}\p{M}' .-]{1,199}$/u.test(holder.trim()))
    e.holder = msg('Enter the name on the account, letters only');
  return e;
}
