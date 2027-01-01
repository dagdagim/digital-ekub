'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { ApiError, call, newIdempotencyKey } from '@digital-ekub/web-kit/client';
import { formatMoney } from '@digital-ekub/web-kit/format';
import { Money, Notice } from '@/components/ui';
import { OrganizerTerms, useOrganizerAgreement } from '@/components/OrganizerTerms';
import { useMe } from '@/components/Providers';
import { formatDay } from '@/components/ekub';
import { RoundTrack } from '@/components/track';
import { errorText, useApi } from '@/lib/api';
import { potCycle, potEveryLabel } from '@/lib/cadence';
import { providerName } from '@/lib/form-copy';
import {
  agreementText,
  apiErrors,
  check,
  createOnlyRules,
  emptyDraft,
  outlook,
  scheduleProblem,
  TIMING,
  toBody,
  type Draft,
  type DraftErrors,
  type Frequency,
} from '@/lib/ekub-draft';
import { useLocale, useT } from '@/i18n/I18n';
import { msg } from '@/i18n/translate';

const FREQUENCIES: Array<{ key: Frequency; label: string }> = [
  { key: 'DAILY', label: msg('Daily') },
  { key: 'WEEKLY', label: msg('Weekly') },
  { key: 'BIWEEKLY', label: msg('Every 2 weeks') },
  { key: 'MONTHLY', label: msg('Monthly') },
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
  const t = useT();
  const me = useMe();
  const uiLocale = useLocale();
  // A new agreement starts in the organizer's own language.
  const [d, setD] = useState<Draft>(() => initial ?? emptyDraft(Date.now(), uiLocale));
  const [ownText, setOwnText] = useState(Boolean(initial));
  const [shownErrors, setErrors] = useState<DraftErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const key = useRef(newIdempotencyKey());

  const written = ownText;
  const draft: Draft = written ? d : { ...d, agreement: agreementText(d) };
  const sum = outlook(draft);
  // A schedule the API would refuse is shown under the answer to change as soon as it is picked.
  const timing = scheduleProblem(draft);
  const errors: DraftErrors =
    timing && !shownErrors[timing.field] ? { ...shownErrors, [timing.field]: timing.message } : shownErrors;
  // Collecting members' money is offered only once it is switched on.
  const collectOffered = me.capabilities.collectedEkubs || initial?.operatingMode === 'PROVIDER_COLLECTED';

  // Who collects decides what the organizer needs: members paying them or each winner → a paid
  // plan; members paying Digital Ekub's account → the organizer agreement. Unchanged on an edit →
  // nothing new to ask.
  const tracking = draft.operatingMode === 'TRACKING';
  const collectorChanged = !initial || initial.collector !== draft.collector;
  const companyOffered = me.capabilities.companyEkubs || initial?.collector === 'COMPANY';
  // A public Ekub's members pay Digital Ekub only: never the organizer who opened it.
  const isPublic = draft.visibility === 'PUBLIC';
  const needsPlan =
    tracking && draft.collector !== 'COMPANY' && collectorChanged && !me.capabilities.paidPlan;
  const terms = useOrganizerAgreement(tracking && draft.collector === 'COMPANY' && collectorChanged);
  const needsTerms =
    tracking && draft.collector === 'COMPANY' && collectorChanged && terms.data?.accepted !== true;
  // The plan caps a round's pot (each payment × members) when members pay the organizer or winner.
  const potLimit = me.capabilities.maxPotPerRound;
  const overPot =
    tracking &&
    draft.collector !== 'COMPANY' &&
    potLimit !== null &&
    sum.pot !== null &&
    Number(sum.pot.amount) > Number(potLimit);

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
    if (overPot) {
      setProblem(t('Lower the amount or the number of members, or choose a bigger plan.'));
      form.current?.querySelector('.pot-over')?.scrollIntoView({ block: 'center' });
      return;
    }
    if (needsPlan || needsTerms) {
      setProblem(
        needsPlan
          ? t(
              'Members paying you or each winner needs a subscription. Choose a plan, or let members pay Digital Ekub’s account.',
            )
          : t('Read and accept the terms for Digital Ekub’s account first.'),
      );
      form.current?.querySelector('.collect-needs')?.scrollIntoView({ block: 'center' });
      return;
    }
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
      setProblem(saveError(err, t));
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
      <Field id={`ekub-${name}`} label={label} hint={hint} error={errors[name] && t(errors[name]!)}>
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
    options: Array<{ key: Draft[K] & string; label: string; body?: string; disabled?: boolean }>,
    onPick?: (v: Draft[K]) => void,
  ) => (
    <fieldset className={`choice ${options.some((o) => o.body) ? 'tall' : ''} pick-${name}`}>
      <legend>{legend}</legend>
      <div className="choice-row">
        {options.map((o) => (
          <label key={o.key} className={o.disabled ? 'is-off' : undefined}>
            <input
              type="radio"
              name={name}
              value={o.key}
              disabled={o.disabled}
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
      {errors[name] && <span className="field-error">{t(errors[name]!)}</span>}
    </fieldset>
  );

  return (
    <div className="ekub-form-layout">
      <form ref={form} className="ekub-form" onSubmit={submit} noValidate>
        <section>
          <h2>{t('The Ekub')}</h2>
          {text('name', t('Name'), {
            placeholder: t('Bole Merchants Ekub'),
            maxLength: 120,
            autoComplete: 'off',
          })}
          <Field
            id="ekub-description"
            label={t('What it is for')}
            optional
            error={errors.description && t(errors.description)}
          >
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
            <summary>{t('Saving for something? Add a goal')}</summary>
            <p className="hint">
              {t(
                'Members see how much they have saved towards it and how much is left. Each can set their own too.',
              )}
            </p>
            <div className="pair">
              {text('goalName', t('What for'), {
                placeholder: t('School fees for September'),
                maxLength: 120,
              })}
              {text('goalAmount', t('Target for each member'), {
                inputMode: 'decimal',
                placeholder: '12,000',
                after: t('birr'),
              })}
            </div>
          </details>
          {!edit &&
            pick(
              'visibility',
              t('Who can find it'),
              [
                {
                  key: 'PRIVATE',
                  label: t('Only people I invite'),
                  body: t('They join with your code or link.'),
                },
                {
                  key: 'PUBLIC',
                  label: t('Anyone'),
                  body: me.capabilities.companyEkubs
                    ? t('Listed in Discover after a review. Members pay Digital Ekub’s account.')
                    : t('Opens once Digital Ekub’s account takes payments.'),
                  disabled: !me.capabilities.companyEkubs && draft.visibility !== 'PUBLIC',
                },
              ],
              (v) => {
                set('visibility', v);
                if (v === 'PUBLIC') set('collector', 'COMPANY');
              },
            )}
        </section>

        <section>
          <h2>{t('Money and rounds')}</h2>
          <div className="pair">
            {text('amount', t('Each member pays'), {
              inputMode: 'decimal',
              placeholder: '2,500',
              after: t('birr'),
            })}
            {text('members', t('Number of members'), {
              inputMode: 'numeric',
              placeholder: '12',
              hint: t('One round for each member.'),
            })}
          </div>
          {pick(
            'frequency',
            t('How often'),
            FREQUENCIES.map((f) => ({ ...f, label: t(f.label) })),
            setFrequency,
          )}
          <Field
            id="ekub-paymentsPerRound"
            label={t('The pot goes out')}
            hint={
              <span className="pot-cycle-hint">{t(...potCycle(draft.frequency, sum.paymentsPerRound))}</span>
            }
            error={errors.paymentsPerRound && t(errors.paymentsPerRound)}
          >
            {(aria) => (
              <select
                id="ekub-paymentsPerRound"
                name="paymentsPerRound"
                className="pot-every"
                value={draft.paymentsPerRound}
                onChange={(e) => set('paymentsPerRound', e.target.value)}
                {...aria}
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((k) => (
                  <option key={k} value={String(k)}>
                    {t(...potEveryLabel(draft.frequency, k))}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <div className="pair">
            {text('startDate', t('First round starts'), { type: 'date' })}
            {text('payByTime', t('Pay before'), { type: 'time', hint: t('Addis Ababa time.') })}
          </div>
          {draft.operatingMode === 'TRACKING' &&
            isPublic &&
            pick('collector', t('Who collects the money'), [
              {
                key: 'COMPANY',
                label: t('Digital Ekub’s account'),
                body: t(
                  'Public Ekubs always pay Digital Ekub, never the organizer. Digital Ekub’s finance team checks each payment and pays each pot.',
                ),
              },
            ])}
          {draft.operatingMode === 'TRACKING' &&
            !isPublic &&
            pick('collector', t('Who collects the money'), [
              {
                key: 'RECIPIENT_DIRECT',
                label: t('Whoever’s turn it is'),
                body: t('Members pay that person directly.'),
              },
              {
                key: 'ORGANIZER',
                label: t('The organizer'),
                body: t('You collect, then hand over the pot.'),
              },
              ...(companyOffered
                ? [
                    {
                      key: 'COMPANY' as const,
                      label: t('Digital Ekub’s account'),
                      body: t('Members pay Digital Ekub, which pays each pot. No subscription needed.'),
                    },
                  ]
                : []),
            ])}
          {overPot && sum.pot && potLimit && (
            <div className="collect-needs pot-over">
              <Notice tone="warn" title={t('More money than your plan allows')}>
                {t('Each round’s pot would be {pot}. Your plan allows up to {max}.', {
                  pot: formatMoney(sum.pot),
                  max: formatMoney({ amount: potLimit, currency: 'ETB' }),
                })}{' '}
                <a href="/subscription">{t('See bigger plans')}</a>
              </Notice>
            </div>
          )}
          {needsPlan && (
            <div className="collect-needs">
              <Notice tone="warn" title={t('This needs a subscription')}>
                {t('When members pay you or each winner directly, you need a paid plan.')}{' '}
                {companyOffered && t('Or choose Digital Ekub’s account: no plan needed.')}{' '}
                <a href="/subscription">{t('See plans')}</a>
              </Notice>
            </div>
          )}
          {tracking && draft.collector === 'COMPANY' && collectorChanged && (
            <div className="collect-needs">
              {terms.data ? (
                <OrganizerTerms agreement={terms.data} />
              ) : terms.error ? (
                <Notice tone="bad">{errorText(terms.error)}</Notice>
              ) : (
                <p className="hint">{t('Loading the terms…')}</p>
              )}
            </div>
          )}
          {draft.operatingMode === 'TRACKING' && draft.collector === 'ORGANIZER' && (
            <PayTo
              current={draft.currentPayTo}
              value={draft.payToAccountId}
              error={errors.payToAccountId && t(errors.payToAccountId)}
              onPick={(id) => set('payToAccountId', id)}
            />
          )}
        </section>

        <details className="more">
          <summary>
            <strong>{t('Deadlines, late payments and who can join')}</strong>
            <span>{t('These answers suit most Ekubs. Open to change them.')}</span>
          </summary>
          <div className="more-body">
            <div className="pair">
              {text('payWithinDays', t('Days to pay'), {
                inputMode: 'numeric',
                hint: t('Counted from the day a round starts. 0 means the same day.'),
                after: t('days'),
              })}
              {text('graceHours', t('Extra time before it is late'), {
                inputMode: 'numeric',
                hint: t('After the deadline.'),
                after: t('hours'),
              })}
              {text('payoutAfterDays', t('Hand over the pot after'), {
                inputMode: 'numeric',
                hint: t('Counted from the end of the extra time.'),
                after: t('days'),
              })}
              {text('defaultAfterDays', t('Treat as unpaid after'), {
                inputMode: 'numeric',
                hint: t('Then you settle it with the member.'),
                after: t('days'),
              })}
            </div>
            {pick('order', t('Who takes the pot when'), [
              {
                key: 'PREDETERMINED_ROTATION',
                label: t('Joining order'),
                body: t('Fixed before the first round.'),
              },
              { key: 'ORGANIZER_MANAGED', label: t('I decide'), body: t('Every member confirms the order.') },
              {
                key: 'MEMBER_AGREED',
                label: t('Members agree'),
                body: t('They can swap until all confirm.'),
              },
              {
                key: 'RANDOM_DRAW',
                label: t('Drawn at random'),
                body: t('An open draw once everyone has confirmed. Anyone can check it.'),
              },
            ])}
            {pick('shortfall', t('If someone does not pay'), [
              { key: 'BLOCK_UNTIL_SETTLED', label: t('Wait'), body: t('The pot moves once it is full.') },
              {
                key: 'PAY_PRO_RATA_WITH_CONSENT',
                label: t('Pay what is there'),
                body: t('If the receiver accepts. The rest follows.'),
              },
              {
                key: 'ORGANIZER_GUARANTEE',
                label: t('I cover it'),
                body: t('You pay for them and collect later.'),
              },
            ])}
            {pick('lateFee', t('Late fee'), [
              { key: 'NONE', label: t('None') },
              { key: 'FIXED', label: t('Fixed amount') },
              { key: 'BASIS_POINTS', label: t('Percentage') },
            ])}
            {draft.lateFee === 'FIXED' && (
              <div className="pair">
                {text('lateFeeAmount', t('Fee for a late payment'), {
                  inputMode: 'decimal',
                  after: t('birr'),
                })}
              </div>
            )}
            {draft.lateFee === 'BASIS_POINTS' && (
              <div className="pair">
                {text('lateFeePercent', t('Fee for a late payment'), { inputMode: 'decimal', after: '%' })}
              </div>
            )}
            {pick('minKyc', t('ID check members need'), [
              { key: 'L1_BASIC', label: t('Basic') },
              { key: 'L2_VERIFIED', label: t('Full') },
            ])}
            {!edit && (
              <div className="pair">
                {text('minAge', t('Minimum age'), { inputMode: 'numeric', after: t('years') })}
              </div>
            )}
            <label className="check">
              <input
                type="checkbox"
                checked={draft.approveEach}
                onChange={(e) => set('approveEach', e.target.checked)}
              />
              <span>{t('I approve each person before they join')}</span>
            </label>
            {!edit &&
              pick('operatingMode', t('What Digital Ekub does'), [
                { key: 'TRACKING', label: t('Keeps the book'), body: t('Money moves between members.') },
                {
                  key: 'PROVIDER_COLLECTED',
                  label: t('Collects the money'),
                  body: collectOffered ? t('Only where this service is open.') : t('Coming soon'),
                  disabled: !collectOffered,
                },
              ])}
          </div>
        </details>

        <section>
          <h2>{t('The agreement')}</h2>
          {pick('locale', t('Language'), [
            { key: 'en', label: 'English' },
            { key: 'am', label: 'አማርኛ' },
            { key: 'om', label: 'Afaan Oromoo' },
          ])}
          <Field
            id="ekub-agreement"
            label={t('What every member accepts')}
            hint={
              written
                ? t('Members read and accept exactly this text.')
                : t('Written from your answers. You can change it.')
            }
            error={errors.agreement && t(errors.agreement)}
          >
            {(aria) => (
              <textarea
                id="ekub-agreement"
                name="agreement"
                rows={7}
                value={draft.agreement}
                placeholder={written ? '' : t('Fill in the amount and the number of members first.')}
                onChange={(e) => {
                  setOwnText(true);
                  set('agreement', e.target.value);
                }}
                {...aria}
              />
            )}
          </Field>
          {ownText && agreementText(d) && (
            <button
              type="button"
              className="link"
              onClick={() => {
                setOwnText(false);
                set('agreement', '');
              }}
            >
              {t('Write it again from my answers')}
            </button>
          )}
        </section>

        {problem && (
          <Notice tone="bad" role="alert" title={t('This could not be saved')}>
            {problem}
          </Notice>
        )}
        <div className="ekub-form-end">
          <button type="submit" className={`primary ${busy ? 'busy' : ''}`} disabled={busy}>
            {busy ? t('Saving…') : submitLabel}
          </button>
          {!edit && <p>{t('Only you see the draft. Invite people next, then open it for joining.')}</p>}
        </div>
      </form>

      <aside className="sun outlook" aria-label={t('What this adds up to')}>
        <h2>{t('The pot each round')}</h2>
        {sum.pot ? <Money value={sum.pot} size="xl" /> : <span className="outlook-none">? {t('birr')}</span>}
        {sum.paymentsPerRound > 1 && (
          <p className="outlook-cycle">{t(...potCycle(draft.frequency, sum.paymentsPerRound))}</p>
        )}
        {sum.members !== null && sum.members >= 2 && sum.members <= 500 && (
          <RoundTrack total={sum.members} current={null} done={0} />
        )}
        <dl>
          <div>
            <dt>{t('First payment due')}</dt>
            <dd>{sum.firstDeadline ? `${formatDay(sum.firstDeadline)}, ${draft.payByTime}` : '…'}</dd>
          </div>
          <div>
            <dt>{t('Last round starts')}</dt>
            <dd>{sum.lastRound ? formatDay(sum.lastRound) : '…'}</dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}

/** Why saving failed, in the reader's language; the API's own words only for the unexpected. */
const SAVE_ERRORS: Record<string, string> = {
  SCHEDULE_INVALID: msg(
    'The deadline, extra time and hand-over day do not fit together. Check the notes under them, or hand over the pot 1 day later.',
  ),
  OPERATING_MODE_NOT_AVAILABLE: msg('Digital Ekub does not collect the money yet. Choose "Keeps the book".'),
  VALIDATION_FAILED: msg('Some answers need a change. See the notes under them.'),
  SUBSCRIPTION_REQUIRED: msg('Ekubs where members pay you or each winner need a plan. Choose a plan first.'),
  ORGANIZER_AGREEMENT_REQUIRED: msg('Accept the organizer agreement first.'),
  ORGANIZER_AGREEMENT_OUTDATED: msg('The organizer agreement has changed. Read it and accept it again.'),
  PLAN_LIMIT_REACHED: msg('Your plan does not allow another Ekub. Choose a bigger plan or close one first.'),
  KYC_LEVEL_INSUFFICIENT: msg('Finish your ID check first.'),
  INVALID_GROUP_STATE: msg('This Ekub can no longer be changed this way.'),
  PRECONDITION_FAILED: msg('Someone changed this Ekub meanwhile. Open it again and redo your change.'),
};

function saveError(err: unknown, t: ReturnType<typeof useT>): string {
  if (err instanceof ApiError && SAVE_ERRORS[err.problem.code]) return t(SAVE_ERRORS[err.problem.code]!);
  return errorText(err);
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
  const t = useT();
  const note = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className="field">
      <div className="field-label">
        <label htmlFor={id}>{label}</label>
        {optional && <span className="optional">{t('Optional')}</span>}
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
  const t = useT();
  const q = useApi('/api/v1/users/me/payout-accounts');
  const ready = (q.data ?? []).filter((a) => a.status === 'ACTIVE');
  return (
    <fieldset className="choice tall pay-to">
      <legend>{t('Where members pay you')}</legend>
      <p className="hint">
        {current && !value
          ? t('Now: {account}. Pick another to change it.', { account: current })
          : t('Members see this account when they pay. Pick one of your receiving accounts.')}
      </p>
      {q.isLoading ? null : ready.length === 0 ? (
        <Notice tone="warn">
          {t('You have no receiving account ready.')} <a href="/payout-accounts">{t('Add one first')}</a>:{' '}
          {t('it can be used after its short waiting time.')}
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
      {error && <span className="field-error">{t(error)}</span>}
    </fieldset>
  );
}
