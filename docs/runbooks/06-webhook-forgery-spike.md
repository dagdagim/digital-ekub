# Webhook forgery spike

**Signal:** `WEBHOOK_FORGERY_SPIKE` — more than `OPS_WEBHOOK_FORGERY_ALERT_COUNT` signature failures
in 10 minutes.

Forged deliveries are stored as `SIGNATURE_INVALID`, answered 401 and recorded as
`WEBHOOK_FORGERY` risk events. They cannot change a payment: success needs our own provider query.

## Diagnose

1. `GET /admin/risk-events?type=WEBHOOK_FORGERY` — source IPs, provider codes.
2. Is it a real provider whose secret changed (all deliveries failing), or an attacker (mixed)?

## Act

* Provider rotated its secret: update the secret file and restart (see [12](12-key-rotation.md));
  ask the provider to redeliver.
* Attack: block the source at the edge (WAF/ingress allow-list for provider IP ranges). Check that
  no payment changed state without a matching provider query (the events timeline shows it).

## Close

Failures back to baseline; risk events reviewed (`PATCH /admin/risk-events/:id`).
