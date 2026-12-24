'use client';

import { useState } from 'react';
import { formatDay } from '@/components/ekub';
import { PayByTransfer } from '@/components/PayByTransfer';
import { Card, Money, Notice } from '@/components/ui';
import { errorText, useApi, useCommand, type Data } from '@/lib/api';
import { featuredTotal } from '@/lib/transfer';
import { useT } from '@/i18n/I18n';

type Group = Data<'/api/v1/ekubs/{id}'>;

/**
 * A public Ekub's organizer can have it shown first on Discover for some days, paid by transfer
 * to Digital Ekub; it starts once staff confirm the money arrived.
 */
export function FeaturedCard({ g }: { g: Group }) {
  const t = useT();
  const q = useApi('/api/v1/ekubs/{id}/featured', { params: { id: g.id } });
  const [days, setDays] = useState(7);
  const ask = useCommand('post', '/api/v1/ekubs/{id}/featured', {
    invalidates: ['/api/v1/ekubs/{id}/featured'],
  });
  const d = q.data;
  if (!d) return null;
  const active = d.listings.find((l) => l.status === 'ACTIVE');
  const waiting = d.listings.find((l) => l.status === 'AWAITING_PAYMENT');
  const recruiting = g.status === 'RECRUITING';
  if (!active && !waiting && (!d.price || !recruiting)) return null;
  const checking = waiting?.payments.find((p) => p.status === 'PENDING');
  const refused = waiting?.payments.find((p) => p.status === 'REJECTED');
  const fresh = ask.data;
  const total = d.price ? featuredTotal(d.price.perDay.amount, days) : null;

  return (
    <Card id="featured" title={t('Show it first on Discover')} className="featured-card">
      {active && (
        <p>
          <span className="badge good">{t('Featured')}</span>{' '}
          {active.endsAt
            ? t('Shown first on Discover until {date}.', { date: formatDay(active.endsAt) })
            : t('Shown first on Discover.')}
        </p>
      )}
      {fresh ? (
        <PayByTransfer
          purpose="FEATURED_LISTING"
          targetId={fresh.listing.id}
          amount={fresh.listing.amount}
          accounts={fresh.payTo}
        />
      ) : waiting ? (
        checking ? (
          <Notice tone="info" role="status">
            {t('We are checking your transfer of')} <Money value={waiting.amount} />{' '}
            {t('for {n} days. It starts once it is confirmed.', { n: waiting.days })}
          </Notice>
        ) : (
          <>
            <p>
              {t('{n} days for', { n: waiting.days })} <Money value={waiting.amount} />,{' '}
              {t('waiting for your transfer.')}
            </p>
            {refused?.rejectionReason && (
              <Notice tone="bad">
                {t('Your last transfer was not accepted: {reason}', { reason: refused.rejectionReason })}
              </Notice>
            )}
            <PayByTransfer purpose="FEATURED_LISTING" targetId={waiting.id} amount={waiting.amount} />
          </>
        )
      ) : (
        d.price &&
        recruiting && (
          <form
            className="stack tight"
            onSubmit={(e) => {
              e.preventDefault();
              if (total) ask.mutate({ params: { id: g.id }, body: { days } });
            }}
          >
            <p className="muted">
              {t('More people see it first.')} <Money value={d.price.perDay} />{' '}
              {t('a day, paid by bank or wallet transfer.')}
            </p>
            <div className="field">
              <label htmlFor="featured-days">{t('For how many days')}</label>
              <input
                id="featured-days"
                type="number"
                inputMode="numeric"
                min={1}
                max={d.price.maxDays}
                value={days}
                onChange={(e) =>
                  setDays(Math.max(1, Math.min(d.price!.maxDays, Number(e.target.value) || 1)))
                }
              />
            </div>
            {total && (
              <p>
                {t('Total:')} <Money value={{ amount: total, currency: d.price.perDay.currency }} />
              </p>
            )}
            {ask.error && (
              <Notice tone="bad" role="alert">
                {errorText(ask.error)}
              </Notice>
            )}
            <div className="form-actions">
              <button
                type="submit"
                className={`primary ${ask.isPending ? 'busy' : ''}`}
                disabled={!total || ask.isPending}
              >
                {t('Continue to payment')}
              </button>
            </div>
          </form>
        )
      )}
    </Card>
  );
}
