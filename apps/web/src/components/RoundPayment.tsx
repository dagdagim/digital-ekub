'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ApiError } from '@digital-ekub/web-kit/client';
import { EVIDENCE, formatDue } from '@/components/ekub';
import { FilePicker } from '@/components/FilePicker';
import { ProviderLogo } from '@/components/ProviderLogo';
import { PaymentResult } from '@/components/results';
import { Action, Async, Card, Icon, Money, Notice, PageHead } from '@/components/ui';
import { errorText, useApi, useCommand, type Data } from '@/lib/api';
import { providerName } from '@/lib/form-copy';
import { CONTRIBUTION_ACTIONS } from '@/lib/operations';
import { cleanReference, localNow, TRANSFER_ERRORS } from '@/lib/transfer';
import { useT, type T } from '@/i18n/I18n';
import { msg } from '@/i18n/translate';
import { roundState, STATE_LABEL, type RoundState } from '@/lib/round-state';
import { roundAndPayment } from '@/lib/cadence';

type Obligation = Data<'/api/v1/contributions/{id}'>;
type Account = Obligation['receivingAccounts'][number];

const STATE_ICON: Record<RoundState, 'calendar' | 'coins' | 'alert' | 'clock' | 'x' | 'check'> = {
  soon: 'calendar',
  due: 'coins',
  late: 'alert',
  sending: 'clock',
  waiting: 'clock',
  refused: 'x',
  paid: 'check',
};

/** Who looks at a payment made outside the app and confirms it. */
const CHECKER: Record<string, string> = {
  RECIPIENT_DIRECT: msg('The member who receives this round'),
  ORGANIZER: msg('The organizer'),
  COMPANY: msg('Digital Ekub staff'),
  PLATFORM: msg('Digital Ekub'),
};

/** The same people, inside a sentence ("send the money to …"). */
const PAY_TO: Record<string, string> = {
  RECIPIENT_DIRECT: msg('the member who receives this round'),
  ORGANIZER: msg('the organizer'),
  COMPANY: msg('Digital Ekub'),
  PLATFORM: msg('Digital Ekub'),
};

/** Whose account it is, above the number. */
const OWNER: Record<string, string> = {
  ORGANIZER: msg('The organizer’s account'),
  RECIPIENT: msg('The account of this round’s receiver'),
  COMPANY: msg('Digital Ekub’s account'),
};

/** The person (or team) who checks this payment arrived and approves it, by name when it is one. */
function checkerName(c: Obligation, t: T): string {
  const k = c.checker;
  if (!k) return t(CHECKER[c.collector] ?? CHECKER.ORGANIZER!);
  if (k.role === 'PLATFORM') return t('Digital Ekub staff');
  if (k.role === 'MEMBER') return t('Another member of the Ekub');
  if (k.displayName) {
    return k.role === 'ORGANIZER'
      ? t('{name}, the organizer', { name: k.displayName })
      : t('{name}, who receives this round', { name: k.displayName });
  }
  return t(CHECKER[k.role === 'RECIPIENT' ? 'RECIPIENT_DIRECT' : k.role] ?? CHECKER.ORGANIZER!);
}

const isZero = (amount: string) => /^0+(\.0+)?$/.test(amount);

