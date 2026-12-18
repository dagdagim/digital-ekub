'use client';

import { Action, Async, Card, PageHead, Rows } from '@/components/ui';
import { useApi } from '@/lib/api';

/** Where payouts are sent. Adding or removing one asks for the PIN (docs/10 §2). */
export default function PayoutAccounts() {
  const q = useApi('/api/v1/users/me/payout-accounts');
  return (
    <>
      <PageHead
        title="Payout accounts"
        sub="A new account has a short cool-down before payouts can go to it."
      />
      <Card>
        <Async q={q} empty={(d) => d.length === 0}>
          {(rows) => (
            <Rows
              rows={rows}
              columns={[
                'providerCode',
                'accountIdentifierMasked',
                'accountHolderName',
                'nameMatchStatus',
                'status',
                'cooldownUntil',
                'isDefault',
              ]}
            />
          )}
        </Async>
        <div className="page-actions">
          <Action opKey="POST /api/v1/users/me/payout-accounts" label="Add an account" />
          <Action opKey="DELETE /api/v1/users/me/payout-accounts/{id}" label="Remove an account" />
        </div>
      </Card>
    </>
  );
}
