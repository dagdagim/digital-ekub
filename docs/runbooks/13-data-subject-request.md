# Data subject request

Requests: access (export), correction, deletion. Retention for financial records follows D-10;
those records are kept and the person is anonymised instead.

1. Verify identity through the app (signed-in request) or the verified phone — never by email alone.
2. **Access:** compliance reads `GET /admin/users/:id?unmask=true` (audited) and prepares the
   export: profile, KYC status (not document images unless asked), groups, contributions,
   payouts, notifications. Deliver through the app inbox or in person.
3. **Correction:** profile fields through KYC re-review; financial records are never edited —
   a correction is a new record.
4. **Deletion:** the user requests it in the app (`POST /users/me/deletion-request`, status `DELETION_REQUESTED`). Active groups, open
   disputes or unpaid obligations block it; support explains what must finish first. After the
   grace period the account becomes `DELETED`: PII anonymised, financial records kept, sessions
   revoked, notifications stop.
5. Log the request and its completion date (statutory deadline) in the audit reason.
