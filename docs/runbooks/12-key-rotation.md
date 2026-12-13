# Key and secret rotation

Secrets are files under `SECRETS_DIR` (mounted from the secret manager), never environment values
in production and never in the repository.

| Secret | Rotation | Notes |
|---|---|---|
| JWT signing keys | Every 90 days, or at once on leak | Publish the new key, keep the old one for verification until access tokens expire |
| Field-encryption key (PII, TOTP) | Yearly | Key ids allow decrypt with old, encrypt with new; re-encrypt job afterwards |
| Payment provider credentials / webhook secrets | Per provider policy, on leak | Coordinate the switch time with the provider; forged-webhook alerts during the switch are expected |
| SMS gateway API key (`SMS_GATEWAY_API_KEY_FILE`) | Yearly, on leak | Read at first send; restart workers after replacing the file |
| FCM service account (`FCM_SERVICE_ACCOUNT_FILE`) | Yearly, on leak | Create the new key in the cloud console, replace the file, restart, delete the old key |
| Database passwords | 90 days | Rotate the runtime role; migrations use a separate owner role |

Procedure:

1. Create the new secret in the secret manager.
2. Roll the deployment (API, then workers). Health checks must pass.
3. Revoke the old secret at the source.
4. Record the rotation in the change log (who, when, which secret id — never the value).

On suspected leak: rotate first, investigate second; check the audit log for use of the leaked
credential.
