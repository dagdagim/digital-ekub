'use client';

import { useState } from 'react';
import { PaymentResult } from '@/components/results';
import { MyTransfers, PayByTransfer } from '@/components/PayByTransfer';
import { ProviderLogo } from '@/components/ProviderLogo';
import { Action, Async, Card, Money, Notice, PageHead, StatusBadge } from '@/components/ui';
import { formatDay, formatDue } from '@/components/ekub';
import { formatMoney, humanizeCode } from '@digital-ekub/web-kit/format';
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
const LIVE = ['TRIALING', 'ACTIVE', 'PAST_DUE'];
/** Price over a year: a bigger plan costs more over a year, whatever its billing interval. */
const perYear = (p: { price: { amount: string }; billingInterval: string }) =>
  (Number(p.price.amount) * 12) / (MONTHS[p.billingInterval] ?? 1);
const birr = (amount: string) => formatMoney({ amount, currency: 'ETB' });

/** The organizer's plan: what it allows, the other plans, and what was paid for them. */
export default function Subscription() {
  const t = useT();
  const mine = useApi('/api/v1/subscriptions/me');
  const plans = useApi('/api/v1/subscription-plans');
  const invoices = useApi('/api/v1/invoices');
  const transfers = useApi('/api/v1/manual-payments');
  const checking = new Set(
    (transfers.data?.data ?? []).filter((x) => x.status === 'PENDING').map((x) => x.targetId),
  );
  /** A transfer for this subscription's open invoice is being checked. */
  const waitingTransfer = (subscriptionId: string) =>
    (invoices.data ?? []).some((i) => i.subscriptionId === subscriptionId && checking.has(i.id));
  return (
    <div className="narrow-page">
      <PageHead title={t('Subscription')} />
      <Async q={mine} lines={4}>
        {({ subscription: s, entitlements: e, companyCommission: rate }) => (
          <section className="panel plan" aria-labelledby="plan-title">
            <h2 id="plan-title">{s?.plan.name ?? t('{tier} plan', { tier: humanizeCode(e.tier) })}</h2>
            <p>
              {t('Run up to {groups} Ekubs at a time, with up to {members} members in each.', {
                groups: e.maxActiveGroups,
                members: e.maxMembersPerGroup,
              })}
            </p>
            {e.maxPotPerRound && (
              <p>
                {t('Each round’s pot can be up to {pot} when members pay you or each winner.', {
                  pot: formatMoney(e.maxPotPerRound),
                })}
              </p>
            )}
            {rate && (
              <p>
                {t('Ekubs paid through Digital Ekub’s account: {rate} commission on each pot.', {
                  rate: rate.label,
                })}
              </p>
            )}
            {s && s.status === 'PENDING' && (
              <Notice tone="warn" role="status">
                {waitingTransfer(s.id)
                  ? t(
                      'We are checking your transfer. {plan} starts when it is confirmed, and its time counts from that day.',
                      {
                        plan: s.plan.name,
                      },
                    )
                  : t('{plan} starts when it is paid, and its time counts from that day.', {
                      plan: s.plan.name,
                    })}
              </Notice>
            )}
            {s && s.status !== 'PENDING' && (
              <>
                <p className="muted">
                  <StatusBadge value={s.status} />{' '}
                  {t(s.cancelAtPeriodEnd ? 'Ends {date}' : 'Renews {date}', {
                    date: formatDay(s.currentPeriodEnd),
                  })}
                </p>
                {!s.cancelAtPeriodEnd && (
                  <Action opKey="POST /api/v1/subscriptions/me/cancel" label={t('Cancel subscription')} />
                )}
              </>
            )}
          </section>
        )}
      </Async>
      <h2 className="part">{t('Plans')}</h2>
      <Async
        q={plans}
        empty={(d) => d.length === 0}
        emptyState={{
          icon: 'card',
          title: t('No other plans right now'),
          body: t('You keep the plan above.'),
        }}
      >
        {(rows) => {
          const sub = mine.data?.subscription ?? null;
          const live = sub && LIVE.includes(sub.status) ? sub : null;
          const sorted = [...rows].sort((a, b) => perYear(a) - perYear(b));
          const next = live ? sorted.find((p) => perYear(p) > perYear(live.plan)) : undefined;
          const biggestPot = Math.max(0, ...sorted.map((p) => Number(limitsOf(p).maxPotPerRound ?? 0)));
          return (
            <div className="plans">
              {sorted.map((p) => (
                <PlanCard
                  key={p.id}
                  plan={p}
                  sub={sub}
                  live={live}
                  isNext={next?.id === p.id}
                  biggestPot={biggestPot}
                />
              ))}
            </div>
          );
        }}
      </Async>
      {(invoices.data?.length ?? 0) > 0 && (
        <Card title={t('Invoices')}>
          <ul className="list">
            {invoices.data!.map((i) => (
              <li key={i.id} className="list-row no-lead">
                <span className="list-main">
                  <span className="list-title">{i.number}</span>
                  <span className="list-meta">
                    {i.paidAt
                      ? t('Paid {date}', { date: formatDue(i.paidAt) })
                      : t('Due {date}', { date: formatDue(i.dueAt) })}
                  </span>
                </span>
                <span className="row-end">
                  <Money value={i.total} />
                  {checking.has(i.id) ? (
                    <span className="badge warn">{t('Being checked')}</span>
                  ) : (
                    <StatusBadge value={i.status} />
                  )}
                </span>
                {i.status === 'OPEN' && !checking.has(i.id) && <SentIt invoiceId={i.id} total={i.total} />}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <MyTransfers />
    </div>
  );
}

type Plan = Data<'/api/v1/subscription-plans'>[number];
type Sub = NonNullable<Data<'/api/v1/subscriptions/me'>['subscription']>;
type Limits = {
  maxActiveGroups?: number;
  maxMembersPerGroup?: number;
  maxPotPerRound?: string;
  publicGroups?: boolean;
  reports?: boolean;
};
const limitsOf = (p: Plan) => (p.limits ?? {}) as Limits;

/**
 * One plan: the price, then what it gives, one line each, in the same order on every card so plans
 * compare across. The biggest pot a round has a bar, measured against the largest plan's.
 */
function PlanCard({
  plan: p,
  sub,
  live,
  isNext,
  biggestPot,
}: {
  plan: Plan;
  sub: Sub | null;
  live: Sub | null;
  isNext: boolean;
  biggestPot: number;
}) {
  const t = useT();
  const limits = limitsOf(p);
  const current = sub?.plan.id === p.id;
  const waiting = current && sub?.status === 'PENDING';
  const bigger = !live || perYear(p) > perYear(live.plan);
  const pot = limits.maxPotPerRound ? Number(limits.maxPotPerRound) : null;
  const tag = waiting
    ? t('Waiting for payment')
    : current
      ? t('Your plan')
      : isNext
        ? t('Next step up')
        : null;
  return (
    <section
      className={`panel plan-card${current ? ' is-current' : ''}${isNext ? ' is-next' : ''}`}
      aria-label={p.name}
    >
      <header className="plan-head">
        <h3>{p.name}</h3>
        {tag && <span className="plan-tag">{tag}</span>}
      </header>
      <p className="plan-price">
        <Money value={p.price} size="lg" /> <span>{t(EVERY[p.billingInterval] ?? '')}</span>
      </p>
      <dl className="plan-gets">
        {limits.maxActiveGroups !== undefined && (
          <div>
            <dt>{t('Ekubs at a time')}</dt>
            <dd className="num">{limits.maxActiveGroups}</dd>
          </div>
        )}
        {limits.maxMembersPerGroup !== undefined && (
          <div>
            <dt>{t('Members in each')}</dt>
            <dd className="num">{limits.maxMembersPerGroup}</dd>
          </div>
        )}
        <div className="plan-pot">
          <dt>{t('Biggest pot a round')}</dt>
          <dd className="num">{pot === null ? t('No limit') : birr(limits.maxPotPerRound!)}</dd>
          <span className="pot-scale" aria-hidden="true">
            <span
              style={{
                width: `${pot === null || biggestPot === 0 ? 100 : Math.max(6, (pot / biggestPot) * 100)}%`,
              }}
            />
          </span>
        </div>
        {p.companyCommission && (
          <div>
            <dt>{t('Commission, Ekubs paid through Digital Ekub')}</dt>
            <dd className="num">{p.companyCommission.label}</dd>
          </div>
        )}
        {limits.publicGroups !== undefined && (
          <div>
            <dt>{t('Public Ekubs on Discover')}</dt>
            <dd>{limits.publicGroups ? t('Yes') : t('No')}</dd>
          </div>
        )}
        {limits.reports !== undefined && (
          <div>
            <dt>{t('Reports')}</dt>
            <dd>{limits.reports ? t('Yes') : t('No')}</dd>
          </div>
        )}
      </dl>
      {current ? null : bigger ? (
        <div className="plan-actions">
          {live && <p className="hint">{t('The unused days of your plan come off the price.')}</p>}
          <PayWithWallet
            planId={p.id}
            price={p.price}
            label={live ? t('Upgrade to {name}', { name: p.name }) : t('Choose {name}', { name: p.name })}
          />
          <ByTransfer planId={p.id} />
        </div>
      ) : (
        <p className="hint">{t('You can move to this plan when yours ends.')}</p>
      )}
    </section>
  );
}

/** Pay for a plan from a wallet: one of the saved numbers, or another one typed in. */
function PayWithWallet({
  planId,
  price,
  label,
}: {
  planId: string;
  price: { amount: string; currency: string };
  label: string;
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
      <button type="button" className="primary" onClick={() => setOpen(true)}>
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

/** An open invoice: "I sent it" for a transfer already made. */
function SentIt({ invoiceId, total }: { invoiceId: string; total: { amount: string; currency: string } }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <div className="row-panel">
        <button type="button" className="small" onClick={() => setOpen(true)}>
          {t('I paid by transfer')}
        </button>
      </div>
    );
  }
  return (
    <div className="row-panel">
      <PayByTransfer purpose="SUBSCRIPTION_INVOICE" targetId={invoiceId} amount={total} />
    </div>
  );
}
