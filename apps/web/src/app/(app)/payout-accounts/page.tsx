'use client';

import { useState } from 'react';
import { Action, Async, Card, Icon, Notice, PageHead } from '@/components/ui';
import { formatDue } from '@/components/ekub';
import { useMe } from '@/components/Providers';
import { PayoutAccountForm } from '@/components/PayoutAccountForm';
import { ProviderLogo } from '@/components/ProviderLogo';
import { useApi } from '@/lib/api';
import { providerName } from '@/lib/form-copy';

/** Where the pot goes. Adding or removing an account asks for the PIN (docs/10 §2). */
export default function PayoutAccounts() {
  const me = useMe();
  const q = useApi('/api/v1/users/me/payout-accounts');
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const holder = [me.profile?.givenName, me.profile?.fatherName].filter(Boolean).join(' ');
  return (
    <div className="narrow-page">
      <PageHead
        title="Payout accounts"
        sub="Where we send the pot when it is your turn. For your safety a new account waits a short time before its first payout."
      />
      {added && (
        <Notice tone="good" role="status">
          Account added.
        </Notice>
      )}
      <Card>
        <Async
          q={q}
          empty={(d) => d.length === 0}
          emptyState={{
            icon: 'bank',
            title: 'No account yet',
            body: 'Add your telebirr, M-Pesa, CBE Birr or bank account.',
          }}
        >
          {(rows) => (
            <ul className="list" data-guide="accounts">
              {rows.map((a) => (
                <li key={a.id} className="list-row">
                  <ProviderLogo code={a.providerCode} />
                  <span className="list-main">
                    <span className="list-title">
                      {providerName(a.providerCode)}
                      {a.isDefault && <span className="badge gold">Receives your pots</span>}
                    </span>
                    <span className="list-meta">
                      <span className="num">{a.accountIdentifierMasked}</span>
                      <span>{a.accountHolderName}</span>
                      {a.status === 'PENDING_COOLDOWN' && a.cooldownUntil && (
                        <span>Ready {formatDue(a.cooldownUntil)}</span>
                      )}
                      {a.nameMatchStatus === 'MISMATCH' && (
                        <span className="late">The name does not match your ID</span>
                      )}
                    </span>
                  </span>
                  <span className="list-end">
                    <Action
                      opKey="DELETE /api/v1/users/me/payout-accounts/{id}"
                      params={{ id: a.id }}
                      label="Remove"
                    />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Async>
      </Card>
      {adding ? (
        <PayoutAccountForm
          holderName={holder}
          first={q.data?.length === 0}
          onCancel={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            setAdded(true);
          }}
        />
      ) : (
        <button
          className="primary"
          data-guide="add-account"
          onClick={() => {
            setAdded(false);
            setAdding(true);
          }}
        >
          <Icon name="plus" /> Add an account
        </button>
      )}
    </div>
  );
}
