'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { call } from '@digital-ekub/web-kit/client';
import { Icon, Loading } from '@digital-ekub/web-kit/ui';
import { allowed, operation } from '@/lib/operations';
import { queueHref } from '@/lib/queues';
import { section } from '@/lib/sections';
import { since } from '@/lib/words';
import { useQueues, type QueueState } from './common';
import { useMe } from './Providers';

const CHAIN = operation('GET /api/v1/admin/audit/chain-status');

function greeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: 'numeric',
      hourCycle: 'h23',
      timeZone: 'Africa/Addis_Ababa',
    }).format(new Date()),
  );
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

/** What needs someone today, in order of how much it matters; nothing else. */
export function Home() {
  const queues = useQueues();
  const waiting = queues.filter((q) => q.state === 'waiting');
  const clear = queues.filter((q) => q.state === 'clear');
  const failed = queues.filter((q) => q.state === 'error');
  const loading = queues.some((q) => q.state === 'loading');
  const total = waiting.reduce((n, q) => n + q.count, 0);
  const more = waiting.some((q) => q.more);
  return (
    <div className="home">
      <header className="page-head">
        <h1>{greeting()}</h1>
        <p className="sub" aria-live="polite">
          {loading
            ? 'Looking for work that waits…'
            : total > 0
              ? `${total}${more ? ' or more' : ''} ${total === 1 ? 'thing waits' : 'things wait'} for you. Start at the top.`
              : 'Nothing waits for you.'}
        </p>
      </header>

      <Find />

      {loading ? (
        <div className="panel todo-loading">
          <Loading lines={4} />
        </div>
      ) : waiting.length > 0 ? (
        <ul className="todo" aria-label="Waiting for you">
          {waiting.map((q) => (
            <Todo key={queueHref(q)} q={q} />
          ))}
        </ul>
      ) : (
        failed.length === 0 && (
          <section className="all-done">
            <Icon name="checkCircle" />
            <div>
              <h2>All done</h2>
              <p>
                {queues.length > 0
                  ? 'We look again every minute and show new work here.'
                  : 'Your role has no waiting work. Use the menu to look around.'}
              </p>
            </div>
          </section>
        )
      )}

      {failed.length > 0 && (
        <p className="home-line bad" role="alert">
          <Icon name="alert" /> Could not load: {failed.map((q) => q.many).join(', ')}. Trying again soon.
        </p>
      )}
      {!loading && waiting.length > 0 && clear.length > 0 && (
        <p className="home-line">
          <Icon name="check" /> Nothing else waits: no {clear.map((q) => q.many).join(', no ')}.
        </p>
      )}
      <LogCheck />
    </div>
  );
}

function Todo({ q }: { q: QueueState }) {
  const times = q.sinceField
    ? q.rows.map((r) => r[q.sinceField!]).filter((t): t is string => typeof t === 'string')
    : [];
  const oldest = times.sort()[0];
  return (
    <li>
      <Link href={queueHref(q)} className={`todo-row ${q.urgent ? 'urgent' : ''}`}>
        <span className="todo-icon">
          <Icon name={q.icon} />
        </span>
        <span className="todo-text">
          <strong>
            {q.count}
            {q.more && '+'} {q.count === 1 && !q.more ? q.one : q.many}
          </strong>
          <span>
            {q.todo}
            {oldest && <> The first has waited {since(oldest).replace('just now', 'a moment')}.</>}
          </span>
        </span>
        <span className="todo-go">
          {q.cta} <Icon name="arrowRight" />
        </span>
      </Link>
    </li>
  );
}

/** A phone number finds a person; anything else finds an Ekub. */
function Find() {
  const router = useRouter();
  const { permissions } = useMe();
  const [text, setText] = useState('');
  const people = allowed(operation(section('users')!.read!), permissions);
  const ekubs = allowed(operation(section('groups')!.read!), permissions);
  if (!people && !ekubs) return null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = text.trim();
    if (!q) return;
    const isPhone = /^\+?[\d\s-]{9,}$/.test(q);
    router.push(
      isPhone && people
        ? `/users?phone=${encodeURIComponent(q.replace(/[\s-]/g, ''))}`
        : `/groups?q=${encodeURIComponent(q)}`,
    );
  };
  const hint = [people && 'a phone number', ekubs && 'the name of an Ekub'].filter(Boolean).join(' or ');
  return (
    <form className="find" role="search" onSubmit={submit}>
      <Icon name="search" />
      <input
        type="search"
        aria-label={`Find ${hint}`}
        placeholder={`Find ${hint}`}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <button type="submit">Find</button>
    </form>
  );
}

/** The activity log proves itself; staff hear about it only in one line, or loudly when it fails. */
function LogCheck() {
  const { permissions } = useMe();
  const canRead = allowed(CHAIN, permissions);
  const q = useQuery({
    queryKey: ['chain'],
    enabled: canRead,
    queryFn: () => call<{ valid?: boolean; brokenAtId?: string | null }>('GET', CHAIN.path),
  });
  if (!canRead || !q.data) return null;
  if (q.data.valid !== false)
    return (
      <p className="home-line">
        <Icon name="lock" /> The activity log is complete: nobody changed it.
      </p>
    );
  return (
    <p className="home-line bad" role="alert">
      <Icon name="alert" />
      <span>
        <strong>The activity log was changed</strong> at entry{' '}
        <span className="mono">{q.data.brokenAtId ?? 'unknown'}</span>. Treat this as an incident.{' '}
        <Link href="/audit-chain">See the check</Link>
      </span>
    </p>
  );
}
