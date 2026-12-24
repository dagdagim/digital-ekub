'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { ApiError, call, newIdempotencyKey } from '@digital-ekub/web-kit/client';
import { Money, Notice } from '@/components/ui';
import { formatDay } from '@/components/ekub';
import { RoundTrack } from '@/components/track';
import { errorText, useApi } from '@/lib/api';
import { providerName } from '@/lib/form-copy';
import {
  agreementText,
  apiErrors,
  check,
  createOnlyRules,
  emptyDraft,
  outlook,
  TIMING,
  toBody,
  type Draft,
  type DraftErrors,
  type Frequency,
} from '@/lib/ekub-draft';

const FREQUENCIES: Array<{ key: Frequency; label: string }> = [
  { key: 'DAILY', label: 'Daily' },
  { key: 'WEEKLY', label: 'Weekly' },
  { key: 'BIWEEKLY', label: 'Every 2 weeks' },
  { key: 'MONTHLY', label: 'Monthly' },
];

/**
 * Create or edit an Ekub, asked the way an organizer thinks about it: how much, how often, how
 * many people, from when. The rest has answers that work and can be changed. The agreement is
 * written from the answers until the organizer edits it.
 */
export function EkubForm({
  initial,
  edit,
  submitLabel,
  onDone,
}: {
  initial?: Draft;
  /** Set when changing an existing Ekub. */
  edit?: { id: string; etag: string };
  submitLabel: string;
  onDone: (id: string) => void;
}) {
  const qc = useQueryClient();
  const [d, setD] = useState<Draft>(() => initial ?? emptyDraft());
  const [ownText, setOwnText] = useState(Boolean(initial));
  const [errors, setErrors] = useState<DraftErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const key = useRef(newIdempotencyKey());

  const written = ownText || d.locale === 'am';
  const draft: Draft = written ? d : { ...d, agreement: agreementText(d) };
  const sum = outlook(draft);

  const set = <K extends keyof Draft>(name: K, value: Draft[K]) => {
    setD((s) => ({ ...s, [name]: value }));
    setErrors((s) => {
      if (!(name in s)) return s;
      const next = { ...s };
      delete next[name];
      return next;
    });
    // A changed request is a new request: it must not reuse the previous key.
    key.current = newIdempotencyKey();
  };
  /** A new rhythm brings the days and hours that fit it. */
  const setFrequency = (f: Frequency) => {
    const { payWithinDays, graceHours, payoutAfterDays } = TIMING[f];
    setD((s) => ({ ...s, frequency: f, payWithinDays, graceHours, payoutAfterDays }));
    key.current = newIdempotencyKey();
  };

  const show = (errs: DraftErrors) => {
    setErrors(errs);
    const first = Object.keys(errs)[0];
    if (!first) return;
    requestAnimationFrame(() => {
      const el = form.current?.querySelector<HTMLElement>(`[name="${first}"]`);
      el?.closest('details')?.setAttribute('open', '');
      el?.focus();
    });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setProblem(null);
    const errs = check(draft);
    if (Object.keys(errs).length > 0) return show(errs);
    setBusy(true);
    try {
      const { visibility, operatingMode, rules, ...about } = toBody(draft);
      if (edit) {
        await call('PATCH', `/api/v1/ekubs/${encodeURIComponent(edit.id)}`, {
          body: { ...about, description: about.description ?? null, rules },
          ifMatch: edit.etag,
        });
        await qc.invalidateQueries();
        onDone(edit.id);
      } else {
        const created = await call<{ id: string }>('POST', '/api/v1/ekubs', {
          body: { ...about, visibility, operatingMode, rules: { ...rules, ...createOnlyRules(draft) } },
          idempotencyKey: key.current,
        });
        await qc.invalidateQueries();
        onDone(created.id);
      }
    } catch (err) {
      setProblem(errorText(err));
      if (err instanceof ApiError) show(apiErrors(err.problem.errors ?? []));
    } finally {
      setBusy(false);
    }
  };

  const text = (
    name: keyof Draft,
    label: string,
    options: Omit<InputHTMLAttributes<HTMLInputElement>, 'name'> & { hint?: ReactNode; after?: string } = {},
  ) => {
    const { hint, after, ...props } = options;
    return (
      <Field id={`ekub-${name}`} label={label} hint={hint} error={errors[name]}>
        {(aria) => (
          <span className={after ? 'affix' : 'affix plain'}>
            <input
              id={`ekub-${name}`}
              name={name}
              value={String(draft[name])}
              onChange={(e) => set(name, e.target.value as never)}
              {...aria}
              {...props}
            />
            {after && <span aria-hidden="true">{after}</span>}
          </span>
        )}
      </Field>
    );
  };

  const pick = <K extends keyof Draft>(
    name: K,
    legend: string,
    options: Array<{ key: Draft[K] & string; label: string; body?: string }>,
    onPick?: (v: Draft[K]) => void,
  ) => (
    <fieldset className={`choice ${options.some((o) => o.body) ? 'tall' : ''}`}>
      <legend>{legend}</legend>
      <div className="choice-row">
        {options.map((o) => (
          <label key={o.key}>
            <input
              type="radio"
              name={name}
              value={o.key}
              checked={draft[name] === o.key}
              onChange={() => (onPick ? onPick(o.key) : set(name, o.key))}
            />
            <span>
              <strong>{o.label}</strong>
              {o.body && <small>{o.body}</small>}
            </span>
          </label>
        ))}
      </div>
      {errors[name] && <span className="field-error">{errors[name]}</span>}
    </fieldset>
  );

  return (
    <div className="ekub-form-layout">
      <form ref={form} className="ekub-form" onSubmit={submit} noValidate>
        <section>
          <h2>The Ekub</h2>
          {text('name', 'Name', { placeholder: 'Bole Merchants Ekub', maxLength: 120, autoComplete: 'off' })}
          <Field id="ekub-description" label="What it is for" optional error={errors.description}>
            {(aria) => (
              <textarea
                id="ekub-description"
                name="description"
                rows={2}
                maxLength={2000}
                value={draft.description}
                onChange={(e) => set('description', e.target.value)}
                {...aria}
              />
            )}
          </Field>
          <details className="goal-fields" open={Boolean(draft.goalName || draft.goalAmount) || undefined}>
            <summary>Saving for something? Add a goal</summary>
            <p className="hint">
              Members see how much they have saved towards it and how much is left. Each can set their own
              too.
            </p>
            <div className="pair">
              {text('goalName', 'What for', { placeholder: 'School fees for September', maxLength: 120 })}
              {text('goalAmount', 'Target for each member', {
                inputMode: 'decimal',
                placeholder: '12,000',
                after: 'birr',
              })}
            </div>
          </details>
          {!edit &&
            pick('visibility', 'Who can find it', [
              { key: 'PRIVATE', label: 'Only people I invite', body: 'They join with your code or link.' },
              { key: 'PUBLIC', label: 'Anyone', body: 'Listed in Discover after a review.' },
            ])}
        </section>

        <section>
          <h2>Money and rounds</h2>
          <div className="pair">
            {text('amount', 'Each member pays', {
              inputMode: 'decimal',
              placeholder: '2,500',
              after: 'birr',
            })}
            {text('members', 'Number of members', {
              inputMode: 'numeric',
              placeholder: '12',
              hint: 'One round for each member.',
            })}
          </div>
          {pick('frequency', 'How often', FREQUENCIES, setFrequency)}
          <div className="pair">
            {text('startDate', 'First round starts', { type: 'date' })}
            {text('payByTime', 'Pay before', { type: 'time', hint: 'Addis Ababa time.' })}
          </div>
          {draft.operatingMode === 'TRACKING' &&
            pick('collector', 'Who collects the money', [
              {
                key: 'RECIPIENT_DIRECT',
                label: 'Whoever’s turn it is',
                body: 'Members pay that person directly.',
              },
              { key: 'ORGANIZER', label: 'The organizer', body: 'You collect, then hand over the pot.' },
            ])}
          {draft.operatingMode === 'TRACKING' && draft.collector === 'ORGANIZER' && (
            <PayTo
              current={draft.currentPayTo}
              value={draft.payToAccountId}
              error={errors.payToAccountId}
              onPick={(id) => set('payToAccountId', id)}
            />
          )}
        </section>

        <details className="more">
          <summary>
            <strong>Deadlines, late payments and who can join</strong>
            <span>These answers suit most Ekubs. Open to change them.</span>
          </summary>
          <div className="more-body">
            <div className="pair">
              {text('payWithinDays', 'Days to pay', {
                inputMode: 'numeric',
                hint: 'Counted from the day a round starts.',
                after: 'days',
              })}
              {text('graceHours', 'Extra time before it is late', {
                inputMode: 'numeric',
                hint: 'After the deadline.',
                after: 'hours',
              })}
              {text('payoutAfterDays', 'Hand over the pot after', {
                inputMode: 'numeric',
                hint: 'Counted from the end of the extra time.',
                after: 'days',
              })}
              {text('defaultAfterDays', 'Treat as unpaid after', {
                inputMode: 'numeric',
                hint: 'Then you settle it with the member.',
                after: 'days',
              })}
            </div>
            {pick('order', 'Who takes the pot when', [
              {
                key: 'PREDETERMINED_ROTATION',
                label: 'Joining order',
                body: 'Fixed before the first round.',
              },
              { key: 'ORGANIZER_MANAGED', label: 'I decide', body: 'Every member confirms the order.' },
              { key: 'MEMBER_AGREED', label: 'Members agree', body: 'They can swap until all confirm.' },
            ])}
            {pick('shortfall', 'If someone does not pay', [
              { key: 'BLOCK_UNTIL_SETTLED', label: 'Wait', body: 'The pot moves once it is full.' },
              {
                key: 'PAY_PRO_RATA_WITH_CONSENT',
                label: 'Pay what is there',
                body: 'If the receiver accepts. The rest follows.',
              },
              {
                key: 'ORGANIZER_GUARANTEE',
                label: 'I cover it',
                body: 'You pay for them and collect later.',
              },
            ])}
            {pick('lateFee', 'Late fee', [
              { key: 'NONE', label: 'None' },
              { key: 'FIXED', label: 'Fixed amount' },
              { key: 'BASIS_POINTS', label: 'Percentage' },
            ])}
            {draft.lateFee === 'FIXED' && (
              <div className="pair">
                {text('lateFeeAmount', 'Fee for a late payment', { inputMode: 'decimal', after: 'birr' })}
              </div>
            )}
            {draft.lateFee === 'BASIS_POINTS' && (
              <div className="pair">
                {text('lateFeePercent', 'Fee for a late payment', { inputMode: 'decimal', after: '%' })}
              </div>
            )}
            {pick('minKyc', 'ID check members need', [
              { key: 'L1_BASIC', label: 'Basic' },
              { key: 'L2_VERIFIED', label: 'Full' },
            ])}
            {!edit && (
              <div className="pair">
                {text('minAge', 'Minimum age', { inputMode: 'numeric', after: 'years' })}
              </div>
            )}
            <label className="check">
              <input
                type="checkbox"
                checked={draft.approveEach}
                onChange={(e) => set('approveEach', e.target.checked)}
              />
              <span>I approve each person before they join</span>
            </label>
            {!edit &&
              pick('operatingMode', 'What Digital Ekub does', [
                { key: 'TRACKING', label: 'Keeps the book', body: 'Money moves between members.' },
                {
                  key: 'PROVIDER_COLLECTED',
                  label: 'Collects the money',
                  body: 'Only where this service is open.',
                },
              ])}
          </div>
        </details>

        <section>
          <h2>The agreement</h2>
          {pick('locale', 'Language', [
            { key: 'en', label: 'English' },
            { key: 'am', label: 'አማርኛ' },
          ])}
          <Field
            id="ekub-agreement"
            label="What every member accepts"
            hint={
              written
                ? 'Members read and accept exactly this text.'
                : 'Written from your answers. You can change it.'
            }
            error={errors.agreement}
          >
            {(aria) => (
              <textarea
                id="ekub-agreement"
                name="agreement"
                rows={7}
                value={draft.agreement}
                placeholder={written ? '' : 'Fill in the amount and the number of members first.'}
                onChange={(e) => {
                  setOwnText(true);
                  set('agreement', e.target.value);
                }}
                {...aria}
              />
            )}
          </Field>
        </section>

        {problem && (
          <Notice tone="bad" role="alert" title="This could not be saved">
            {problem}
          </Notice>
        )}
        <div className="ekub-form-end">
          <button type="submit" className={`primary ${busy ? 'busy' : ''}`} disabled={busy}>
            {busy ? 'Saving…' : submitLabel}
          </button>
          {!edit && <p>Only you see the draft. Invite people next, then open it for joining.</p>}
        </div>
      </form>

      <aside className="sun outlook" aria-label="What this adds up to">
        <h2>The pot each round</h2>
        {sum.pot ? <Money value={sum.pot} size="xl" /> : <span className="outlook-none">? birr</span>}
        {sum.members !== null && sum.members >= 2 && sum.members <= 500 && (
          <RoundTrack total={sum.members} current={null} done={0} />
        )}
        <dl>
          <div>
            <dt>First payment due</dt>
            <dd>{sum.firstDeadline ? `${formatDay(sum.firstDeadline)}, ${draft.payByTime}` : '…'}</dd>
          </div>
          <div>
            <dt>Last round starts</dt>
            <dd>{sum.lastRound ? formatDay(sum.lastRound) : '…'}</dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}

function Field({
  id,
  label,
  hint,
  error,
  optional,
  children,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  optional?: boolean;
  children: (aria: { 'aria-invalid'?: true; 'aria-describedby'?: string }) => ReactNode;
}) {
  const note = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className="field">
      <div className="field-label">
        <label htmlFor={id}>{label}</label>
        {optional && <span className="optional">Optional</span>}
      </div>
      {children({ 'aria-invalid': error ? true : undefined, 'aria-describedby': note })}
      {error ? (
        <span className="field-error" id={note}>
          {error}
        </span>
      ) : (
        hint && (
          <span className="hint" id={note}>
            {hint}
          </span>
        )
      )}
    </div>
  );
}

