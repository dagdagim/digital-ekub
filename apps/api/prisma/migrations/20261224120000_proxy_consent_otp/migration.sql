-- A member consents, by a code sent to their phone, to a relative managing their Ekubs.
ALTER TYPE "OtpPurpose" ADD VALUE IF NOT EXISTS 'PROXY_CONSENT';
