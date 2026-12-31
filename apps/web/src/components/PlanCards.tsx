'use client';

import { useState } from 'react';
import { PaymentResult } from '@/components/results';
import { PayByTransfer } from '@/components/PayByTransfer';
import { ProviderLogo } from '@/components/ProviderLogo';
import { Icon, type IconName } from '@digital-ekub/web-kit/ui';
import { Notice } from '@/components/ui';
import { formatMoney } from '@digital-ekub/web-kit/format';
import { errorText, useApi, useCommand, type Data } from '@/lib/api';
import { providerName, WALLETS } from '@/lib/form-copy';
import { ApiError } from '@digital-ekub/web-kit/client';
import { useT } from '@/i18n/I18n';
import { msg } from '@/i18n/translate';

const EVERY: Record<string, string> = {
  MONTHLY: msg('a month'),
  QUARTERLY: msg('every three months'),
  YEARLY: msg('a year'),
};

const MONTHS: Record<string, number> = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 };
export const LIVE = ['TRIALING', 'ACTIVE', 'PAST_DUE'];
/** Price over a year: a bigger plan costs more over a year, whatever its billing interval. */
const perYear = (p: { price: { amount: string }; billingInterval: string }) =>
  (Number(p.price.amount) * 12) / (MONTHS[p.billingInterval] ?? 1);

export type Plan = Data<'/api/v1/subscription-plans'>[number];
export type Sub = NonNullable<Data<'/api/v1/subscriptions/me'>['subscription']>;
type Limits = {
  maxActiveGroups?: number;
  maxMembersPerGroup?: number;
  maxPotPerRound?: string;
  publicGroups?: boolean;
  reports?: boolean;
};
const limitsOf = (p: Plan) => (p.limits ?? {}) as Limits;

/** "1200.00" → "1,200"; "1.50" → "1.5": whole birr without the empty decimals. */
const whole = (amount: string) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(amount));

/**
 * One plan: the name, the price, the pot it allows (the pot's yellow), then what it gives, one line
 * each with an icon. The next step up is the one to look at: outlined, tagged, the only solid button.
 * Your own plan has a yellow band and a check instead of a button.
 */
function PlanCard({
  plan: p,
  sub,
  live,
  isNext,
}: {
  plan: Plan;
  sub: Sub | null;
  live: Sub | null;
  isNext: boolean;
}) {
  const t = useT();
  const limits = limitsOf(p);
  const current = sub?.plan.id === p.id;
  const waiting = current && sub?.status === 'PENDING';
  const bigger = !live || perYear(p) > perYear(live.plan);
  const gives: { icon: IconName; text: string }[] = [];
  if (limits.maxActiveGroups !== undefined)
    gives.push({ icon: 'grid', text: t('{n} Ekubs at a time', { n: limits.maxActiveGroups }) });
  if (limits.maxMembersPerGroup !== undefined)
    gives.push({ icon: 'users', text: t('Up to {n} members each', { n: limits.maxMembersPerGroup }) });
  if (p.companyCommission)
    gives.push({
      icon: 'receipt',
      text: t('{rate} commission on Ekubs paid through Digital Ekub', { rate: p.companyCommission.label }),
    });
  if (limits.publicGroups) gives.push({ icon: 'compass', text: t('Public Ekubs on Discover') });
  if (limits.reports) gives.push({ icon: 'activity', text: t('Reports on your Ekubs') });
  const tag = waiting
    ? t('Waiting for payment')
    : current
      ? t('Your plan')
      : isNext
        ? t('Next step up')
        : null;
  return (
    <section
      className={`plan-card${current ? ' is-current' : ''}${isNext ? ' is-next' : ''}${waiting ? ' is-waiting' : ''}`}
      aria-label={p.name}
    >
      <header className="plan-head">
        <h3>{p.name}</h3>
        {tag && (
          <span className="plan-tag">
            {current && !waiting && <Icon name="check" size={14} />}
            {tag}
          </span>
        )}
      </header>
      <p className="plan-price">
        <span className="plan-amount num">{whole(p.price.amount)}</span>
        <span className="plan-unit">
          {t('birr')} {t(EVERY[p.billingInterval] ?? '')}
        </span>
      </p>
      <div className="plan-pot">
        <Icon name="coins" size={20} />
        <span>
          <strong className="num">
            {limits.maxPotPerRound
              ? t('Up to {pot} birr', { pot: whole(limits.maxPotPerRound) })
              : t('Any size')}
          </strong>
          <small>{t('pot each round')}</small>
        </span>
      </div>
      <ul className="plan-gives">
        {gives.map((g) => (
          <li key={g.icon}>
            <Icon name={g.icon} size={18} />
            <span>{g.text}</span>
          </li>
        ))}
      </ul>
      <div className="plan-actions">
        {current ? (
          <p className="plan-note">
            {waiting ? t('It starts when it is paid.') : t('This is the plan you have now.')}
          </p>
        ) : bigger ? (
          <>
            <PayWithWallet
              planId={p.id}
              price={p.price}
              primary={isNext || !live}
              label={live ? t('Upgrade to {name}', { name: p.name }) : t('Choose {name}', { name: p.name })}
            />
            <ByTransfer planId={p.id} />
          </>
        ) : (
          <p className="plan-note">{t('You can move to this plan when yours ends.')}</p>
        )}
      </div>
    </section>
  );
}