/** A round's payment: the bill, how to pay it, and what happens after. */
export function RoundView({ c, id }: { c: Obligation; id: string }) {
  const t = useT();
  const [showReceipt, setShowReceipt] = useState(false);
  const state = roundState(c);
  const outside = c.operatingMode === 'TRACKING';
  const checker = checkerName(c, t);
  const payActions = c.allowedActions.filter(
    (a) => CONTRIBUTION_ACTIONS[a] && a !== 'RECORD_OFF_PLATFORM_PAYMENT',
  );
  const canRecord = c.allowedActions.includes('RECORD_OFF_PLATFORM_PAYMENT');
  return (
    <>
      <PageHead
        title={roundAndPayment(t, c)}
        back={{ href: '/contributions', label: t('Payments') }}
        sub={<Link href={`/ekubs/${c.group.id}`}>{c.group.name}</Link>}
      />
      <section className={`bill is-${state}`} aria-labelledby="bill-amount">
        <header className="bill-head">
          <span className="bill-tag">
            <Icon name={STATE_ICON[state]} size={14} />
            {t(STATE_LABEL[state])}
          </span>
        </header>
        <p className="bill-amount" id="bill-amount">
          <span className="sr-only">{state === 'paid' ? t('You paid') : t('You pay')} </span>
          <Money value={c.totalDue} size="xl" />
        </p>
        <dl className="bill-facts">
          {state === 'paid' ? (
            <Fact name={t('Paid on')}>{formatDue(c.settledAt ?? c.settlement?.paidAt ?? c.dueAt)}</Fact>
          ) : (
            <>
              {state === 'soon' && <Fact name={t('You can pay from')}>{formatDue(c.opensAt)}</Fact>}
              <Fact
                name={state === 'late' ? t('Was due') : t('Pay by')}
                tone={state === 'late' ? 'bad' : undefined}
              >
                {formatDue(c.dueAt)}
              </Fact>
              {state !== 'late' && <Fact name={t('Late after')}>{formatDue(c.graceEndsAt)}</Fact>}
            </>
          )}
          {!isZero(c.lateFeeDue.amount) && (
            <Fact name={t('Late fee, included')} tone="bad">
              <Money value={c.lateFeeDue} />
            </Fact>
          )}
        </dl>
        {state === 'soon' && (
          <p className="bill-note">
            {c.paymentsPerRound > 1
              ? t('Paying opens on {date}. We remind you before it is due.', { date: formatDue(c.opensAt) })
              : t('Paying opens when round {n} starts. We remind you before it is due.', {
                  n: c.roundNumber,
                })}
          </p>
        )}
        {state === 'waiting' && c.settlement && (
          <p className="bill-note">
            {t(
              'You said you sent it on {date}. {who} checks it, usually within a day, and we send you a message.',
              {
                date: formatDue(c.settlement.paidAt),
                who: checker,
              },
            )}
          </p>
        )}
        {state === 'sending' && (
          <p className="bill-note">{t('Your payment is on its way. This page updates by itself.')}</p>
        )}
        {state === 'refused' && c.settlement?.rejectionReason && (
          <p className="bill-note bad">
            <strong>{t('Why it was not accepted:')}</strong> {c.settlement.rejectionReason}
          </p>
        )}
        {state === 'paid' && c.settlement && (
          <p className="bill-note">{t(EVIDENCE[c.settlement.evidenceClass] ?? '')}</p>
        )}
        {c.allowedActions.includes('VIEW_RECEIPT') && (
          <button
            className="bill-receipt"
            onClick={() => setShowReceipt((s) => !s)}
            aria-expanded={showReceipt}
          >
            <Icon name="receipt" /> {showReceipt ? t('Hide receipt') : t('Show receipt')}
          </button>
        )}
      </section>
      {showReceipt && <Receipt id={id} />}

      {outside && !c.ownShare && state !== 'paid' && state !== 'soon' && (
        <Steps state={state} checker={checker} />
      )}

      {state !== 'paid' && payActions.length > 0 && (
        <Card
          title={t('Pay')}
          description={t(
            'Pay from your mobile wallet. It is confirmed at once: no receipt or screenshot needed.',
          )}
        >
          <div className="stack tight fit">
            {payActions.map((a, i) => (
              <Action
                key={a}
                opKey={CONTRIBUTION_ACTIONS[a]!.op}
                params={{ id }}
                label={t(CONTRIBUTION_ACTIONS[a]!.label)}
                primary={i === 0}
                doneText={t('Payment started.')}
                copy={
                  a === 'PAY' && c.paymentOptions.length > 0
                    ? {
                        fields: {
                          providerCode: {
                            label: t('Pay with'),
                            options: c.paymentOptions.map((o) => [o.providerCode, o.displayName] as const),
                          },
                        },
                      }
                    : undefined
                }
                renderResult={a === 'PAY' ? (r) => <PaymentResult result={r} /> : undefined}
              />
            ))}
          </div>
        </Card>
      )}
      {canRecord && c.ownShare && <OwnShare c={c} id={id} />}
      {canRecord && !c.ownShare && <SendOutside c={c} id={id} checker={checker} />}
    </>
  );
}