/**
 * When the organizer collects, the account members pay into: one of the organizer's own active
 * receiving accounts, never a number typed here.
 */
function PayTo({
  current,
  value,
  error,
  onPick,
}: {
  current: string;
  value: string;
  error?: string;
  onPick: (id: string) => void;
}) {
  const q = useApi('/api/v1/users/me/payout-accounts');
  const ready = (q.data ?? []).filter((a) => a.status === 'ACTIVE');
  return (
    <fieldset className="choice tall pay-to">
      <legend>Where members pay you</legend>
      <p className="hint">
        {current && !value
          ? `Now: ${current}. Pick another to change it.`
          : 'Members see this account when they pay. Pick one of your receiving accounts.'}
      </p>
      {q.isLoading ? null : ready.length === 0 ? (
        <Notice tone="warn">
          You have no receiving account ready. <a href="/payout-accounts">Add one first</a>: it can be used
          after its short waiting time.
        </Notice>
      ) : (
        <div className="choice-row">
          {ready.map((a) => (
            <label key={a.id}>
              <input
                type="radio"
                name="payToAccountId"
                value={a.id}
                checked={value === a.id}
                onChange={() => onPick(a.id)}
              />
              <span>
                <strong>
                  {providerName(a.providerCode)} · {a.accountIdentifierMasked}
                </strong>
                <small>{a.accountHolderName}</small>
              </span>
            </label>
          ))}
        </div>
      )}
      {error && <span className="field-error">{error}</span>}
    </fieldset>
  );
}
