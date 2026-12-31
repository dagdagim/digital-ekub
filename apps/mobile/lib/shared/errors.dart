import 'package:flutter_riverpod/misc.dart' show ProviderException;

import '../core/net/problem.dart';
import '../l10n/app_localizations.dart';

/// The customer-facing message for an error (docs/16: error-code mapping). Codes the app does
/// not know fall back to the API's own text in English, or a generic message in Amharic.
String problemText(AppLocalizations l, Object error) {
  final e = error is ProviderException ? error.exception : error;
  final p = ApiProblem.from(e);
  return switch (p.code) {
    ApiProblem.offline => l.errorOffline,
    ApiProblem.timeout => l.errorTimeout,
    'INVALID_CREDENTIALS' => l.errorInvalidCredentials,
    'ACCOUNT_LOCKED' => l.errorAccountLocked,
    'ACCOUNT_SUSPENDED' => l.errorAccountSuspended,
    'OTP_INVALID' => l.errorOtpInvalid,
    'OTP_EXPIRED' => l.errorOtpExpired,
    'OTP_ATTEMPTS_EXCEEDED' => l.errorOtpAttempts,
    'OTP_RESEND_TOO_SOON' => l.errorOtpResend,
    'PHONE_ALREADY_REGISTERED' => l.errorPhoneRegistered,
    'WEAK_PIN' => l.errorWeakPin,
    'INVALID_PHONE_NUMBER' => l.errorInvalidPhone,
    'RATE_LIMITED' => l.errorRateLimited,
    'CONTINUATION_TOKEN_INVALID' => l.errorStepExpired,
    'SESSION_REVOKED' || 'REFRESH_TOKEN_INVALID' => l.errorSessionRevoked,
    'KYC_LEVEL_INSUFFICIENT' => l.errorKycLevel,
    'GROUP_FULL' => l.errorGroupFull,
    'ALREADY_MEMBER' => l.errorAlreadyMember,
    'INVITATION_NOT_FOUND' => l.errorInvitationNotFound,
    'INVITATION_EXPIRED' => l.errorInvitationExpired,
    'AGREEMENT_HASH_MISMATCH' => l.errorAgreementChanged,
    'OBLIGATION_ALREADY_SETTLED' => l.errorAlreadySettled,
    'PAYMENT_ALREADY_IN_PROGRESS' || 'SETTLEMENT_ALREADY_PENDING' => l.errorPaymentInProgress,
    'PROVIDER_UNAVAILABLE' => l.errorProviderUnavailable,
    'EXIT_NOT_PERMITTED_BY_POLICY' => l.errorExitNotAllowed,
    'SERVICE_UNAVAILABLE' || 'INTERNAL_ERROR' => l.errorUnavailable,
    'VALIDATION_FAILED' => l.errorValidation,
    'NOT_FOUND' => l.errorNotFound,
    'FORBIDDEN' => l.errorForbidden,
    'REQUEST_IN_PROGRESS' => l.errorInProgress,
    'PAYOUTS_PAUSED' => l.errorPayoutsPaused,
    'ATTESTATION_CLOSED' => l.errorAttestationClosed,
    'SUBSCRIPTION_REQUIRED' => l.errorSubscriptionRequired,
    'ORGANIZER_AGREEMENT_REQUIRED' => l.errorTermsRequired,
    'ORGANIZER_AGREEMENT_OUTDATED' => l.errorTermsChanged,
    'SCHEDULE_INVALID' => l.errorScheduleInvalid,
    'OPERATING_MODE_NOT_AVAILABLE' => l.errorModeNotAvailable,
    'PLAN_LIMIT_REACHED' => l.errorPlanLimit,
    'INVALID_GROUP_STATE' => l.errorGroupState,
    'PRECONDITION_FAILED' => l.errorChangedMeanwhile,
    _ => l.localeName == 'en' ? (p.detail ?? p.title ?? l.errorUnknown) : l.errorUnknown,
  };
}

/// Every API error code the app maps to its own text (kept in step with error-codes.json by a
/// test).
const mappedErrorCodes = {
  'INVALID_CREDENTIALS', 'ACCOUNT_LOCKED', 'ACCOUNT_SUSPENDED', 'OTP_INVALID', 'OTP_EXPIRED', //
  'OTP_ATTEMPTS_EXCEEDED', 'OTP_RESEND_TOO_SOON', 'PHONE_ALREADY_REGISTERED', 'WEAK_PIN',
  'INVALID_PHONE_NUMBER', 'RATE_LIMITED', 'CONTINUATION_TOKEN_INVALID', 'SESSION_REVOKED',
  'REFRESH_TOKEN_INVALID', 'KYC_LEVEL_INSUFFICIENT', 'GROUP_FULL', 'ALREADY_MEMBER',
  'INVITATION_NOT_FOUND', 'INVITATION_EXPIRED', 'AGREEMENT_HASH_MISMATCH',
  'OBLIGATION_ALREADY_SETTLED', 'PAYMENT_ALREADY_IN_PROGRESS', 'SETTLEMENT_ALREADY_PENDING',
  'PROVIDER_UNAVAILABLE', 'EXIT_NOT_PERMITTED_BY_POLICY', 'SERVICE_UNAVAILABLE', 'INTERNAL_ERROR',
  'VALIDATION_FAILED', 'NOT_FOUND', 'FORBIDDEN', 'REQUEST_IN_PROGRESS', 'PAYOUTS_PAUSED',
  'ATTESTATION_CLOSED', 'SUBSCRIPTION_REQUIRED', 'ORGANIZER_AGREEMENT_REQUIRED',
  'ORGANIZER_AGREEMENT_OUTDATED', 'SCHEDULE_INVALID', 'OPERATING_MODE_NOT_AVAILABLE', 'PLAN_LIMIT_REACHED',
  'INVALID_GROUP_STATE', 'PRECONDITION_FAILED',
};
