'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { InviteResult } from '@/components/results';
import { ConfirmPlace } from '@/components/SignAgreement';
import { Action, Async, Avatar, Notice } from '@/components/ui';
import { errorText, useApi, useCommand, type Data } from '@/lib/api';
import { GROUP_ACTIONS } from '@/lib/operations';
import { useT } from '@/i18n/I18n';

type Group = Data<'/api/v1/ekubs/{id}'>;

/** The organizer may change the rules until the first round starts. */
export const canEdit = (g: Group) =>
  ['DRAFT', 'RECRUITING', 'READY'].includes(g.status) && g.myMembership?.role === 'ORGANIZER';

/** What moves the Ekub forward comes first; leaving or cancelling it comes last. */
export const ACTION_ORDER = [
  'CONFIRM',
  'ACTIVATE',
  'SUBMIT',
  'INVITE',
  'ASSIGN_POSITIONS',
  'POST_ANNOUNCEMENT',
  'EDIT_DETAILS',
  'PROPOSE_RULE_CHANGE',
  'EXIT',
  'CANCEL',
];

/** The steps that bring an Ekub to its first round. */
export const FORWARD = ['CONFIRM', 'ACTIVATE', 'SUBMIT', 'INVITE'];

/** One action on an Ekub, with everything the page already knows filled in. */
export function GroupAction({ g, action, primary }: { g: Group; action: string; primary: boolean }) {
  const t = useT();
  const { op } = GROUP_ACTIONS[action]!;
  const label = t(GROUP_ACTIONS[action]!.label);
  const common = { opKey: op, params: { id: g.id }, initial: g, label, primary };
  switch (action) {
    case 'EDIT_DETAILS':
      // Once it runs, a new rule needs the members' consent; the name and text can still change.
      if (!canEdit(g))
        return (
          <Action
            {...common}
            label={t('Edit name and description')}
            prefill={{ name: 'name', description: 'description' }}
            copy={{
              fields: {
                name: { label: t('Name'), hide: g.myMembership?.role !== 'ORGANIZER' },
                description: { label: t('What it is for') },
                rules: { hide: true },
              },
            }}
            doneText={t('Saved.')}
          />
        );
      return (
        <Link href={`/ekubs/${g.id}/edit`} className="button">
          {label}
        </Link>
      );
    case 'CONFIRM':
      return <ConfirmPlace g={g} primary={primary} label={label} />;
    case 'INVITE':
      return (
        <Action
          {...common}
          doneText={t('Invitation ready.')}
          renderResult={(r) => <InviteResult result={r} />}
        />
      );
    case 'SUBMIT':
      return <Action {...common} label={g.visibility === 'PRIVATE' ? t('Open for joining') : label} />;
    case 'ASSIGN_POSITIONS':
      if (g.rules.payoutAllocationMethod !== 'PREDETERMINED_ROTATION') return <OrderForm id={g.id} />;
      return (
        <Action
          {...common}
          label={t('Set the order by joining date')}
          given={{ method: 'PREDETERMINED_ROTATION', order: 'JOIN_ORDER' }}
          doneText={t('The order is set.')}
        />
      );
  }
  return <Action {...common} />;
}

/** Who takes the pot in which round, chosen by the organizer. */
function OrderForm({ id }: { id: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [rounds, setRounds] = useState<Record<string, number>>({});
  const q = useApi('/api/v1/ekubs/{id}/members', { params: { id } }, { enabled: open });
  const save = useCommand('post', '/api/v1/ekubs/{id}/positions', { onSuccess: () => setOpen(false) });
  if (!open) return <button onClick={() => setOpen(true)}>{t('Set who takes the pot when')}</button>;
  return (
    <Async q={q}>
      {(members) => {
        const chosen = members.map((m) => rounds[m.membershipId] ?? m.position ?? 0);
        const twice = chosen.some((n, i) => n > 0 && chosen.indexOf(n) !== i);
        const submit = (e: FormEvent) => {
          e.preventDefault();
          save.mutate({
            params: { id },
            body: {
              assignments: members.map((m, i) => ({ membershipId: m.membershipId, position: chosen[i]! })),
            },
          });
        };
        return (
          <form className="action-form order-form" onSubmit={submit}>
            <div className="action-head">
              <h3>{t('Who takes the pot when')}</h3>
            </div>
            <p className="hint">
              {t(
                'Best set before members sign. Signatures stay; only a member whose round you move later is asked to confirm their place again.',
              )}
            </p>
            {members.map((m, i) => (
              <label key={m.membershipId}>
                <Avatar name={m.displayName} />
                <span>{m.displayName}</span>
                <select
                  aria-label={t('Round for {name}', { name: m.displayName })}
                  value={chosen[i] || ''}
                  onChange={(e) => setRounds((s) => ({ ...s, [m.membershipId]: Number(e.target.value) }))}
                >
                  <option value="">{t('Choose…')}</option>
                  {members.map((_, n) => (
                    <option key={n} value={n + 1}>
                      {t('Round {n}', { n: n + 1 })}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            {twice && <Notice tone="warn">{t('Two members have the same round.')}</Notice>}
            {save.error && (
              <Notice tone="bad" role="alert">
                {errorText(save.error)}
              </Notice>
            )}
            <div className="form-actions">
              <button
                type="submit"
                className="primary"
                disabled={twice || chosen.includes(0) || save.isPending}
              >
                {t('Save the order')}
              </button>
              <button type="button" className="ghost" onClick={() => setOpen(false)}>
                {t('Cancel')}
              </button>
            </div>
          </form>
        );
      }}
    </Async>
  );
}
