'use client';

import { useRef, useState, type FormEvent } from 'react';
import { ApiError } from '@digital-ekub/web-kit/client';
import { errorText, useCommand } from '@/lib/api';
import { PROVIDERS } from '@/lib/form-copy';
import { checkAccount, isBank, type AccountErrors } from '@/lib/payout-account';
import { ProviderLogo } from './ProviderLogo';
import { Icon, Notice } from './ui';

const GROUPS = [
  { title: 'Mobile money', codes: PROVIDERS.filter(([c]) => !isBank(c)) },
  { title: 'Banks', codes: PROVIDERS.filter(([c]) => isBank(c)) },
];

/** Pick the wallet or bank by its logo; the next question then asks for the right kind of number. */
export function PayoutAccountForm({
  holderName,
  first,
  onDone,
  onCancel,
}: {
  holderName: string;
  /** The first account always receives the pots, so there is nothing to ask. */
  first: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [provider, setProvider] = useState('');
  const [number, setNumber] = useState('');
  const [holder, setHolder] = useState(holderName);
  const [makeDefault, setMakeDefault] = useState(true);
  const [errors, setErrors] = useState<AccountErrors>({});
  const form = useRef<HTMLFormElement>(null);
  const add = useCommand('post', '/api/v1/users/me/payout-accounts', { onSuccess: onDone });

  const bank = isBank(provider);
  const clear = (name: keyof AccountErrors) => setErrors(({ [name]: _, ...rest }) => rest);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = checkAccount({ provider, number, holder });
    setErrors(found);
    const bad = Object.keys(found)[0];
    if (bad) return form.current?.querySelector<HTMLElement>(`[name="${bad}"]`)?.focus();
    add.mutate({
      body: {
        providerCode: provider,
        accountIdentifier: number.trim(),
        accountHolderName: holder.trim(),
        makeDefault: first || makeDefault,
      },
    });
  };

  return (
    <form ref={form} className="account-form panel" onSubmit={submit} noValidate>
      <h2>Add an account</h2>
      {GROUPS.map((g) => (
        <fieldset
          key={g.title}
          className="provider-pick"
          data-guide={g.title === 'Banks' ? 'banks' : 'wallets'}
        >
          <legend>{g.title}</legend>
          <div className="provider-grid">
            {g.codes.map(([code, name]) => (
              <label key={code}>
                <input
                  type="radio"
                  name="provider"
                  value={code}
                  checked={provider === code}
                  onChange={() => {
                    setProvider(code);
                    // A phone number typed for a wallet is not an account number, and the reverse.
                    if (isBank(code) !== bank) setNumber('');
                    setErrors({});
                  }}
                />
                <span>
                  <ProviderLogo code={code} size="lg" />
                  {name}
                  <Icon name="checkCircle" className="picked" />
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      {errors.provider && <span className="field-error">{errors.provider}</span>}

      {provider && (
        <div className="form-fields">
          <div className="field">
            <label htmlFor="account-number">{bank ? 'Account number' : 'Phone number of the wallet'}</label>
            <input
              id="account-number"
              name="number"
              className="num"
              inputMode={bank ? 'numeric' : 'tel'}
              autoComplete={bank ? 'off' : 'tel'}
              placeholder={bank ? '1000 1234 56789' : '0911 234 567'}
              maxLength={30}
              value={number}
              aria-invalid={errors.number ? true : undefined}
              aria-describedby={errors.number ? 'account-number-err' : undefined}
              onChange={(e) => {
                setNumber(e.target.value);
                clear('number');
              }}
            />
            {errors.number && (
              <span className="field-error" id="account-number-err">
                {errors.number}
              </span>
            )}
          </div>
          <div className="field">
            <label htmlFor="account-holder">Name on the account</label>
            <input
              id="account-holder"
              name="holder"
              autoComplete="name"
              maxLength={200}
              value={holder}
              aria-invalid={errors.holder ? true : undefined}
              aria-describedby="account-holder-note"
              onChange={(e) => {
                setHolder(e.target.value);
                clear('holder');
              }}
            />
            <span className={errors.holder ? 'field-error' : 'hint'} id="account-holder-note">
              {errors.holder ?? 'It must match the name on your ID.'}
            </span>
          </div>
          {!first && (
            <div className="field wide">
              <label className="check">
                <input
                  type="checkbox"
                  checked={makeDefault}
                  onChange={(e) => setMakeDefault(e.target.checked)}
                />
                <span>Send my pots to this account</span>
              </label>
            </div>
          )}
        </div>
      )}
      {add.error && (
        <Notice tone="bad" role="alert">
          {add.error instanceof ApiError && add.error.problem.code === 'CONFLICT'
            ? 'You already added this account.'
            : errorText(add.error)}
        </Notice>
      )}
      <div className="form-actions">
        <button type="submit" className={`primary ${add.isPending ? 'busy' : ''}`} disabled={add.isPending}>
          {add.isPending ? 'Saving…' : 'Save account'}
        </button>
        <button type="button" className="ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
