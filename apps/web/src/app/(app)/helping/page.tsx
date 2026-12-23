'use client';

import { useState } from 'react';
import { Async, Card, EmptyState, Notice, PageHead } from '@/components/ui';
import { formatDay } from '@/components/ekub';
import { useActingFor, useSwitchAccount, RELATIONSHIP_TEXT } from '@/lib/acting';
import { errorText, useApi, useCommand, type Data } from '@/lib/api';

type Relationship = Data<'/api/v1/proxies'>['helping'][number];

/**
 * Helping a relative: an older parent or someone without a smartphone keeps their own account,
 * and a trusted relative pays and follows their Ekubs for them. The member agrees with a code
 * sent to their phone, and either of them can end it at any time.
 */
export default function Helping() {
  const q = useApi('/api/v1/proxies');
  const acting = useActingFor();
  if (acting) {
    return (
      <>
        <PageHead title="Help a relative" />
        <Notice tone="info">Go back to your own account to change who you help.</Notice>
      </>
    );
  }
  return (
    <>
      <PageHead
        title="Help a relative"
        sub="Pay and follow Ekubs for a parent or relative, from your own phone or computer. They agree with a code we send them."
      />
      <Async q={q} lines={4}>
        {(d) => {
          const helping = d.helping.filter((r) => r.status !== 'REVOKED');
          const helpedBy = d.helpedBy.filter((r) => r.status === 'ACTIVE');
          return (
            <div className="grid-2">
              <div>
                <Card title="People I help">
                  {helping.length ? (
                    <ul className="helping-list">
                      {helping.map((r) => (
                        <HelpingRow key={r.id} r={r} />
                      ))}
                    </ul>
                  ) : (
                    <EmptyState title="Nobody yet" body="Add the first person below." />
                  )}
                </Card>
                <AskToHelp />
              </div>
              <Card title="People who help me">
                {helpedBy.length ? (
                  <ul className="helping-list">
                    {helpedBy.map((r) => (
                      <HelperRow key={r.id} r={r} />
                    ))}
                  </ul>
                ) : (
                  <p className="hint">Nobody acts for you. If a relative asks, you get a code by SMS.</p>
                )}
              </Card>
            </div>
          );
        }}
      </Async>
    </>
  );
}

function HelpingRow({ r }: { r: Relationship }) {
  const switchTo = useSwitchAccount();
  const revoke = useCommand('post', '/api/v1/proxies/{id}/revoke', { invalidates: ['/api/v1/proxies'] });
  const [sure, setSure] = useState(false);
  return (
    <li>
      <div>
        <strong>{r.member.name}</strong>
        <span className="hint">
          {' '}
          · {RELATIONSHIP_TEXT[r.relationship]}{' '}
          {r.member.phoneMasked && <span className="num">· {r.member.phoneMasked}</span>}
        </span>
      </div>
      {r.status === 'PENDING_CONSENT' ? (
        <p className="hint">Waiting for their code. Ask again below if it expired.</p>
      ) : (
        <div className="row-links">
          <button
            type="button"
            className="primary small"
            onClick={() => switchTo({ userId: r.member.userId, name: r.member.name })}
          >
            Act for {r.member.name}
          </button>
          {sure ? (
            <button
              type="button"
              className="link danger"
              disabled={revoke.isPending}
              onClick={() => revoke.mutate({ params: { id: r.id } })}
            >
              Yes, stop helping
            </button>
          ) : (
            <button type="button" className="link" onClick={() => setSure(true)}>
              Stop helping
            </button>
          )}
        </div>
      )}
      {revoke.error && <span className="field-error">{errorText(revoke.error)}</span>}
    </li>
  );
}

function HelperRow({ r }: { r: Relationship }) {
  const revoke = useCommand('post', '/api/v1/proxies/{id}/revoke', { invalidates: ['/api/v1/proxies'] });
  return (
    <li>
      <div>
        <strong>{r.proxy.name}</strong>
        <span className="hint">
          {' '}
          · since {r.consentedAt ? formatDay(r.consentedAt) : formatDay(r.createdAt)}
        </span>
      </div>
      <button
        type="button"
        className={`small ${revoke.isPending ? 'busy' : ''}`}
        disabled={revoke.isPending}
        onClick={() => revoke.mutate({ params: { id: r.id } })}
      >
        Remove
      </button>
      {revoke.error && <span className="field-error">{errorText(revoke.error)}</span>}
    </li>
  );
}

function AskToHelp() {
  const [phone, setPhone] = useState('');
  const [relationship, setRelationship] = useState<Relationship['relationship']>('PARENT');
  const [code, setCode] = useState('');
  const ask = useCommand('post', '/api/v1/proxies', { invalidates: ['/api/v1/proxies'] });
  const confirm = useCommand('post', '/api/v1/proxies/{id}/confirm', {
    invalidates: ['/api/v1/proxies'],
    onSuccess: () => {
      ask.reset();
      setPhone('');
      setCode('');
    },
  });
  const pending = ask.data;

  if (pending) {
    return (
      <Card title="Their code">
        <form
          className="stack tight"
          onSubmit={(e) => {
            e.preventDefault();
            if (!/^\d{6}$/.test(code)) return;
            confirm.mutate({ params: { id: pending.id }, body: { challengeId: pending.challengeId, code } });
          }}
        >
          <p className="hint">
            We sent a 6-digit code to their phone. Ask them for it, and only if they agree that you help them.
          </p>
          <div className="field">
            <label htmlFor="proxy-code">Their code</label>
            <input
              id="proxy-code"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
          </div>
          {confirm.error && (
            <Notice tone="bad" role="alert">
              {errorText(confirm.error)}
            </Notice>
          )}
          <div className="form-actions">
            <button
              type="submit"
              className={`primary ${confirm.isPending ? 'busy' : ''}`}
              disabled={code.length !== 6 || confirm.isPending}
            >
              Confirm
            </button>
            <button type="button" onClick={() => ask.reset()}>
              Cancel
            </button>
          </div>
        </form>
      </Card>
    );
  }
  return (
    <Card title="Help someone new">
      <form
        className="stack tight"
        onSubmit={(e) => {
          e.preventDefault();
          if (!phone.trim()) return;
          ask.mutate({ body: { memberPhone: phone.trim(), relationship } });
        }}
      >
        <div className="field">
          <label htmlFor="proxy-phone">Their phone number</label>
          <input
            id="proxy-phone"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            placeholder="09… or +2519…"
            maxLength={20}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <span className="hint">They must already have a Digital Ekub account.</span>
        </div>
        <div className="field">
          <label htmlFor="proxy-relationship">They are</label>
          <select
            id="proxy-relationship"
            value={relationship}
            onChange={(e) => setRelationship(e.target.value as Relationship['relationship'])}
          >
            {Object.entries(RELATIONSHIP_TEXT).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        {ask.error && (
          <Notice tone="bad" role="alert">
            {errorText(ask.error)}
          </Notice>
        )}
        <div className="form-actions">
          <button type="submit" className={`primary ${ask.isPending ? 'busy' : ''}`} disabled={ask.isPending}>
            Send them a code
          </button>
        </div>
      </form>
    </Card>
  );
}
