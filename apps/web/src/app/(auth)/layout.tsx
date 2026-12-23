import type { ReactNode } from 'react';
import { GuideButton, ScreenGuide, Wordmark } from '@digital-ekub/web-kit/ui';
import { RoundDrawing } from '@/components/home';
import { Tilet } from '@/components/tilet';
import { GUIDES } from '@/lib/guides';

/** Signed-out pages: what an Ekub is, in one breath, beside the form. On phones the form comes alone. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <aside className="auth-aside" aria-label="What an Ekub is">
        <Wordmark href="/login" />
        <div className="auth-say">
          <p className="auth-aside-title">
            Everyone puts in. One takes the pot. Then it is the next one’s turn.
          </p>
          <p className="auth-aside-body">
            Digital Ekub keeps the book: who paid, who confirmed it, and whose turn is next.
          </p>
        </div>
        <RoundDrawing />
        <Tilet id="tilet-auth" className="auth-tilet" />
      </aside>
      <main className="auth-main">
        {children}
        <GuideButton guides={GUIDES} label="Show me how" />
      </main>
      <ScreenGuide guides={GUIDES} />
    </div>
  );
}
