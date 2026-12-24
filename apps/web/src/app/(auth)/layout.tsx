import type { ReactNode } from 'react';
import { GuideButton, ScreenGuide, Wordmark } from '@digital-ekub/web-kit/ui';
import { RoundDrawing } from '@/components/home';
import { Tilet } from '@/components/tilet';
import { GUIDES } from '@/lib/guides';
import { serverT } from '@/i18n/server';
import { LanguageSwitch } from '@/i18n/LanguageSwitch';
import { KitWords } from '@/components/Providers';

/** Signed-out pages: what an Ekub is, in one breath, beside the form. On phones the form comes alone. */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const t = await serverT();
  return (
    <KitWords>
      <div className="auth">
        <aside className="auth-aside" aria-label={t('What an Ekub is')}>
          <Wordmark href="/login" />
          <div className="auth-say">
            <p className="auth-aside-title">
              {t('Everyone puts in. One takes the pot. Then it is the next one’s turn.')}
            </p>
            <p className="auth-aside-body">
              {t('Digital Ekub keeps the book: who paid, who confirmed it, and whose turn is next.')}
            </p>
          </div>
          <RoundDrawing />
          <Tilet id="tilet-auth" className="auth-tilet" />
        </aside>
        <main className="auth-main">
          <LanguageSwitch className="auth-lang" />
          {children}
          <GuideButton guides={GUIDES} label={t('Show me how')} />
        </main>
        <ScreenGuide guides={GUIDES} />
      </div>
    </KitWords>
  );
}