function Fact({ name, tone, children }: { name: string; tone?: 'bad'; children: React.ReactNode }) {
  return (
    <div className={tone}>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Send, say so, get it checked: where this payment is in those three steps. */
function Steps({ state, checker }: { state: RoundState; checker: string }) {
  const t = useT();
  const at = state === 'waiting' || state === 'sending' ? 2 : 0;
  const steps = [t('Send the money'), t('Tell us you sent it'), t('{who} checks it', { who: checker })];
  return (
    <ol className="pay-steps" aria-label={t('How paying works')}>
      {steps.map((s, i) => (
        <li
          key={s}
          className={i < at ? 'done' : i === at ? 'now' : undefined}
          aria-current={i === at ? 'step' : undefined}
        >
          <span className="pay-step-dot">{i < at ? <Icon name="check" size={12} /> : i + 1}</span>
          <span>{s}</span>
        </li>
      ))}
    </ol>
  );
}

function sendError(e: unknown, t: T): string {
  if (e instanceof ApiError && TRANSFER_ERRORS[e.problem.code]) return t(TRANSFER_ERRORS[e.problem.code]!);
  return errorText(e);
}

const CASH = 'CASH';
const METHODS: ReadonlyArray<readonly [string, string]> = [
  [CASH, msg('Cash, by hand')],
  ['MOBILE_MONEY_P2P', msg('Mobile money')],
  ['BANK_TRANSFER', msg('Bank transfer')],
];

/**
 * Paying outside the app: where to send the money (with the number to copy), then "I sent it"
 * with the transaction ID or a screenshot. Someone the member knows checks it and confirms.
 */
function SendOutside({ c, id, checker }: { c: Obligation; id: string; checker: string }) {
  const t = useT();
  const accounts = c.receivingAccounts;
  const cashAllowed = c.collector !== 'COMPANY';
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string>(accounts.length === 1 ? accounts[0]!.id : '');
  const [method, setMethod] = useState<string>(accounts.length ? '' : CASH);
  const [paidAt, setPaidAt] = useState(localNow());
  const [reference, setReference] = useState('');
  const [fileId, setFileId] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const record = useCommand('post', '/api/v1/contributions/{id}/off-platform', {
    invalidates: ['/api/v1/contributions/{id}', '/api/v1/contributions'],
  });
  const account: Account | undefined = accounts.find((a) => a.id === picked);
  const cash = !account && method === CASH;
  const proof = cash || cleanReference(reference).length >= 4 || fileId !== null;
  const ready = (account || method) && proof;

  if (record.isSuccess) {
    return (
      <Notice tone="good" role="status">
        {t('Thank you. {who} checks it and confirms. We send you a message when it is done.', {
          who: checker,
        })}
      </Notice>
    );
  }
  return (
    <Card
      title={accounts.length ? t('Send it to') : t('How to pay')}
      description={
        accounts.length ? (
          <>
            {t('Send exactly')} <Money value={c.totalDue} />{' '}
            {t('to one of these accounts. Copy the number into your bank or wallet app.')}
          </>
        ) : (
          t('Give or send the money to {who}, as your Ekub agreed. Then tell us here.', {
            who: t(PAY_TO[c.collector] ?? PAY_TO.ORGANIZER!),
          })
        )
      }
    >
      {accounts.length > 0 && (
        <ul className="send-to">
          {accounts.map((a) => (
            <li key={a.id}>
              <ProviderLogo code={a.providerCode} />
              <span className="send-to-main">
                <span className="send-to-owner">{t(OWNER[a.owner] ?? '')}</span>
                <span className="send-to-name">{providerName(a.providerCode)}</span>
                <span className="send-to-number num">{a.accountNumber}</span>
                <span className="send-to-holder">{a.accountName}</span>
              </span>
              <button
                type="button"
                className="small"
                onClick={() =>
                  void navigator.clipboard?.writeText(a.accountNumber).then(() => setCopied(a.id))
                }
                aria-label={t('Copy {number}', { number: a.accountNumber })}
              >
                <Icon name={copied === a.id ? 'check' : 'copy'} size={14} />{' '}
                {copied === a.id ? t('Copied') : t('Copy')}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="send-checker">
        <Icon name="shield" size={14} />{' '}
        {t('{who} checks that the money arrived and approves your payment.', { who: checker })}
      </p>
      {!open ? (
        <button type="button" className="primary send-cta" onClick={() => setOpen(true)}>
          <Icon name="send" /> {t('I sent it')}
        </button>
      ) : (
        <form
          className="stack send-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!ready) return;
            const ref = cleanReference(reference);
            record.mutate({
              params: { id },
              body: {
                paidAt: new Date(paidAt).toISOString(),
                ...(account
                  ? { providerCode: account.providerCode, amount: c.totalDue.amount }
                  : { method: method as 'CASH' | 'MOBILE_MONEY_P2P' | 'BANK_TRANSFER' }),
                ...(!cash && ref ? { externalReference: ref } : {}),
                ...(!cash && fileId ? { evidenceFileId: fileId } : {}),
              },
            });
          }}
        >
          {(accounts.length > 1 || (accounts.length > 0 && cashAllowed)) && (
            <fieldset className="choice">
              <legend>{t('Where did you send it?')}</legend>
              <div className="choice-row">
                {accounts.map((a) => (
                  <label key={a.id} className={picked === a.id ? 'selected' : undefined}>
                    <input
                      type="radio"
                      name="sent-to"
                      checked={picked === a.id}
                      onChange={() => {
                        setPicked(a.id);
                        setMethod('');
                      }}
                    />
                    <span className="sent-opt">
                      <ProviderLogo code={a.providerCode} />
                      {providerName(a.providerCode)}
                    </span>
                  </label>
                ))}
                {cashAllowed && (
                  <label className={method === CASH ? 'selected' : undefined}>
                    <input
                      type="radio"
                      name="sent-to"
                      checked={method === CASH}
                      onChange={() => {
                        setPicked('');
                        setMethod(CASH);
                      }}
                    />
                    <span className="sent-opt">
                      <Icon name="coins" />
                      {t('Cash, by hand')}
                    </span>
                  </label>
                )}
              </div>
            </fieldset>
          )}
          {accounts.length === 0 && (
            <div className="field">
              <label htmlFor="sent-how">{t('How you paid')}</label>
              <select id="sent-how" value={method} onChange={(e) => setMethod(e.target.value)}>
                {METHODS.filter(([m]) => cashAllowed || m !== CASH).map(([m, label]) => (
                  <option key={m} value={m}>
                    {t(label)}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="field">
            <label htmlFor="sent-when">{cash ? t('When you gave it') : t('When you sent it')}</label>
            <input
              id="sent-when"
              type="datetime-local"
              max={localNow()}
              value={paidAt}
              onChange={(e) => setPaidAt(e.target.value)}
              required
            />
          </div>
          {!cash && (
            <>
              <div className="field">
                <label htmlFor="sent-ref">{t('Transaction ID')}</label>
                <input
                  id="sent-ref"
                  autoComplete="off"
                  maxLength={200}
                  placeholder={t('From the SMS or the receipt')}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </div>
              <FilePicker
                id="sent-shot"
                label={t('Or a screenshot of the transfer')}
                purpose="ATTESTATION_EVIDENCE"
                hint={t('A screenshot or photo of the confirmation. One of the two is enough.')}
                onReady={setFileId}
              />
            </>
          )}
          {record.error && (
            <Notice tone="bad" role="alert">
              {sendError(record.error, t)}
            </Notice>
          )}
          <div className="form-actions">
            <button
              type="submit"
              className={`primary ${record.isPending ? 'busy' : ''}`}
              disabled={!ready || record.isPending}
            >
              {t('Send for checking')}
            </button>
            <button type="button" className="ghost" onClick={() => setOpen(false)}>
              {t('Cancel')}
            </button>
          </div>
          <p className="hint">
            {t('{who} checks it and confirms. Until then it shows as being checked.', { who: checker })}
          </p>
        </form>
      )}
    </Card>
  );
}

/**
 * The payer is the one this round's money goes to (the organizer collecting, or this round's
 * receiver): nothing is sent anywhere. One tap records the share as paid; members see it as paid.
 */
function OwnShare({ c, id }: { c: Obligation; id: string }) {
  const t = useT();
  const record = useCommand('post', '/api/v1/contributions/{id}/off-platform', {
    invalidates: ['/api/v1/contributions/{id}', '/api/v1/contributions'],
  });
  if (record.isSuccess) {
    return (
      <Notice tone="good" role="status">
        {t('Your share is marked as paid. The other members see it as paid.')}
      </Notice>
    );
  }
  return (
    <Card
      title={t('Your own share')}
      description={
        c.collector === 'ORGANIZER'
          ? t('You collect this Ekub’s money, so your share stays with you. There is nothing to send.')
          : t('This round’s pot comes to you, so your share stays with you. There is nothing to send.')
      }
    >
      {record.error && (
        <Notice tone="bad" role="alert">
          {sendError(record.error, t)}
        </Notice>
      )}
      <button
        type="button"
        className={`primary ${record.isPending ? 'busy' : ''}`}
        disabled={record.isPending}
        onClick={() =>
          record.mutate({ params: { id }, body: { paidAt: new Date().toISOString(), method: 'OTHER' } })
        }
      >
        <Icon name="check" /> {t('Mark my share as paid')}
      </button>
      <p className="hint">{t('Nobody needs to confirm it. It shows as paid to everyone in the Ekub.')}</p>
    </Card>
  );
}

/** The receipt, laid out like the slip a member would keep. */
function Receipt({ id }: { id: string }) {
  const t = useT();
  const q = useApi('/api/v1/contributions/{id}/receipt', { params: { id } });
  return (
    <section className="slip" aria-label={t('Receipt')}>
      <Async q={q}>
        {(r) => (
          <>
            <div className="slip-head">
              <strong>Digital Ekub</strong>
              <span className="mono">{r.receiptNumber}</span>
            </div>
            <Money value={r.amount} size="xl" />
            <dl className="slip-lines">
              <Line name={t('Paid by')}>{r.payer}</Line>
              <Line name={t('Ekub')}>{r.group.name}</Line>
              <Line name={t('Round')}>{r.roundNumber}</Line>
              <Line name={t('Date')}>
                {r.paidAtEthiopian}
                <br />
                {formatDue(r.paidAt)}
              </Line>
              {r.method && <Line name={t('Paid with')}>{r.method.replace(/_/g, ' ').toLowerCase()}</Line>}
              {r.paymentReference && <Line name={t('Reference')}>{r.paymentReference}</Line>}
              <Line name={t('Proof')}>{t(EVIDENCE[r.evidenceClass] ?? r.evidenceClass)}</Line>
            </dl>
          </>
        )}
      </Async>
    </section>
  );
}

function Line({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}