/** Pay for a plan from a wallet: one of the saved numbers, or another one typed in. */
function PayWithWallet({
  planId,
  price,
  label,
  primary,
}: {
  planId: string;
  price: { amount: string; currency: string };
  label: string;
  primary: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [provider, setProvider] = useState<string>('TELEBIRR');
  const [from, setFrom] = useState<string | null>(null);
  const [number, setNumber] = useState('');
  const accounts = useApi('/api/v1/users/me/payout-accounts', {}, { enabled: open });
  const pay = useCommand('post', '/api/v1/subscriptions', {
    invalidates: ['/api/v1/subscriptions/me', '/api/v1/invoices'],
  });
  const saved = (accounts.data ?? []).filter((a) => a.providerCode === provider);
  const chosen =
    from !== null && (from === 'other' || saved.some((a) => a.id === from))
      ? from
      : (saved[0]?.id ?? 'other');
  const typed = number.replace(/\D/g, '').length >= 9;

  if (pay.data) {
    return (
      <div className="stack">
        <Notice tone="good" role="status">
          {t('Payment started.')}
        </Notice>
        <PaymentResult result={pay.data} />
      </div>
    );
  }
  if (!open) {
    return (
      <button
        type="button"
        className={primary ? 'primary plan-cta' : 'plan-cta'}
        onClick={() => setOpen(true)}
      >
        {label}
      </button>
    );
  }
  return (
    <form
      className="stack wallet-pay"
      onSubmit={(e) => {
        e.preventDefault();
        if (chosen === 'other' && !typed) return;
        pay.mutate({
          body: {
            planId,
            providerCode: provider,
            ...(chosen === 'other' ? { payerAccount: number.trim() } : { payoutAccountId: chosen }),
          },
        });
      }}
    >
      <fieldset className="choice">
        <legend>{t('Pay with')}</legend>
        <div className="choice-row">
          {WALLETS.map(([code, name]) => (
            <label key={code}>
              <input
                type="radio"
                name={`wallet-${planId}`}
                value={code}
                checked={provider === code}
                onChange={() => {
                  setProvider(code);
                  setFrom(null);
                }}
              />
              <span className="wallet-option">
                <ProviderLogo code={code} />
                {name}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="choice tall">
        <legend>{t('From which number')}</legend>
        <div className="choice-row">
          {saved.map((a) => (
            <label key={a.id}>
              <input
                type="radio"
                name={`from-${planId}`}
                value={a.id}
                checked={chosen === a.id}
                onChange={() => setFrom(a.id)}
              />
              <span>
                <strong className="num">{a.accountIdentifierMasked}</strong>
                <small>{a.accountHolderName}</small>
              </span>
            </label>
          ))}
          <label>
            <input
              type="radio"
              name={`from-${planId}`}
              value="other"
              checked={chosen === 'other'}
              onChange={() => setFrom('other')}
            />
            <span>
              <strong>{t('Another number')}</strong>
              <small>{t('Type the wallet’s phone number')}</small>
            </span>
          </label>
        </div>
      </fieldset>
      {chosen === 'other' && (
        <div className="field">
          <label htmlFor={`payer-${planId}`}>{t('Phone number of the wallet')}</label>
          <input
            id={`payer-${planId}`}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="0911 234 567"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            required
          />
        </div>
      )}
      {pay.error && (
        <Notice tone="bad" role="alert">
          {errorText(pay.error)}
        </Notice>
      )}
      <div className="form-actions">
        <button
          type="submit"
          className={`primary ${pay.isPending ? 'busy' : ''}`}
          disabled={pay.isPending || (chosen === 'other' && !typed)}
        >
          {t('Pay {amount} with {wallet}', { amount: formatMoney(price), wallet: providerName(provider) })}
        </button>
        <button type="button" className="ghost" onClick={() => setOpen(false)}>
          {t('Cancel')}
        </button>
      </div>
    </form>
  );
}

const notOpen = (e: unknown) => e instanceof ApiError && e.problem.code === 'OPERATING_MODE_NOT_AVAILABLE';

/** A plan paid by bank or wallet transfer: the invoice, where to send it, then "I sent it". */
function ByTransfer({ planId }: { planId: string }) {
  const t = useT();
  const start = useCommand('post', '/api/v1/subscriptions/by-transfer', {
    invalidates: ['/api/v1/invoices', '/api/v1/subscriptions/me'],
  });
  if (start.data) {
    return (
      <PayByTransfer
        purpose="SUBSCRIPTION_INVOICE"
        targetId={start.data.invoice.id}
        amount={start.data.invoice.total}
        accounts={start.data.payTo}
      />
    );
  }
  return (
    <>
      <button
        type="button"
        className={`link ${start.isPending ? 'busy' : ''}`}
        disabled={start.isPending}
        onClick={() => start.mutate({ body: { planId } })}
      >
        {t('Pay by bank transfer instead')}
      </button>
      {start.error && (
        <Notice tone={notOpen(start.error) ? 'warn' : 'bad'} role="alert">
          {notOpen(start.error)
            ? t('Paying by transfer is not open yet. Try again later.')
            : errorText(start.error)}
        </Notice>
      )}
    </>
  );
}

/** Every plan, cheapest first; the next step up from the running plan stands out. */
export function PlanGrid({ plans, sub }: { plans: Plan[]; sub: Sub | null }) {
  const t = useT();
  const live = sub && LIVE.includes(sub.status) ? sub : null;
  const sorted = [...plans].sort((a, b) => perYear(a) - perYear(b));
  const next = live ? sorted.find((p) => perYear(p) > perYear(live.plan)) : undefined;
  return (
    <>
      {live && <p className="hint plans-note">{t('The unused days of your plan come off the price.')}</p>}
      <div className="plans">
        {sorted.map((p) => (
          <PlanCard key={p.id} plan={p} sub={sub} live={live} isNext={next?.id === p.id} />
        ))}
      </div>
    </>
  );
}
