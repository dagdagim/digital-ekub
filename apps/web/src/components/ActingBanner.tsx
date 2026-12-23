'use client';

import { useActingFor, useSwitchAccount } from '@/lib/acting';

/** Always on screen while the customer acts for a relative, with the way back. */
export function ActingBanner() {
  const who = useActingFor();
  const switchTo = useSwitchAccount();
  if (!who) return null;
  return (
    <div className="acting-banner" role="status">
      <p>
        You are helping <strong>{who.name}</strong>. You can see their Ekubs and pay for them; payments are
        recorded as made by you.
      </p>
      <button type="button" className="small" onClick={() => switchTo(null)}>
        Back to my account
      </button>
    </div>
  );
}
