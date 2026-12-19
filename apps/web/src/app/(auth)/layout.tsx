import type { ReactNode } from 'react';
import { BrandLoader, BrandMark } from '@digital-ekub/web-kit/ui';

const STEPS = [
  {
    title: 'Agree the rules once',
    body: 'Amount, schedule and payout order are fixed before anyone pays, and every member accepts the same agreement.',
  },
  {
    title: 'Pay each round, on the record',
    body: 'Each payment is recorded, and the person who received it confirms it.',
  },
  {
    title: 'Everyone receives the pot once',
    body: 'In the order the group agreed. No draws and no surprises.',
  },
];

/** Signed-out pages: what an Ekub here is, beside the form. The aside is hidden on phones. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <aside className="auth-aside" aria-label="How Digital Ekub works">
        <div className="auth-aside-brand">
          <BrandMark />
          <span>Digital Ekub</span>
        </div>
        <div className="auth-aside-body">
          <p className="auth-aside-title">Save together, with the people you trust.</p>
          <ol className="auth-steps">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <span className="auth-step-n" aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <strong>{s.title}</strong>
                  <p>{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <p className="auth-aside-foot">Amounts are in Ethiopian birr (ETB). Available in አማርኛ and English.</p>
        <BrandLoader size="xl" decorative className="auth-orbit" />
      </aside>
      <main className="auth-main">{children}</main>
    </div>
  );
}
