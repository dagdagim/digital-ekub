# SMS outage or OTP delivery failure

**Signals:** `critical-sms` jobs failing or in the DLQ, support reports that codes do not arrive,
`SMS_VOLUME` (more than `SMS_HOURLY_ALERT_THRESHOLD` per hour — possible SMS pumping).

## Outage

1. Check the gateway status and our account balance with the aggregator.
2. OTP jobs retry with backoff; there is no voice fallback (D-27). Tell support to advise users
   to retry later; do not read codes to callers.
3. Dead-lettered OTP jobs are not replayable (no stored payload): users request a new code.
4. Payment and security notices also go to push and the in-app inbox, so nothing is lost.

## Pumping (volume spike)

1. Find the source: `GET /admin/audit-logs?action=auth.` for registration/OTP bursts by IP range.
2. Tighten rate limits at the edge for the offending ranges; consider pausing new registrations.
3. Ask the aggregator to block premium destination ranges.

## Close

Delivery back to normal for 1 h, volume at baseline, spend reconciled with the aggregator invoice.
