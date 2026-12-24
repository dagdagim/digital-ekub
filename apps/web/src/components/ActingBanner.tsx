'use client';

import { useActingFor, useSwitchAccount } from '@/lib/acting';
import { useT } from '@/i18n/I18n';

/** Always on screen while the customer acts for a relative, with the way back. */
export function ActingBanner() {
  const t = useT();
  const who = useActingFor();
  const switchTo = useSwitchAccount();
  if (!who) return null;
  return (
    <div className="acting-banner" role="status">
      <p>
        {t('You are helping')} <strong>{who.name}</strong>.{' '}
        {t('You can see their Ekubs and pay for them; payments are recorded as made by you.')}
      </p>
      <button type="button" className="small" onClick={() => switchTo(null)}>
        {t('Back to my account')}
      </button>
    </div>
  );
}
