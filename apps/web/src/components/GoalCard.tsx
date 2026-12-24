'use client';

import { useState } from 'react';
import { Card, Money, Notice } from '@/components/ui';
import { errorText, useCommand, type Data } from '@/lib/api';
import { toAmount } from '@/lib/ekub-draft';

type Group = Data<'/api/v1/ekubs/{id}'>;

/**
 * Goal Ekub: what the member saves for, what they have saved and what is left. Each member may set
 * their own goal for their place; it replaces the group's for their progress.
 */
export function GoalCard({ g }: { g: Group }) {
  const p = g.myGoalProgress;
  const canSet = g.allowedActions.includes('SET_MY_GOAL');
  const [editing, setEditing] = useState(false);
  if (!g.goal && !p && !canSet) return null;
  return (
    <Card
      id="goal"
      title={p ? `Saving for: ${p.name}` : g.goal ? `Saving for: ${g.goal.name}` : 'Saving for something?'}
      className="goal-card"
    >
      {p ? (
        <>
          <div
            className="goal-bar"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={p.percent}
            aria-label={`${p.percent}% of the goal saved`}
          >
            <span className={`goal-fill w${Math.round(p.percent / 5) * 5}`} />
          </div>
          <dl className="goal-facts">
            <div>
              <dt>Saved</dt>
              <dd>
                <Money value={p.saved} />
              </dd>
            </div>
            <div>
              <dt>{p.reached ? 'Reached' : 'Left'}</dt>
              <dd>{p.reached ? 'Well done' : <Money value={p.left} />}</dd>
            </div>
            <div>
              <dt>Target</dt>
              <dd>
                <Money value={p.target} />
              </dd>
            </div>
          </dl>
          <p className="hint">
            {p.source === 'MINE' ? 'Your own goal.' : 'The goal the organizer set for everyone.'}
          </p>
        </>
      ) : (
        <p className="hint">
          Set a goal for your place: members see how much they have saved and how much is left.
        </p>
      )}
      {g.goal && !g.goal.payoutCoversGoal && (
        <p className="hint">One pot is less than the target: it takes more than this Ekub to reach it.</p>
      )}
      {canSet &&
        (editing ? (
          <MyGoalForm g={g} onDone={() => setEditing(false)} />
        ) : (
          <button type="button" className="small" onClick={() => setEditing(true)}>
            {p?.source === 'MINE' ? 'Change my goal' : 'Set my own goal'}
          </button>
        ))}
    </Card>
  );
}

function MyGoalForm({ g, onDone }: { g: Group; onDone: () => void }) {
  const mine = g.myGoalProgress?.source === 'MINE' ? g.myGoalProgress : null;
  const [name, setName] = useState(mine?.name ?? '');
  const [amount, setAmount] = useState(mine ? mine.target.amount.replace(/\.00$/, '') : '');
  const save = useCommand('put', '/api/v1/ekubs/{id}/members/me/goal', { onSuccess: onDone });
  const clear = useCommand('delete', '/api/v1/ekubs/{id}/members/me/goal', { onSuccess: onDone });
  const target = toAmount(amount);
  const ok = name.trim().length >= 3 && target !== null && target !== '0.00';
  return (
    <form
      className="stack tight"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) save.mutate({ params: { id: g.id }, body: { name: name.trim(), amount: target! } });
      }}
    >
      <div className="field">
        <label htmlFor="goal-name">What for</label>
        <input
          id="goal-name"
          maxLength={120}
          placeholder="School fees for September"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="goal-amount">Target</label>
        <span className="affix">
          <input
            id="goal-amount"
            inputMode="decimal"
            placeholder="12,000"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <span aria-hidden="true">birr</span>
        </span>
      </div>
      {(save.error || clear.error) && (
        <Notice tone="bad" role="alert">
          {errorText(save.error ?? clear.error)}
        </Notice>
      )}
      <div className="form-actions">
        <button
          type="submit"
          className={`primary ${save.isPending ? 'busy' : ''}`}
          disabled={!ok || save.isPending}
        >
          Save my goal
        </button>
        {mine && (
          <button
            type="button"
            disabled={clear.isPending}
            onClick={() => clear.mutate({ params: { id: g.id } })}
          >
            Remove my goal
          </button>
        )}
        <button type="button" className="link" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}
