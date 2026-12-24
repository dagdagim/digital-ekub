'use client';

import { useState } from 'react';
import { formatDay } from '@/components/ekub';
import { PayByTransfer } from '@/components/PayByTransfer';
import { Card, Money, Notice } from '@/components/ui';
import { errorText, useApi, useCommand, type Data } from '@/lib/api';
import { featuredTotal } from '@/lib/transfer';

type Group = Data<'/api/v1/ekubs/{id}'>;

/**
 * A public Ekub's organizer can have it shown first on Discover for some days, paid by transfer
 * to Digital Ekub; it starts once staff confirm the money arrived.
 */
export function FeaturedCard({ g }: { g: Group }) {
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
    <Card id="featured" title="Show it first on Discover" className="featured-card">
      {active && (
        <p>
          <span className="badge good">Featured</span> Shown first on Discover
          {active.endsAt ? ` until ${formatDay(active.endsAt)}` : ''}.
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
            We are checking your transfer of <Money value={waiting.amount} /> for {waiting.days} days. It
            starts once it is confirmed.
          </Notice>
        ) : (
          <>
            <p>
              {waiting.days} days for <Money value={waiting.amount} />, waiting for your transfer.
            </p>
            {refused?.rejectionReason && (
              <Notice tone="bad">Your last transfer was not accepted: {refused.rejectionReason}</Notice>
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
              More people see it first. <Money value={d.price.perDay} /> a day, paid by bank or wallet
              transfer.
            </p>
            <div className="field">
              <label htmlFor="featured-days">For how many days</label>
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
                Total: <Money value={{ amount: total, currency: d.price.perDay.currency }} />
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
                Continue to payment
              </button>
            </div>
          </form>
        )
      )}
    </Card>
  );
}
