import { headers } from 'next/headers';
import { forwardedHeaders } from '@digital-ekub/web-kit/server';
import { bff } from '@/lib/bff';
import { birr, CERT_NUMBER, CERT_TAG, FREQUENCY_TEXT, IDENTITY_TEXT } from '@/lib/certificate';
import { serverLocale, serverT } from '@/i18n/server';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Check a savings certificate', robots: { index: false, follow: false } };

interface Verification {
  number: string;
  status: 'VALID' | 'REVOKED';
  issuedAt: string;
  revokedAt: string | null;
  fingerprint: string;
  holder: { name: string; identity: string };
  trust: { score: number | null; level: string; onTime: number; late: number; missed: number };
  ekubs: {
    name: string;
    frequency: string;
    contribution: string;
    status: string;
    onTime: number;
    late: number;
    missed: number;
    paid: string;
    received: string;
  }[];
  totals: { ekubs: number; paid: string; received: string };
}

const day = (iso: string, locale: string) =>
  new Date(iso).toLocaleDateString(locale === 'en' ? 'en-GB' : locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Addis_Ababa',
  });

async function check(number: string, tag: string): Promise<Verification | 'not-found' | 'unavailable'> {
  try {
    const res = await fetch(
      `${bff.apiUrl()}/api/v1/certificates/${encodeURIComponent(number)}/verify?t=${encodeURIComponent(tag)}`,
      {
        headers: { accept: 'application/json', ...forwardedHeaders({ headers: await headers() }) },
        cache: 'no-store',
      },
    );
    if (res.ok) return (await res.json()) as Verification;
    return res.status >= 500 || res.status === 429 ? 'unavailable' : 'not-found';
  } catch {
    return 'unavailable';
  }
}

/**
 * The page behind a savings certificate's QR code: anyone holding the paper (a bank, a landlord)
 * sees whether it is genuine and still valid, and what it says. Without the tag from the QR link
 * nothing is shown, so certificate numbers cannot be guessed.
 */
export default async function VerifyCertificate({
  params,
  searchParams,
}: {
  params: Promise<{ number: string }>;
  searchParams: Promise<{ t?: string | string[] }>;
}) {
  const number = (await params).number.toUpperCase();
  const q = (await searchParams).t;
  const tag = typeof q === 'string' ? q : '';
  const t = await serverT();
  const locale = await serverLocale();
  const result = CERT_NUMBER.test(number) && CERT_TAG.test(tag) ? await check(number, tag) : 'not-found';

  return (
    <main className="cert-check">
      <p className="cert-brand">{t('Digital Ekub · certificate check')}</p>
      {result === 'not-found' ? (
        <section className="cert-verdict bad" aria-live="polite">
          <h1>{t('We could not find this certificate')}</h1>
          <p>
            {t(
              'Scan the QR code on the certificate again, or type the full link printed under it. A certificate that is not found here is not genuine.',
            )}
          </p>
        </section>
      ) : result === 'unavailable' ? (
        <section className="cert-verdict warn">
          <h1>{t('The check is not available right now')}</h1>
          <p>{t('Please try again in a few minutes.')}</p>
        </section>
      ) : (
        <>
          <section className={`cert-verdict ${result.status === 'VALID' ? 'good' : 'bad'}`}>
            <h1>{result.status === 'VALID' ? t('Genuine and valid') : t('Withdrawn by its holder')}</h1>
            <p>
              {t('Certificate')} <strong>{result.number}</strong>,{' '}
              {t('issued {date}', { date: day(result.issuedAt, locale) })}
              {result.revokedAt ? `, ${t('withdrawn {date}', { date: day(result.revokedAt, locale) })}` : ''}.
            </p>
          </section>
          <section className="cert-card">
            <h2>{result.holder.name}</h2>
            <p className="hint">{t(IDENTITY_TEXT[result.holder.identity] ?? result.holder.identity)}</p>
            <dl className="cert-facts">
              <div>
                <dt>{t('Ekubs')}</dt>
                <dd>{result.totals.ekubs}</dd>
              </div>
              <div>
                <dt>{t('Paid in')}</dt>
                <dd>{birr(result.totals.paid)}</dd>
              </div>
              <div>
                <dt>{t('Received')}</dt>
                <dd>{birr(result.totals.received)}</dd>
              </div>
              <div>
                <dt>{t('Payments on time')}</dt>
                <dd>
                  {t('{onTime} on time, {late} late, {missed} missed', {
                    onTime: result.trust.onTime,
                    late: result.trust.late,
                    missed: result.trust.missed,
                  })}
                </dd>
              </div>
              {result.trust.score !== null && (
                <div>
                  <dt>{t('Trust score')}</dt>
                  <dd>{result.trust.score} / 100</dd>
                </div>
              )}
            </dl>
          </section>
          {result.ekubs.length > 0 && (
            <section className="cert-card">
              <h2>{t('Ekubs on the certificate')}</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">{t('Ekub')}</th>
                      <th scope="col">{t('Pays')}</th>
                      <th scope="col">{t('On time')}</th>
                      <th scope="col">{t('Paid in')}</th>
                      <th scope="col">{t('Received')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.ekubs.map((e, i) => (
                      <tr key={i}>
                        <td>{e.name}</td>
                        <td>
                          {birr(e.contribution)} {t(FREQUENCY_TEXT[e.frequency] ?? e.frequency.toLowerCase())}
                        </td>
                        <td>{t('{n} of {total}', { n: e.onTime, total: e.onTime + e.late + e.missed })}</td>
                        <td>{birr(e.paid)}</td>
                        <td>{birr(e.received)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          <p className="cert-fingerprint">
            {t('Fingerprint of the certificate:')} <code>{result.fingerprint}</code>.{' '}
            {t('It matches the one printed on a genuine paper copy.')}
          </p>
        </>
      )}
    </main>
  );
}
