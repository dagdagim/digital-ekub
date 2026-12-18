'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Card, PageHead, Value } from '@/components/ui';
import { errorText, useCommand } from '@/lib/api';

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
  const secret = code.includes('-') || code.length > 12 ? { token: code.trim() } : { code: code.trim() };

  return (
    <>
      <PageHead title="Join with an invitation" sub="Enter the code or link token the organizer sent you." />
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          preview.mutate({ body: secret });
        }}
      >
        <label>
          <span>Invitation code</span>
          <input value={code} onChange={(e) => setCode(e.target.value)} required />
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
            disabled={accept.isPending || !agreementHash}
            onClick={() =>
              accept.mutate(
                { body: { ...secret, agreementHash: agreementHash! } },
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
