'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Card, PageHead, Value } from '@/components/ui';
import { errorText, useCommand } from '@/lib/api';
import { invitationSecret, TOKEN_FRAGMENT } from '@/lib/invite';

/**
 * Joining with an invitation: preview the Ekub and its agreement first, then accept that exact
 * agreement (the API checks the agreement hash, so the rules cannot change in between).
 */
export default function Invitations() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const preview = useCommand('post', '/api/v1/invitations/preview', { invalidates: [] });
  const accept = useCommand('post', '/api/v1/invitations/accept');
  const data = preview.data;
  // The agreement shown is the one accepted: the API refuses a hash that no longer matches.
  const agreement = data?.rules.agreement as { hash?: unknown; text?: unknown } | undefined;
  const agreementHash = typeof agreement?.hash === 'string' ? agreement.hash : undefined;
  const secret = invitationSecret(code);

  // Arriving from an invitation link (/i/<token>): take the token from the fragment, then clear it.
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (!hash.startsWith(TOKEN_FRAGMENT)) return;
    const found = invitationSecret(hash.slice(TOKEN_FRAGMENT.length));
    window.history.replaceState(null, '', window.location.pathname);
    if (found && 'token' in found) {
      setCode(found.token);
      preview.mutate({ body: found });
    }
    // Once, on arrival.
  }, []);

  return (
    <>
      <PageHead title="Join with an invitation" sub="Enter the code or link token the organizer sent you." />
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          if (secret) preview.mutate({ body: secret });
        }}
      >
        <label>
          <span>Invitation code</span>
          <input value={code} onChange={(e) => setCode(e.target.value)} required />
          {code.trim() && !secret && (
            <small className="error">Enter the 8-character code (like K7Q2-M9XB) or the whole link.</small>
          )}
        </label>
        <div className="row">
          <button type="submit" className="primary" disabled={preview.isPending}>
            Preview
          </button>
        </div>
      </form>
      {preview.error && <p className="error">{errorText(preview.error)}</p>}
      {data && (
        <Card title="Invitation">
          <Value value={data} />
          <p className="muted">By joining you agree to the rules shown above.</p>
          <button
            className="primary"
            disabled={accept.isPending || !agreementHash || !secret}
            onClick={() =>
              accept.mutate(
                { body: { ...secret!, agreementHash: agreementHash! } },
                {
                  onSuccess: (r) => {
                    router.push(r?.groupId ? `/ekubs/${r.groupId}` : '/ekubs');
                  },
                },
              )
            }
          >
            Accept and join
          </button>
          {accept.error && <p className="error">{errorText(accept.error)}</p>}
        </Card>
      )}
    </>
  );
}
