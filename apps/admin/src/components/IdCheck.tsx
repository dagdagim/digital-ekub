'use client';

import { useState } from 'react';
import { call } from '@digital-ekub/web-kit/client';
import { formatDate, Icon, Notice, Scalar, useWords } from '@digital-ekub/web-kit/ui';
import { fileHref } from '@/lib/file-links';
import { fillPath, type Operation } from '@/lib/operations';
import { ErrorBox, type Row } from './common';

const text = (v: unknown) => (typeof v === 'string' && v ? v : null);

/** "17 May 1990 (36 years old)", from a plain date, without shifting it across time zones. */
export function birthDate(iso: string, now = new Date()): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number) as [number, number, number];
  const day = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const before = now.getUTCMonth() + 1 < m || (now.getUTCMonth() + 1 === m && now.getUTCDate() < d);
  return `${day.format(new Date(Date.UTC(y, m - 1, d)))} (${now.getUTCFullYear() - y - (before ? 1 : 0)} years old)`;
}

/** The photo of the ID beside what the person typed, so the two can be compared at a glance. */
export function IdCheck({
  record,
  viewOp,
  params,
}: {
  record: Row;
  /** Null when the role may not see the photos. */
  viewOp: Operation | null;
  params: Record<string, string>;
}) {
  const { code } = useWords();
  const a = (record.applicant ?? {}) as Row;
  const documents = (record.documents ?? []) as Row[];
  const reviews = (record.reviews ?? []) as Row[];
  const selfie = documents.some((d) => d.type === 'SELFIE');
  const live = (record.liveCheck ?? null) as Row | null;
  const moves = Array.isArray(live?.moves) ? (live.moves as string[]) : [];
  const facts: Array<[string, unknown]> = [
    ['First name', a.givenName],
    ['Father’s name', a.fatherName],
    ['Grandfather’s name', a.grandfatherName],
    ['Date of birth', text(a.dateOfBirth) && birthDate(a.dateOfBirth as string)],
    ['Phone', a.phoneMasked],
    ['Asks for', text(record.targetLevel) && code(record.targetLevel as string)],
    ['Has now', text(a.kycLevel) && code(a.kycLevel as string)],
  ];
  return (
    <>
      {documents.some((d) => d.duplicateElsewhere === true) && (
        <Notice tone="bad" title="This ID is already used by another account">
          Look carefully before you approve. One person may have only one account.
        </Notice>
      )}
      {live ? (
        <Notice tone="good" title="Live face check done in the app">
          The app followed their face while they did {moves.length} moves the system picked at random:{' '}
          {moves.map((m) => code(m).toLowerCase()).join(', ')}. One photo of each move is below, all taken
          after the check began.
        </Notice>
      ) : (
        selfie && (
          <Notice tone="warn" title="No live face check">
            These face photos were taken without the live check (from the website or an older app). Look
            closely that they are of a real person, not a photo of a photo or a screen.
          </Notice>
        )
      )}
      <div className="id-check">
        <section className="panel" aria-label="Photos they sent">
          <div className="panel-head">
            <h2>What they sent</h2>
          </div>
          <div className="panel-body id-photos">
            {documents.length === 0 && <p className="muted">No photo was sent.</p>}
            {documents.map((d, i) => (
              <Photo key={String(d.id ?? i)} doc={d} viewOp={viewOp} params={params} />
            ))}
          </div>
        </section>
        <section className="panel" aria-label="What they wrote">
          <div className="panel-head">
            <h2>What they wrote</h2>
          </div>
          <div className="panel-body">
            <dl className="id-facts">
              {facts
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{String(v)}</dd>
                  </div>
                ))}
            </dl>
            <h3 className="id-ask">Before you approve</h3>
            <ul className="id-list">
              <li>The photo is clear, and the ID is not out of date.</li>
              <li>The name and the date of birth are the same.</li>
              {selfie && <li>The face in the selfie is the face on the ID.</li>}
              {live && (
                <li>Each live check photo shows its move, and it is the same person in all of them.</li>
              )}
            </ul>
          </div>
        </section>
      </div>
      {reviews.length > 0 && (
        <section className="panel" aria-label="What happened so far">
          <div className="panel-head">
            <h2>What happened so far</h2>
          </div>
          <div className="panel-body">
            <ol className="steps">
              {reviews.map((r, i) => (
                <li key={i}>
                  <strong>{code(String(r.action))}</strong>
                  {text(r.reasonCode) && <> · {code(r.reasonCode as string)}</>}
                  {text(r.note) && <p>{r.note as string}</p>}
                  <time dateTime={String(r.createdAt)}>{formatDate(String(r.createdAt))}</time>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}
    </>
  );
}

/**
 * One photo, loaded only when asked for: each look is recorded, and its link lives a few minutes.
 * A PDF, or storage the page may not show pictures from, opens in a new tab instead.
 */
function Photo({
  doc,
  viewOp,
  params,
}: {
  doc: Row;
  viewOp: Operation | null;
  params: Record<string, string>;
}) {
  const { code } = useWords();
  const [url, setUrl] = useState<string | null>(null);
  const [shown, setShown] = useState<'asking' | 'loading' | 'picture' | 'link' | null>(null);
  const [turn, setTurn] = useState(0);
  const [large, setLarge] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const move = text(doc.livenessMove);
  const name = move ? `${code(String(doc.type))}: ${code(move).toLowerCase()}` : code(String(doc.type));
  const show = async () => {
    if (!viewOp) return;
    setError(null);
    setShown('asking');
    try {
      const res = await call<{ url?: string }>(
        'GET',
        fillPath(viewOp.path, { ...params, docId: String(doc.id) }),
      );
      if (!res.url) throw new Error('No link came back for this photo.');
      setUrl(fileHref(res.url));
      setShown('loading');
    } catch (err) {
      setError(err);
      setShown(null);
    }
  };
  return (
    <figure className="id-photo">
      <figcaption>
        <strong>{name}</strong>
        <span className="muted">
          {text(doc.documentNumberMasked) && (
            <span className="num">{doc.documentNumberMasked as string}</span>
          )}
          {text(doc.expiresOn) && (
            <>
              {' '}
              until <Scalar value={doc.expiresOn} />
            </>
          )}
        </span>
      </figcaption>
      {url && shown !== 'link' ? (
        <>
          <button
            type="button"
            className={`id-frame turn-${turn} ${large ? 'large' : ''}`}
            onClick={() => setLarge(!large)}
            aria-label={large ? 'Make the photo smaller' : 'Make the photo larger'}
          >
            {/* A short-lived private link: next/image would copy it to its cache. */}
            <img
              src={url}
              alt={`${name} the person sent`}
              onLoad={() => setShown('picture')}
              onError={() => setShown('link')}
            />
          </button>
          <div className="row">
            <button type="button" className="small ghost" onClick={() => setTurn((turn + 1) % 4)}>
              <Icon name="refresh" /> Turn
            </button>
            <a className="button small ghost" href={url} target="_blank" rel="noreferrer noopener">
              <Icon name="external" /> Open full size
            </a>
          </div>
        </>
      ) : shown === 'link' && url ? (
        <div className="id-frame empty">
          <a className="button primary" href={url} target="_blank" rel="noreferrer noopener">
            <Icon name="external" /> Open the file
          </a>
        </div>
      ) : (
        <div className="id-frame empty">
          <Icon name="card" />
          {viewOp ? (
            <button
              type="button"
              className="primary"
              onClick={() => void show()}
              disabled={shown === 'asking'}
            >
              <Icon name="eye" /> {shown === 'asking' ? 'Opening…' : 'Show the photo'}
            </button>
          ) : (
            <p className="muted">Your role cannot see the photos.</p>
          )}
          {viewOp && <small className="muted">Each look is recorded.</small>}
        </div>
      )}
      {error !== null && <ErrorBox error={error} />}
    </figure>
  );
}
