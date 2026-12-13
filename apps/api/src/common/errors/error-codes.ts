/**
 * Canonical, stable machine error codes. Clients map these to localised messages.
 * Exported to packages/api-contracts/error-codes.json by scripts/generate-openapi.ts.
 * Never rename a code; deprecate and add a new one.
 */
export const ErrorCodes = {
  // generic
  VALIDATION_FAILED: { status: 400, title: 'Request validation failed' },
  UNAUTHENTICATED: { status: 401, title: 'Authentication required' },
  TOKEN_EXPIRED: { status: 401, title: 'Access token expired' },
  FORBIDDEN: { status: 403, title: 'Not allowed' },
  NOT_FOUND: { status: 404, title: 'Resource not found' },
  CONFLICT: { status: 409, title: 'Conflicting state' },
  PRECONDITION_FAILED: { status: 412, title: 'Resource has changed' },
  PAYLOAD_TOO_LARGE: { status: 413, title: 'Request body too large' },
  BUSINESS_RULE_VIOLATION: { status: 422, title: 'Business rule violated' },
  RATE_LIMITED: { status: 429, title: 'Too many requests' },
  INTERNAL_ERROR: { status: 500, title: 'Unexpected error' },
  SERVICE_UNAVAILABLE: { status: 503, title: 'Service temporarily unavailable' },

  // idempotency
  IDEMPOTENCY_KEY_REQUIRED: { status: 400, title: 'Idempotency-Key header required' },
  IDEMPOTENCY_KEY_REUSED: { status: 409, title: 'Idempotency key reused with a different request' },
  REQUEST_IN_PROGRESS: { status: 409, title: 'A request with this idempotency key is in progress' },

  // auth
  INVALID_PHONE_NUMBER: { status: 400, title: 'Invalid Ethiopian mobile number' },
  OTP_INVALID: { status: 400, title: 'Incorrect verification code' },
  OTP_EXPIRED: { status: 410, title: 'Verification code expired' },
  OTP_ATTEMPTS_EXCEEDED: { status: 423, title: 'Too many incorrect codes' },
  OTP_RESEND_TOO_SOON: { status: 429, title: 'Please wait before requesting another code' },
  CONTINUATION_TOKEN_INVALID: { status: 401, title: 'Verification step expired, start again' },
  PHONE_ALREADY_REGISTERED: { status: 409, title: 'Phone number already registered' },
  WEAK_PIN: { status: 422, title: 'PIN is too easy to guess' },
  TERMS_VERSION_OUTDATED: { status: 422, title: 'Please accept the current terms' },
  INVALID_CREDENTIALS: { status: 401, title: 'Phone number or PIN is incorrect' },
  ACCOUNT_LOCKED: { status: 423, title: 'Account temporarily locked' },
  ACCOUNT_SUSPENDED: { status: 403, title: 'Account suspended' },
  REFRESH_TOKEN_INVALID: { status: 401, title: 'Session expired, sign in again' },
  SESSION_REVOKED: { status: 401, title: 'Session ended, sign in again' },
  STEP_UP_REQUIRED: { status: 401, title: 'Please confirm with your PIN' },
  MFA_REQUIRED: { status: 401, title: 'Authenticator code required' },

  // concurrency
  PRECONDITION_REQUIRED: { status: 428, title: 'If-Match header required' },

  // users, KYC, files, payout accounts
  FIELD_LOCKED_BY_VERIFICATION: { status: 422, title: 'Field locked after identity verification' },
  ACCOUNT_HAS_OPEN_OBLIGATIONS: { status: 422, title: 'Account still has open commitments' },
  DELETION_NOT_REQUESTED: { status: 409, title: 'No pending deletion request' },
  VERIFICATION_ALREADY_OPEN: { status: 409, title: 'A verification is already in progress' },
  VERIFICATION_NOT_REVIEWABLE: { status: 409, title: 'Verification is not awaiting review' },
  PROFILE_INCOMPLETE: { status: 422, title: 'Complete your profile first' },
  UNDERAGE: { status: 422, title: 'Minimum age requirement not met' },
  FILE_NOT_READY: { status: 422, title: 'File is not available' },
  FILE_ALREADY_FINALIZED: { status: 409, title: 'File was already submitted' },
  DOCUMENT_EXPIRED: { status: 422, title: 'Document has expired' },
  PAYOUT_PROVIDER_UNSUPPORTED: { status: 422, title: 'Payout provider not supported' },
  PAYOUT_ACCOUNT_LIMIT: { status: 422, title: 'Too many payout accounts' },

  // Ekub groups
  KYC_LEVEL_INSUFFICIENT: { status: 403, title: 'Higher identity verification level required' },
  PLAN_LIMIT_REACHED: { status: 403, title: 'Plan limit reached' },
  OPERATING_MODE_NOT_AVAILABLE: { status: 422, title: 'Operating mode not available' },
  PUBLIC_EKUB_DISABLED: { status: 422, title: 'Public Ekub groups are not available' },
  SCHEDULE_INVALID: { status: 422, title: 'Schedule rules are inconsistent' },
  INVALID_GROUP_STATE: { status: 422, title: 'Action not allowed in the group’s current state' },
  RULES_LOCKED_USE_PROPOSAL: { status: 422, title: 'Rules are locked; propose a rule change' },
  POSITIONS_INCOMPLETE: { status: 422, title: 'Payout positions incomplete' },
  POSITION_CONFLICT: { status: 422, title: 'Payout positions conflict' },
  ACTIVATION_PRECONDITION_FAILED: { status: 422, title: 'Group cannot be activated yet' },
  GROUP_ALREADY_ACTIVE: { status: 422, title: 'Group is already active' },
  AGREEMENT_HASH_MISMATCH: { status: 422, title: 'Agreement changed; review it again' },
  ROLE_CHANGE_NOT_ALLOWED: { status: 422, title: 'Role change not allowed' },
  EXIT_NOT_PERMITTED_BY_POLICY: { status: 422, title: 'Leaving is not permitted by the group rules' },
  REMOVAL_NOT_PERMITTED: { status: 422, title: 'Member cannot be removed now' },
  GROUP_NOT_RECRUITING: { status: 422, title: 'Group is not recruiting' },
  GROUP_FULL: { status: 409, title: 'Group is full' },
  ALREADY_MEMBER: { status: 409, title: 'Already a member of this group' },
  INVITATION_NOT_FOUND: { status: 404, title: 'Invitation not found' },
  INVITATION_EXPIRED: { status: 410, title: 'Invitation expired' },
  APPLICATION_ALREADY_OPEN: { status: 409, title: 'Application already submitted' },
  APPLICATION_LIMIT_REACHED: { status: 422, title: 'Too many open applications' },
  APPLICATION_NOT_PENDING: { status: 409, title: 'Application is no longer pending' },
  APPLICANT_NO_LONGER_ELIGIBLE: { status: 422, title: 'Applicant is no longer eligible' },
  NOT_ELIGIBLE: { status: 422, title: 'Not eligible to join' },
  PROPOSAL_ALREADY_OPEN: { status: 409, title: 'A rule change is already open' },
  PROPOSAL_CLOSED: { status: 410, title: 'Rule change proposal is closed' },
  ALREADY_DECIDED: { status: 409, title: 'Already decided' },
  RULE_CHANGE_NOT_ALLOWED: { status: 422, title: 'This rule cannot be changed after activation' },
  ANNOUNCEMENT_LIMIT_REACHED: { status: 429, title: 'Daily announcement limit reached' },
} as const;

export type ErrorCode = keyof typeof ErrorCodes;
