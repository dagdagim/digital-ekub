-- CreateEnum
CREATE TYPE "UserKind" AS ENUM ('CUSTOMER', 'STAFF');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'LOCKED', 'DELETION_REQUESTED', 'DELETED');

-- CreateEnum
CREATE TYPE "KycLevel" AS ENUM ('L0_PHONE', 'L1_BASIC', 'L2_VERIFIED');

-- CreateEnum
CREATE TYPE "Locale" AS ENUM ('am', 'en');

-- CreateEnum
CREATE TYPE "SessionAudience" AS ENUM ('APP', 'WEB', 'ADMIN');

-- CreateEnum
CREATE TYPE "DevicePlatform" AS ENUM ('ANDROID', 'IOS', 'WEB');

-- CreateEnum
CREATE TYPE "OtpPurpose" AS ENUM ('REGISTRATION', 'LOGIN_NEW_DEVICE', 'PIN_RESET', 'PHONE_CHANGE', 'STEP_UP');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'IN_REVIEW', 'INFO_REQUESTED', 'APPROVED', 'REJECTED', 'EXPIRED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('FAYDA_NATIONAL_ID', 'KEBELE_ID', 'PASSPORT', 'DRIVING_LICENSE', 'SELFIE', 'PROOF_OF_ADDRESS', 'TRADE_LICENSE');

-- CreateEnum
CREATE TYPE "ReviewAction" AS ENUM ('CLAIM', 'APPROVE', 'REJECT', 'REQUEST_INFO', 'ESCALATE', 'REVOKE');

-- CreateEnum
CREATE TYPE "FilePurpose" AS ENUM ('KYC_DOCUMENT', 'DISPUTE_EVIDENCE', 'ATTESTATION_EVIDENCE', 'RECEIPT', 'RECONCILIATION_STATEMENT', 'REPORT_EXPORT');

-- CreateEnum
CREATE TYPE "FileScanStatus" AS ENUM ('PENDING', 'CLEAN', 'REJECTED', 'FAILED');

-- CreateEnum
CREATE TYPE "PayoutAccountStatus" AS ENUM ('PENDING_COOLDOWN', 'ACTIVE', 'DISABLED');

-- CreateEnum
CREATE TYPE "NameMatchStatus" AS ENUM ('UNVERIFIED', 'MATCHED', 'MISMATCH');

-- CreateEnum
CREATE TYPE "GroupVisibility" AS ENUM ('PRIVATE', 'PUBLIC');

-- CreateEnum
CREATE TYPE "GroupStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'RECRUITING', 'READY', 'ACTIVE', 'SUSPENDED', 'COMPLETED', 'CLOSED', 'CANCELLED', 'TERMINATED');

-- CreateEnum
CREATE TYPE "GroupVerificationStatus" AS ENUM ('UNVERIFIED', 'PENDING', 'VERIFIED', 'REVOKED');

-- CreateEnum
CREATE TYPE "OperatingMode" AS ENUM ('TRACKING', 'PROVIDER_COLLECTED', 'PARTNER_HELD');

-- CreateEnum
CREATE TYPE "ContributionFrequency" AS ENUM ('DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY');

-- CreateEnum
CREATE TYPE "ScheduleCalendar" AS ENUM ('GREGORIAN', 'ETHIOPIAN');

-- CreateEnum
CREATE TYPE "PayoutAllocationMethod" AS ENUM ('PREDETERMINED_ROTATION', 'ORGANIZER_MANAGED', 'MEMBER_AGREED');

-- CreateEnum
CREATE TYPE "ContributionCollector" AS ENUM ('RECIPIENT_DIRECT', 'ORGANIZER', 'PLATFORM');

-- CreateEnum
CREATE TYPE "ShortfallPolicy" AS ENUM ('BLOCK_UNTIL_SETTLED', 'PAY_PRO_RATA_WITH_CONSENT', 'ORGANIZER_GUARANTEE');

-- CreateEnum
CREATE TYPE "LateFeeType" AS ENUM ('NONE', 'FIXED', 'BASIS_POINTS');

-- CreateEnum
CREATE TYPE "RuleVersionStatus" AS ENUM ('DRAFT', 'ACTIVE', 'SUPERSEDED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ConsentRequirement" AS ENUM ('UNANIMOUS', 'SUPERMAJORITY');

-- CreateEnum
CREATE TYPE "ProposalStatus" AS ENUM ('OPEN', 'APPROVED', 'REJECTED', 'EXPIRED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "ConsentDecision" AS ENUM ('ACCEPT', 'REJECT');

-- CreateEnum
CREATE TYPE "MembershipRole" AS ENUM ('ORGANIZER', 'GROUP_ADMIN', 'MEMBER');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('PENDING_CONFIRMATION', 'CONFIRMED', 'ACTIVE', 'SUSPENDED', 'EXITED', 'REMOVED', 'REPLACED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "JoinSource" AS ENUM ('FOUNDER', 'INVITATION', 'APPLICATION', 'SUBSTITUTION');

-- CreateEnum
CREATE TYPE "InvitationChannel" AS ENUM ('LINK', 'CODE', 'DIRECT');

-- CreateEnum
CREATE TYPE "InvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'REVOKED', 'EXHAUSTED');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'WAITLISTED', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'EXPIRED');

-- CreateEnum
CREATE TYPE "RoundStatus" AS ENUM ('SCHEDULED', 'COLLECTING', 'COLLECTION_COMPLETE', 'OVERDUE', 'PAYOUT_PENDING', 'PAYOUT_IN_PROGRESS', 'COMPLETED', 'SUSPENDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ObligationStatus" AS ENUM ('SCHEDULED', 'DUE', 'PROCESSING', 'SETTLED', 'OVERDUE', 'DEFAULTED', 'WAIVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EvidenceClass" AS ENUM ('PROVIDER_VERIFIED', 'PARTNER_VERIFIED', 'MUTUAL_ATTESTATION');

-- CreateEnum
CREATE TYPE "ContributionStatus" AS ENUM ('PENDING_ATTESTATION', 'CONFIRMED', 'REJECTED', 'REVERSED');

-- CreateEnum
CREATE TYPE "OffPlatformMethod" AS ENUM ('CASH', 'MOBILE_MONEY_P2P', 'BANK_TRANSFER', 'OTHER');

-- CreateEnum
CREATE TYPE "AttesterRole" AS ENUM ('PAYER', 'RECIPIENT', 'ORGANIZER');

-- CreateEnum
CREATE TYPE "AttestationDecision" AS ENUM ('CONFIRM', 'DENY');

-- CreateEnum
CREATE TYPE "ProviderEnvironment" AS ENUM ('SANDBOX', 'LIVE');

-- CreateEnum
CREATE TYPE "PaymentDirection" AS ENUM ('COLLECTION', 'DISBURSEMENT');

-- CreateEnum
CREATE TYPE "PaymentPurpose" AS ENUM ('CONTRIBUTION', 'LATE_FEE', 'SUBSCRIPTION', 'PAYOUT', 'REFUND');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('CREATED', 'PENDING_PROVIDER', 'SUCCEEDED', 'FAILED', 'EXPIRED', 'CANCELLED', 'REVERSED', 'NEEDS_REVIEW');

-- CreateEnum
CREATE TYPE "PaymentEventSource" AS ENUM ('API', 'WEBHOOK', 'STATUS_POLL', 'RECONCILIATION', 'STAFF');

-- CreateEnum
CREATE TYPE "WebhookStatus" AS ENUM ('RECEIVED', 'SIGNATURE_INVALID', 'PROCESSED', 'DUPLICATE', 'UNMATCHED', 'FAILED');

-- CreateEnum
CREATE TYPE "PayoutRequestStatus" AS ENUM ('PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXECUTING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "ApprovalDecisionType" AS ENUM ('APPROVE', 'REJECT');

-- CreateEnum
CREATE TYPE "PayoutStatus" AS ENUM ('QUEUED', 'SUBMITTED', 'AWAITING_RECIPIENT_CONFIRMATION', 'CONFIRMED', 'FAILED', 'REVERSED', 'NEEDS_REVIEW');

-- CreateEnum
CREATE TYPE "LedgerBook" AS ENUM ('CUSTODY', 'TRACKING');

-- CreateEnum
CREATE TYPE "LedgerAccountType" AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE');

-- CreateEnum
CREATE TYPE "EntryDirection" AS ENUM ('DEBIT', 'CREDIT');

-- CreateEnum
CREATE TYPE "LedgerOwnerType" AS ENUM ('PLATFORM', 'PROVIDER', 'GROUP', 'MEMBERSHIP');

-- CreateEnum
CREATE TYPE "LedgerTransactionType" AS ENUM ('CONTRIBUTION_RECEIVED', 'CONTRIBUTION_FEE', 'LATE_FEE_RECEIVED', 'PAYOUT_RESERVED', 'PAYOUT_SETTLED', 'PAYOUT_RELEASED', 'PROVIDER_FEE', 'REFUND_RESERVED', 'REFUND_SETTLED', 'SUBSCRIPTION_PAYMENT', 'SUSPENSE_RECEIPT', 'SUSPENSE_RESOLUTION', 'RECONCILIATION_ADJUSTMENT', 'REVERSAL', 'OFFPLATFORM_CONTRIBUTION', 'OFFPLATFORM_PAYOUT');

-- CreateEnum
CREATE TYPE "ReconRunStatus" AS ENUM ('RUNNING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "ReconResult" AS ENUM ('MATCHED', 'AMOUNT_MISMATCH', 'STATUS_MISMATCH', 'MISSING_INTERNAL', 'MISSING_AT_PROVIDER', 'DUPLICATE');

-- CreateEnum
CREATE TYPE "ReconResolution" AS ENUM ('UNRESOLVED', 'RESOLVED_NO_ACTION', 'RESOLVED_ADJUSTED', 'ESCALATED');

-- CreateEnum
CREATE TYPE "FeeKind" AS ENUM ('SUBSCRIPTION', 'CONTRIBUTION_SERVICE_FEE', 'PAYOUT_SERVICE_FEE');

-- CreateEnum
CREATE TYPE "FeeCalculation" AS ENUM ('FIXED', 'BASIS_POINTS', 'FIXED_PLUS_BASIS_POINTS');

-- CreateEnum
CREATE TYPE "FeeBearer" AS ENUM ('PAYER', 'RECIPIENT', 'PLATFORM');

-- CreateEnum
CREATE TYPE "FeeScheduleStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'ACTIVE', 'RETIRED');

-- CreateEnum
CREATE TYPE "FeeRecordStatus" AS ENUM ('ASSESSED', 'COLLECTED', 'WAIVED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "PlanTier" AS ENUM ('FREE', 'PREMIUM', 'PROFESSIONAL', 'ENTERPRISE');

-- CreateEnum
CREATE TYPE "BillingInterval" AS ENUM ('MONTHLY', 'QUARTERLY', 'YEARLY');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'OPEN', 'PAID', 'VOID', 'UNCOLLECTIBLE');

-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('PUSH', 'SMS', 'IN_APP');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'DELIVERED', 'FAILED', 'SUPPRESSED');

-- CreateEnum
CREATE TYPE "DisputeCategory" AS ENUM ('PAYMENT_NOT_RECORDED', 'INCORRECT_AMOUNT', 'PAYOUT_NOT_RECEIVED', 'UNAUTHORISED_TRANSACTION', 'ORGANIZER_MISCONDUCT', 'MEMBER_DEFAULT', 'REFUND_REQUEST', 'ACCOUNT_ACCESS', 'OTHER');

-- CreateEnum
CREATE TYPE "DisputeStatus" AS ENUM ('OPEN', 'ASSIGNED', 'AWAITING_INFO', 'UNDER_REVIEW', 'ESCALATED', 'RESOLVED', 'REJECTED', 'CLOSED');

-- CreateEnum
CREATE TYPE "DisputePriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "NoteVisibility" AS ENUM ('INTERNAL', 'PARTICIPANTS');

-- CreateEnum
CREATE TYPE "ActorType" AS ENUM ('CUSTOMER', 'STAFF', 'SYSTEM', 'PROVIDER');

-- CreateEnum
CREATE TYPE "RiskSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "RiskEventStatus" AS ENUM ('OPEN', 'ACKNOWLEDGED', 'ACTIONED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "IdempotencyState" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "ApprovalRequestType" AS ENUM ('FEE_SCHEDULE_ACTIVATION', 'ROLE_GRANT', 'LEDGER_ADJUSTMENT', 'OBLIGATION_WAIVER', 'REFUND', 'SYSTEM_CONFIG_CHANGE', 'GROUP_TERMINATION');

-- CreateEnum
CREATE TYPE "ApprovalRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'CANCELLED', 'EXECUTED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "kind" "UserKind" NOT NULL DEFAULT 'CUSTOMER',
    "phone_e164" VARCHAR(16),
    "email" VARCHAR(254),
    "status" "UserStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "kyc_level" "KycLevel" NOT NULL DEFAULT 'L0_PHONE',
    "preferred_locale" "Locale" NOT NULL DEFAULT 'am',
    "phone_verified_at" TIMESTAMPTZ(6),
    "terms_version" VARCHAR(20),
    "privacy_version" VARCHAR(20),
    "terms_accepted_at" TIMESTAMPTZ(6),
    "last_login_at" TIMESTAMPTZ(6),
    "suspended_at" TIMESTAMPTZ(6),
    "suspension_reason" VARCHAR(500),
    "deletion_requested_at" TIMESTAMPTZ(6),
    "anonymised_at" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_profiles" (
    "user_id" UUID NOT NULL,
    "given_name" VARCHAR(100) NOT NULL,
    "father_name" VARCHAR(100) NOT NULL,
    "grandfather_name" VARCHAR(100),
    "display_name" VARCHAR(100),
    "date_of_birth" DATE,
    "region" VARCHAR(100),
    "city" VARCHAR(100),
    "sub_city" VARCHAR(100),
    "woreda" VARCHAR(50),
    "kebele" VARCHAR(50),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "user_credentials" (
    "user_id" UUID NOT NULL,
    "pin_hash" VARCHAR(255),
    "pin_set_at" TIMESTAMPTZ(6),
    "failed_pin_attempts" INTEGER NOT NULL DEFAULT 0,
    "pin_locked_until" TIMESTAMPTZ(6),
    "password_hash" VARCHAR(255),
    "password_set_at" TIMESTAMPTZ(6),
    "totp_secret_enc" BYTEA,
    "totp_enabled_at" TIMESTAMPTZ(6),
    "recovery_code_hashes" TEXT[],
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_credentials_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "key" VARCHAR(64) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(500),
    "applies_to" "UserKind" NOT NULL,
    "is_system" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "key" VARCHAR(100) NOT NULL,
    "description" VARCHAR(500),
    "requires_step_up" BOOLEAN NOT NULL DEFAULT false,
    "requires_dual_control" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id","permission_id")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "granted_by_id" UUID,
    "granted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "devices" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "installation_id" VARCHAR(64) NOT NULL,
    "platform" "DevicePlatform" NOT NULL,
    "model" VARCHAR(100),
    "os_version" VARCHAR(50),
    "app_version" VARCHAR(30),
    "fcm_token" VARCHAR(512),
    "trusted_at" TIMESTAMPTZ(6),
    "last_seen_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "device_id" UUID,
    "audience" "SessionAudience" NOT NULL,
    "ip_address" INET,
    "user_agent" VARCHAR(500),
    "step_up_at" TIMESTAMPTZ(6),
    "last_used_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "absolute_expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "revoke_reason" VARCHAR(100),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "session_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    "replaced_by_id" UUID,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "otp_challenges" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "phone_e164" VARCHAR(16) NOT NULL,
    "user_id" UUID,
    "purpose" "OtpPurpose" NOT NULL,
    "code_hash" CHAR(64) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 5,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),
    "ip_address" INET,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "otp_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "identity_verifications" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "target_level" "KycLevel" NOT NULL,
    "status" "VerificationStatus" NOT NULL DEFAULT 'DRAFT',
    "provider" VARCHAR(50) NOT NULL DEFAULT 'MANUAL',
    "provider_reference" VARCHAR(200),
    "submitted_at" TIMESTAMPTZ(6),
    "decided_at" TIMESTAMPTZ(6),
    "rejection_reason_code" VARCHAR(64),
    "expires_at" TIMESTAMPTZ(6),
    "superseded_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "identity_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_documents" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "verification_id" UUID NOT NULL,
    "type" "DocumentType" NOT NULL,
    "file_id" UUID NOT NULL,
    "document_number_enc" BYTEA,
    "document_number_hash" CHAR(64),
    "issued_on" DATE,
    "expires_on" DATE,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_reviews" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "verification_id" UUID NOT NULL,
    "reviewer_id" UUID NOT NULL,
    "action" "ReviewAction" NOT NULL,
    "reason_code" VARCHAR(64),
    "note" VARCHAR(2000),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "file_objects" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "owner_id" UUID,
    "purpose" "FilePurpose" NOT NULL,
    "bucket" VARCHAR(100) NOT NULL,
    "object_key" VARCHAR(500) NOT NULL,
    "content_type" VARCHAR(100) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "scan_status" "FileScanStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "purged_at" TIMESTAMPTZ(6),

    CONSTRAINT "file_objects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_accounts" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "provider_code" VARCHAR(50) NOT NULL,
    "account_identifier_enc" BYTEA NOT NULL,
    "account_identifier_hash" CHAR(64) NOT NULL,
    "account_identifier_masked" VARCHAR(30) NOT NULL,
    "account_holder_name" VARCHAR(200) NOT NULL,
    "name_match_status" "NameMatchStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "status" "PayoutAccountStatus" NOT NULL DEFAULT 'PENDING_COOLDOWN',
    "cooldown_until" TIMESTAMPTZ(6),
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "disabled_at" TIMESTAMPTZ(6),

    CONSTRAINT "payout_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ekub_groups" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "reference_code" VARCHAR(16) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(2000),
    "visibility" "GroupVisibility" NOT NULL,
    "status" "GroupStatus" NOT NULL DEFAULT 'DRAFT',
    "operating_mode" "OperatingMode" NOT NULL DEFAULT 'TRACKING',
    "organizer_id" UUID NOT NULL,
    "current_rule_version_id" UUID,
    "verification_status" "GroupVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "member_count" INTEGER NOT NULL DEFAULT 0,
    "activated_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "closed_at" TIMESTAMPTZ(6),
    "cancelled_at" TIMESTAMPTZ(6),
    "status_reason" VARCHAR(500),
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ekub_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ekub_rules" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "group_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "RuleVersionStatus" NOT NULL DEFAULT 'DRAFT',
    "currency" CHAR(3) NOT NULL DEFAULT 'ETB',
    "contribution_amount" BIGINT NOT NULL,
    "frequency" "ContributionFrequency" NOT NULL,
    "schedule_calendar" "ScheduleCalendar" NOT NULL DEFAULT 'GREGORIAN',
    "timezone" VARCHAR(50) NOT NULL DEFAULT 'Africa/Addis_Ababa',
    "max_members" INTEGER NOT NULL,
    "number_of_rounds" INTEGER NOT NULL,
    "start_date" DATE NOT NULL,
    "deadline_offset_days" INTEGER NOT NULL DEFAULT 0,
    "deadline_local_time" TIME(0) NOT NULL,
    "grace_period_hours" INTEGER NOT NULL DEFAULT 24,
    "default_after_days" INTEGER NOT NULL DEFAULT 14,
    "payout_offset_days" INTEGER NOT NULL DEFAULT 1,
    "payout_allocation_method" "PayoutAllocationMethod" NOT NULL,
    "contribution_collector" "ContributionCollector" NOT NULL,
    "shortfall_policy" "ShortfallPolicy" NOT NULL DEFAULT 'BLOCK_UNTIL_SETTLED',
    "late_fee_type" "LateFeeType" NOT NULL DEFAULT 'NONE',
    "late_fee_amount" BIGINT,
    "late_fee_basis_points" INTEGER,
    "requires_join_approval" BOOLEAN NOT NULL DEFAULT true,
    "min_kyc_level" "KycLevel" NOT NULL DEFAULT 'L1_BASIC',
    "membership_requirements" JSONB NOT NULL,
    "cancellation_policy" JSONB NOT NULL,
    "exit_policy" JSONB NOT NULL,
    "agreement_text" TEXT NOT NULL,
    "agreement_locale" "Locale" NOT NULL,
    "agreement_hash" CHAR(64) NOT NULL,
    "activated_at" TIMESTAMPTZ(6),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ekub_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rule_change_proposals" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "group_id" UUID NOT NULL,
    "from_version_id" UUID NOT NULL,
    "to_version_id" UUID NOT NULL,
    "proposed_by_id" UUID NOT NULL,
    "reason" VARCHAR(2000) NOT NULL,
    "consent_requirement" "ConsentRequirement" NOT NULL DEFAULT 'UNANIMOUS',
    "status" "ProposalStatus" NOT NULL DEFAULT 'OPEN',
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "decided_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rule_change_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rule_change_consents" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "proposal_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "decision" "ConsentDecision" NOT NULL,
    "decided_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rule_change_consents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "memberships" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "group_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "MembershipRole" NOT NULL DEFAULT 'MEMBER',
    "status" "MembershipStatus" NOT NULL DEFAULT 'PENDING_CONFIRMATION',
    "join_source" "JoinSource" NOT NULL,
    "invitation_id" UUID,
    "application_id" UUID,
    "agreed_rule_version_id" UUID,
    "agreed_at" TIMESTAMPTZ(6),
    "agreement_hash" CHAR(64),
    "activated_at" TIMESTAMPTZ(6),
    "ended_at" TIMESTAMPTZ(6),
    "end_reason" VARCHAR(500),
    "replaced_by_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "membership_events" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "membership_id" UUID NOT NULL,
    "type" VARCHAR(64) NOT NULL,
    "from_status" "MembershipStatus",
    "to_status" "MembershipStatus",
    "actor_type" "ActorType" NOT NULL,
    "actor_id" UUID,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "membership_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_positions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "group_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "method" "PayoutAllocationMethod" NOT NULL,
    "assigned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payout_positions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitations" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "group_id" UUID NOT NULL,
    "invited_by_id" UUID NOT NULL,
    "channel" "InvitationChannel" NOT NULL,
    "invitee_phone_e164" VARCHAR(16),
    "invitee_user_id" UUID,
    "token_hash" CHAR(64),
    "code_hash" CHAR(64),
    "status" "InvitationStatus" NOT NULL DEFAULT 'PENDING',
    "max_uses" INTEGER NOT NULL DEFAULT 1,
    "use_count" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "membership_applications" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "group_id" UUID NOT NULL,
    "applicant_id" UUID NOT NULL,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'SUBMITTED',
    "message" VARCHAR(1000),
    "eligibility_snapshot" JSONB NOT NULL,
    "waitlist_position" INTEGER,
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "decision_reason_code" VARCHAR(64),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "membership_applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcements" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "group_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "body" VARCHAR(5000) NOT NULL,
    "published_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rounds" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "group_id" UUID NOT NULL,
    "rule_version_id" UUID NOT NULL,
    "round_number" INTEGER NOT NULL,
    "status" "RoundStatus" NOT NULL DEFAULT 'SCHEDULED',
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "contribution_deadline" TIMESTAMPTZ(6) NOT NULL,
    "grace_ends_at" TIMESTAMPTZ(6) NOT NULL,
    "scheduled_payout_at" TIMESTAMPTZ(6) NOT NULL,
    "recipient_membership_id" UUID,
    "expected_pool_amount" BIGINT NOT NULL,
    "payout_amount" BIGINT,
    "opened_at" TIMESTAMPTZ(6),
    "collection_completed_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "status_reason" VARCHAR(500),
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rounds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contribution_obligations" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "round_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "amount_due" BIGINT NOT NULL,
    "late_fee_due" BIGINT NOT NULL DEFAULT 0,
    "due_at" TIMESTAMPTZ(6) NOT NULL,
    "grace_ends_at" TIMESTAMPTZ(6) NOT NULL,
    "status" "ObligationStatus" NOT NULL DEFAULT 'SCHEDULED',
    "settled_at" TIMESTAMPTZ(6),
    "is_late" BOOLEAN NOT NULL DEFAULT false,
    "status_reason" VARCHAR(500),
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "contribution_obligations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contributions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "obligation_id" UUID NOT NULL,
    "payer_user_id" UUID NOT NULL,
    "amount" BIGINT NOT NULL,
    "evidence_class" "EvidenceClass" NOT NULL,
    "status" "ContributionStatus" NOT NULL,
    "payment_transaction_id" UUID,
    "off_platform_method" "OffPlatformMethod",
    "external_reference" VARCHAR(200),
    "evidence_file_id" UUID,
    "paid_at" TIMESTAMPTZ(6) NOT NULL,
    "confirmed_at" TIMESTAMPTZ(6),
    "ledger_transaction_id" UUID,
    "reversed_at" TIMESTAMPTZ(6),
    "reversal_ledger_txn_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "contributions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contribution_attestations" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "contribution_id" UUID NOT NULL,
    "attester_user_id" UUID NOT NULL,
    "role" "AttesterRole" NOT NULL,
    "decision" "AttestationDecision" NOT NULL,
    "note" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contribution_attestations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_providers" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "code" VARCHAR(50) NOT NULL,
    "display_name" VARCHAR(100) NOT NULL,
    "environment" "ProviderEnvironment" NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT false,
    "supports_collection" BOOLEAN NOT NULL DEFAULT false,
    "supports_disbursement" BOOLEAN NOT NULL DEFAULT false,
    "supports_refund" BOOLEAN NOT NULL DEFAULT false,
    "supports_status_query" BOOLEAN NOT NULL DEFAULT true,
    "min_amount" BIGINT,
    "max_amount" BIGINT,
    "secret_ref" VARCHAR(200) NOT NULL,
    "contract_ref" VARCHAR(200),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payment_providers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_transactions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "reference" VARCHAR(40) NOT NULL,
    "provider_id" UUID NOT NULL,
    "direction" "PaymentDirection" NOT NULL,
    "purpose" "PaymentPurpose" NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'CREATED',
    "currency" CHAR(3) NOT NULL DEFAULT 'ETB',
    "amount" BIGINT NOT NULL,
    "customer_fee_amount" BIGINT NOT NULL DEFAULT 0,
    "total_amount" BIGINT NOT NULL,
    "provider_fee_amount" BIGINT,
    "payer_user_id" UUID,
    "payee_user_id" UUID,
    "obligation_id" UUID,
    "invoice_id" UUID,
    "idempotency_scope" VARCHAR(100) NOT NULL,
    "idempotency_key" VARCHAR(100) NOT NULL,
    "provider_reference" VARCHAR(200),
    "provider_status_raw" VARCHAR(100),
    "failure_code" VARCHAR(64),
    "failure_message" VARCHAR(500),
    "initiated_at" TIMESTAMPTZ(6),
    "verified_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payment_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_transaction_events" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "payment_transaction_id" UUID NOT NULL,
    "from_status" "PaymentStatus",
    "to_status" "PaymentStatus" NOT NULL,
    "source" "PaymentEventSource" NOT NULL,
    "webhook_id" UUID,
    "actor_id" UUID,
    "detail" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_transaction_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_webhooks" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "provider_id" UUID NOT NULL,
    "provider_event_id" VARCHAR(200),
    "payload_hash" CHAR(64) NOT NULL,
    "raw_body_enc" BYTEA NOT NULL,
    "headers_sanitised" JSONB NOT NULL,
    "source_ip" INET,
    "signature_valid" BOOLEAN NOT NULL,
    "status" "WebhookStatus" NOT NULL DEFAULT 'RECEIVED',
    "payment_transaction_id" UUID,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" VARCHAR(1000),
    "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(6),

    CONSTRAINT "payment_webhooks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_requests" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "group_id" UUID NOT NULL,
    "round_id" UUID NOT NULL,
    "recipient_membership_id" UUID NOT NULL,
    "payout_account_id" UUID,
    "amount" BIGINT NOT NULL,
    "status" "PayoutRequestStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "requested_by_id" UUID NOT NULL,
    "required_approvals" INTEGER NOT NULL DEFAULT 1,
    "eligibility_snapshot" JSONB NOT NULL,
    "decision_note" VARCHAR(1000),
    "decided_at" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payout_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_approvals" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "payout_request_id" UUID NOT NULL,
    "approver_id" UUID NOT NULL,
    "decision" "ApprovalDecisionType" NOT NULL,
    "step_up_verified" BOOLEAN NOT NULL,
    "note" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payout_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payouts" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "payout_request_id" UUID NOT NULL,
    "attempt_number" INTEGER NOT NULL,
    "status" "PayoutStatus" NOT NULL DEFAULT 'QUEUED',
    "amount" BIGINT NOT NULL,
    "payment_transaction_id" UUID,
    "submitted_at" TIMESTAMPTZ(6),
    "confirmed_at" TIMESTAMPTZ(6),
    "failed_at" TIMESTAMPTZ(6),
    "failure_code" VARCHAR(64),
    "recipient_confirmed_at" TIMESTAMPTZ(6),
    "reserve_ledger_txn_id" UUID,
    "settle_ledger_txn_id" UUID,
    "release_ledger_txn_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payouts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_accounts" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "code" VARCHAR(150) NOT NULL,
    "book" "LedgerBook" NOT NULL,
    "type" "LedgerAccountType" NOT NULL,
    "normal_balance" "EntryDirection" NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'ETB',
    "owner_type" "LedgerOwnerType" NOT NULL,
    "owner_id" UUID,
    "name" VARCHAR(200) NOT NULL,
    "allow_negative" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_transactions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "book" "LedgerBook" NOT NULL,
    "type" "LedgerTransactionType" NOT NULL,
    "idempotency_key" VARCHAR(200) NOT NULL,
    "description" VARCHAR(500) NOT NULL,
    "effective_date" DATE NOT NULL,
    "posted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "posted_by_type" "ActorType" NOT NULL,
    "posted_by_id" UUID,
    "reverses_transaction_id" UUID,
    "source_type" VARCHAR(64) NOT NULL,
    "source_id" UUID NOT NULL,
    "group_id" UUID,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_entries" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "transaction_id" UUID NOT NULL,
    "line_number" INTEGER NOT NULL,
    "account_id" UUID NOT NULL,
    "direction" "EntryDirection" NOT NULL,
    "amount" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'ETB',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_account_balances" (
    "account_id" UUID NOT NULL,
    "debit_total" BIGINT NOT NULL DEFAULT 0,
    "credit_total" BIGINT NOT NULL DEFAULT 0,
    "balance" BIGINT NOT NULL DEFAULT 0,
    "entry_count" BIGINT NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ledger_account_balances_pkey" PRIMARY KEY ("account_id")
);

-- CreateTable
CREATE TABLE "reconciliation_runs" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "provider_id" UUID NOT NULL,
    "period_start" TIMESTAMPTZ(6) NOT NULL,
    "period_end" TIMESTAMPTZ(6) NOT NULL,
    "status" "ReconRunStatus" NOT NULL DEFAULT 'RUNNING',
    "statement_file_id" UUID,
    "totals" JSONB,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(6),

    CONSTRAINT "reconciliation_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reconciliation_records" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "run_id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "provider_reference" VARCHAR(200),
    "payment_transaction_id" UUID,
    "provider_amount" BIGINT,
    "internal_amount" BIGINT,
    "provider_status" VARCHAR(100),
    "internal_status" "PaymentStatus",
    "result" "ReconResult" NOT NULL,
    "resolution" "ReconResolution" NOT NULL DEFAULT 'UNRESOLVED',
    "resolved_by_id" UUID,
    "resolved_at" TIMESTAMPTZ(6),
    "resolution_note" VARCHAR(2000),
    "adjustment_ledger_txn_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reconciliation_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_schedules" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "code" VARCHAR(64) NOT NULL,
    "version" INTEGER NOT NULL,
    "kind" "FeeKind" NOT NULL,
    "calculation" "FeeCalculation" NOT NULL,
    "fixed_amount" BIGINT,
    "basis_points" INTEGER,
    "min_amount" BIGINT,
    "max_amount" BIGINT,
    "bearer" "FeeBearer" NOT NULL,
    "status" "FeeScheduleStatus" NOT NULL DEFAULT 'DRAFT',
    "legal_approval_ref" VARCHAR(200),
    "disclosure_text" JSONB NOT NULL,
    "effective_from" TIMESTAMPTZ(6) NOT NULL,
    "effective_to" TIMESTAMPTZ(6),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fee_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_records" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "fee_schedule_id" UUID NOT NULL,
    "status" "FeeRecordStatus" NOT NULL DEFAULT 'ASSESSED',
    "amount" BIGINT NOT NULL,
    "payment_transaction_id" UUID,
    "payout_id" UUID,
    "invoice_id" UUID,
    "ledger_transaction_id" UUID,
    "calculation_snapshot" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "fee_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refund_requests" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "original_payment_id" UUID NOT NULL,
    "contribution_id" UUID,
    "dispute_id" UUID,
    "requested_by_id" UUID NOT NULL,
    "reviewed_by_id" UUID,
    "amount" BIGINT NOT NULL,
    "reason_code" VARCHAR(64) NOT NULL,
    "status" "RefundStatus" NOT NULL DEFAULT 'REQUESTED',
    "refund_payment_transaction_id" UUID,
    "decision_note" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "refund_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_plans" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "code" VARCHAR(64) NOT NULL,
    "version" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "tier" "PlanTier" NOT NULL,
    "billing_interval" "BillingInterval" NOT NULL,
    "price" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'ETB',
    "limits" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "status" "SubscriptionStatus" NOT NULL,
    "current_period_start" TIMESTAMPTZ(6) NOT NULL,
    "current_period_end" TIMESTAMPTZ(6) NOT NULL,
    "cancel_at_period_end" BOOLEAN NOT NULL DEFAULT false,
    "cancelled_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "number" VARCHAR(30) NOT NULL,
    "subscription_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "period_start" TIMESTAMPTZ(6) NOT NULL,
    "period_end" TIMESTAMPTZ(6) NOT NULL,
    "subtotal" BIGINT NOT NULL,
    "tax_amount" BIGINT NOT NULL DEFAULT 0,
    "total" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'ETB',
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "due_at" TIMESTAMPTZ(6) NOT NULL,
    "paid_at" TIMESTAMPTZ(6),
    "ledger_transaction_id" UUID,
    "lines" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_templates" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "key" VARCHAR(100) NOT NULL,
    "locale" "Locale" NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "version" INTEGER NOT NULL,
    "title" VARCHAR(200),
    "body" VARCHAR(2000) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "category" VARCHAR(50) NOT NULL,
    "template_key" VARCHAR(100) NOT NULL,
    "template_version" INTEGER NOT NULL,
    "locale" "Locale" NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "variables" JSONB NOT NULL,
    "dedupe_key" VARCHAR(200) NOT NULL,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "provider_message_id" VARCHAR(200),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "scheduled_for" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMPTZ(6),
    "read_at" TIMESTAMPTZ(6),
    "last_error" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_preferences" (
    "user_id" UUID NOT NULL,
    "category" VARCHAR(50) NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "enabled" BOOLEAN NOT NULL,

    CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("user_id","category","channel")
);

-- CreateTable
CREATE TABLE "disputes" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "reference_code" VARCHAR(20) NOT NULL,
    "raised_by_id" UUID NOT NULL,
    "assignee_id" UUID,
    "group_id" UUID,
    "round_id" UUID,
    "contribution_id" UUID,
    "payment_transaction_id" UUID,
    "payout_id" UUID,
    "category" "DisputeCategory" NOT NULL,
    "status" "DisputeStatus" NOT NULL DEFAULT 'OPEN',
    "priority" "DisputePriority" NOT NULL DEFAULT 'NORMAL',
    "escalation_level" INTEGER NOT NULL DEFAULT 0,
    "blocks_payout" BOOLEAN NOT NULL DEFAULT false,
    "description" VARCHAR(5000) NOT NULL,
    "resolution_code" VARCHAR(64),
    "resolution_summary" VARCHAR(5000),
    "resolved_at" TIMESTAMPTZ(6),
    "sla_due_at" TIMESTAMPTZ(6) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "disputes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dispute_evidence" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "dispute_id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "description" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dispute_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dispute_notes" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "dispute_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "visibility" "NoteVisibility" NOT NULL,
    "body" VARCHAR(5000) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dispute_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dispute_events" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "dispute_id" UUID NOT NULL,
    "type" VARCHAR(64) NOT NULL,
    "from_status" "DisputeStatus",
    "to_status" "DisputeStatus",
    "actor_type" "ActorType" NOT NULL,
    "actor_id" UUID,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dispute_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" BIGSERIAL NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_type" "ActorType" NOT NULL,
    "actor_id" UUID,
    "actor_roles" TEXT[],
    "action" VARCHAR(100) NOT NULL,
    "resource_type" VARCHAR(64) NOT NULL,
    "resource_id" VARCHAR(64),
    "group_id" UUID,
    "outcome" VARCHAR(20) NOT NULL,
    "reason" VARCHAR(1000),
    "changes" JSONB,
    "request_id" VARCHAR(64),
    "trace_id" VARCHAR(64),
    "ip_address" INET,
    "user_agent" VARCHAR(500),
    "prev_hash" CHAR(64) NOT NULL,
    "hash" CHAR(64) NOT NULL,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "risk_events" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "type" VARCHAR(64) NOT NULL,
    "severity" "RiskSeverity" NOT NULL,
    "status" "RiskEventStatus" NOT NULL DEFAULT 'OPEN',
    "is_blocking" BOOLEAN NOT NULL DEFAULT false,
    "subject_user_id" UUID,
    "group_id" UUID,
    "score" INTEGER,
    "details" JSONB NOT NULL,
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "action_taken" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "risk_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox_events" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "aggregate_type" VARCHAR(64) NOT NULL,
    "aggregate_id" UUID NOT NULL,
    "event_type" VARCHAR(100) NOT NULL,
    "payload" JSONB NOT NULL,
    "trace_context" JSONB,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMPTZ(6),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" VARCHAR(1000),

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "scope" VARCHAR(100) NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "method" VARCHAR(10) NOT NULL,
    "path" VARCHAR(300) NOT NULL,
    "request_hash" CHAR(64) NOT NULL,
    "state" "IdempotencyState" NOT NULL DEFAULT 'IN_PROGRESS',
    "response_status" INTEGER,
    "response_body" JSONB,
    "locked_until" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_config" (
    "key" VARCHAR(100) NOT NULL,
    "value" JSONB NOT NULL,
    "description" VARCHAR(500),
    "is_sensitive" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 0,
    "updated_by_id" UUID,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "system_config_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "approval_requests" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "type" "ApprovalRequestType" NOT NULL,
    "status" "ApprovalRequestStatus" NOT NULL DEFAULT 'PENDING',
    "target_type" VARCHAR(64) NOT NULL,
    "target_id" VARCHAR(64),
    "payload" JSONB NOT NULL,
    "payload_hash" CHAR(64) NOT NULL,
    "reason" VARCHAR(2000) NOT NULL,
    "requested_by_id" UUID NOT NULL,
    "required_approvals" INTEGER NOT NULL DEFAULT 1,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "executed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "approval_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_decisions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "approval_request_id" UUID NOT NULL,
    "approver_id" UUID NOT NULL,
    "decision" "ApprovalDecisionType" NOT NULL,
    "note" VARCHAR(1000),
    "step_up_verified" BOOLEAN NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "approval_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_e164_key" ON "users"("phone_e164");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_status_idx" ON "users"("status");

-- CreateIndex
CREATE INDEX "users_kind_status_idx" ON "users"("kind", "status");

-- CreateIndex
CREATE UNIQUE INDEX "roles_key_key" ON "roles"("key");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_key_key" ON "permissions"("key");

-- CreateIndex
CREATE INDEX "user_roles_user_id_idx" ON "user_roles"("user_id");

-- CreateIndex
CREATE INDEX "devices_fcm_token_idx" ON "devices"("fcm_token");

-- CreateIndex
CREATE UNIQUE INDEX "devices_user_id_installation_id_key" ON "devices"("user_id", "installation_id");

-- CreateIndex
CREATE INDEX "sessions_user_id_revoked_at_idx" ON "sessions"("user_id", "revoked_at");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_replaced_by_id_key" ON "refresh_tokens"("replaced_by_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_session_id_idx" ON "refresh_tokens"("session_id");

-- CreateIndex
CREATE INDEX "otp_challenges_phone_e164_purpose_created_at_idx" ON "otp_challenges"("phone_e164", "purpose", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "identity_verifications_superseded_by_id_key" ON "identity_verifications"("superseded_by_id");

-- CreateIndex
CREATE INDEX "identity_verifications_user_id_status_idx" ON "identity_verifications"("user_id", "status");

-- CreateIndex
CREATE INDEX "identity_verifications_status_submitted_at_idx" ON "identity_verifications"("status", "submitted_at");

-- CreateIndex
CREATE UNIQUE INDEX "verification_documents_file_id_key" ON "verification_documents"("file_id");

-- CreateIndex
CREATE INDEX "verification_documents_document_number_hash_idx" ON "verification_documents"("document_number_hash");

-- CreateIndex
CREATE INDEX "verification_reviews_verification_id_created_at_idx" ON "verification_reviews"("verification_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "file_objects_object_key_key" ON "file_objects"("object_key");

-- CreateIndex
CREATE INDEX "file_objects_owner_id_purpose_idx" ON "file_objects"("owner_id", "purpose");

-- CreateIndex
CREATE INDEX "payout_accounts_user_id_status_idx" ON "payout_accounts"("user_id", "status");

-- CreateIndex
CREATE INDEX "payout_accounts_account_identifier_hash_idx" ON "payout_accounts"("account_identifier_hash");

-- CreateIndex
CREATE UNIQUE INDEX "ekub_groups_reference_code_key" ON "ekub_groups"("reference_code");

-- CreateIndex
CREATE UNIQUE INDEX "ekub_groups_current_rule_version_id_key" ON "ekub_groups"("current_rule_version_id");

-- CreateIndex
CREATE INDEX "ekub_groups_visibility_status_idx" ON "ekub_groups"("visibility", "status");

-- CreateIndex
CREATE INDEX "ekub_groups_organizer_id_status_idx" ON "ekub_groups"("organizer_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ekub_rules_group_id_version_key" ON "ekub_rules"("group_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "rule_change_proposals_to_version_id_key" ON "rule_change_proposals"("to_version_id");

-- CreateIndex
CREATE INDEX "rule_change_proposals_group_id_status_idx" ON "rule_change_proposals"("group_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "rule_change_consents_proposal_id_membership_id_key" ON "rule_change_consents"("proposal_id", "membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "memberships_application_id_key" ON "memberships"("application_id");

-- CreateIndex
CREATE UNIQUE INDEX "memberships_replaced_by_id_key" ON "memberships"("replaced_by_id");

-- CreateIndex
CREATE INDEX "memberships_group_id_status_idx" ON "memberships"("group_id", "status");

-- CreateIndex
CREATE INDEX "memberships_user_id_status_idx" ON "memberships"("user_id", "status");

-- CreateIndex
CREATE INDEX "membership_events_membership_id_created_at_idx" ON "membership_events"("membership_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payout_positions_group_id_position_key" ON "payout_positions"("group_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "payout_positions_group_id_membership_id_key" ON "payout_positions"("group_id", "membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_token_hash_key" ON "invitations"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_code_hash_key" ON "invitations"("code_hash");

-- CreateIndex
CREATE INDEX "invitations_group_id_status_idx" ON "invitations"("group_id", "status");

-- CreateIndex
CREATE INDEX "invitations_invitee_user_id_status_idx" ON "invitations"("invitee_user_id", "status");

-- CreateIndex
CREATE INDEX "invitations_invitee_phone_e164_status_idx" ON "invitations"("invitee_phone_e164", "status");

-- CreateIndex
CREATE INDEX "membership_applications_group_id_status_created_at_idx" ON "membership_applications"("group_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "membership_applications_applicant_id_status_idx" ON "membership_applications"("applicant_id", "status");

-- CreateIndex
CREATE INDEX "announcements_group_id_published_at_idx" ON "announcements"("group_id", "published_at");

-- CreateIndex
CREATE INDEX "rounds_status_contribution_deadline_idx" ON "rounds"("status", "contribution_deadline");

-- CreateIndex
CREATE INDEX "rounds_status_scheduled_payout_at_idx" ON "rounds"("status", "scheduled_payout_at");

-- CreateIndex
CREATE UNIQUE INDEX "rounds_group_id_round_number_key" ON "rounds"("group_id", "round_number");

-- CreateIndex
CREATE INDEX "contribution_obligations_membership_id_status_idx" ON "contribution_obligations"("membership_id", "status");

-- CreateIndex
CREATE INDEX "contribution_obligations_status_due_at_idx" ON "contribution_obligations"("status", "due_at");

-- CreateIndex
CREATE INDEX "contribution_obligations_group_id_status_idx" ON "contribution_obligations"("group_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "contribution_obligations_round_id_membership_id_key" ON "contribution_obligations"("round_id", "membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "contributions_payment_transaction_id_key" ON "contributions"("payment_transaction_id");

-- CreateIndex
CREATE UNIQUE INDEX "contributions_ledger_transaction_id_key" ON "contributions"("ledger_transaction_id");

-- CreateIndex
CREATE UNIQUE INDEX "contributions_reversal_ledger_txn_id_key" ON "contributions"("reversal_ledger_txn_id");

-- CreateIndex
CREATE INDEX "contributions_obligation_id_idx" ON "contributions"("obligation_id");

-- CreateIndex
CREATE INDEX "contributions_payer_user_id_created_at_idx" ON "contributions"("payer_user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "contribution_attestations_contribution_id_attester_user_id_key" ON "contribution_attestations"("contribution_id", "attester_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_providers_code_key" ON "payment_providers"("code");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_reference_key" ON "payment_transactions"("reference");

-- CreateIndex
CREATE INDEX "payment_transactions_status_created_at_idx" ON "payment_transactions"("status", "created_at");

-- CreateIndex
CREATE INDEX "payment_transactions_obligation_id_idx" ON "payment_transactions"("obligation_id");

-- CreateIndex
CREATE INDEX "payment_transactions_payer_user_id_created_at_idx" ON "payment_transactions"("payer_user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_idempotency_scope_idempotency_key_key" ON "payment_transactions"("idempotency_scope", "idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_provider_id_provider_reference_key" ON "payment_transactions"("provider_id", "provider_reference");

-- CreateIndex
CREATE INDEX "payment_transaction_events_payment_transaction_id_created_a_idx" ON "payment_transaction_events"("payment_transaction_id", "created_at");

-- CreateIndex
CREATE INDEX "payment_webhooks_status_received_at_idx" ON "payment_webhooks"("status", "received_at");

-- CreateIndex
CREATE UNIQUE INDEX "payment_webhooks_provider_id_provider_event_id_key" ON "payment_webhooks"("provider_id", "provider_event_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_webhooks_provider_id_payload_hash_key" ON "payment_webhooks"("provider_id", "payload_hash");

-- CreateIndex
CREATE INDEX "payout_requests_status_created_at_idx" ON "payout_requests"("status", "created_at");

-- CreateIndex
CREATE INDEX "payout_requests_group_id_idx" ON "payout_requests"("group_id");

-- CreateIndex
CREATE UNIQUE INDEX "payout_approvals_payout_request_id_approver_id_key" ON "payout_approvals"("payout_request_id", "approver_id");

-- CreateIndex
CREATE UNIQUE INDEX "payouts_payment_transaction_id_key" ON "payouts"("payment_transaction_id");

-- CreateIndex
CREATE UNIQUE INDEX "payouts_reserve_ledger_txn_id_key" ON "payouts"("reserve_ledger_txn_id");

-- CreateIndex
CREATE UNIQUE INDEX "payouts_settle_ledger_txn_id_key" ON "payouts"("settle_ledger_txn_id");

-- CreateIndex
CREATE UNIQUE INDEX "payouts_release_ledger_txn_id_key" ON "payouts"("release_ledger_txn_id");

-- CreateIndex
CREATE INDEX "payouts_status_submitted_at_idx" ON "payouts"("status", "submitted_at");

-- CreateIndex
CREATE UNIQUE INDEX "payouts_payout_request_id_attempt_number_key" ON "payouts"("payout_request_id", "attempt_number");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_accounts_code_key" ON "ledger_accounts"("code");

-- CreateIndex
CREATE INDEX "ledger_accounts_book_owner_type_owner_id_idx" ON "ledger_accounts"("book", "owner_type", "owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_transactions_idempotency_key_key" ON "ledger_transactions"("idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_transactions_reverses_transaction_id_key" ON "ledger_transactions"("reverses_transaction_id");

-- CreateIndex
CREATE INDEX "ledger_transactions_source_type_source_id_idx" ON "ledger_transactions"("source_type", "source_id");

-- CreateIndex
CREATE INDEX "ledger_transactions_group_id_effective_date_idx" ON "ledger_transactions"("group_id", "effective_date");

-- CreateIndex
CREATE INDEX "ledger_transactions_book_effective_date_idx" ON "ledger_transactions"("book", "effective_date");

-- CreateIndex
CREATE INDEX "ledger_entries_account_id_created_at_idx" ON "ledger_entries"("account_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entries_transaction_id_line_number_key" ON "ledger_entries"("transaction_id", "line_number");

-- CreateIndex
CREATE UNIQUE INDEX "reconciliation_runs_provider_id_period_start_period_end_key" ON "reconciliation_runs"("provider_id", "period_start", "period_end");

-- CreateIndex
CREATE INDEX "reconciliation_records_run_id_result_idx" ON "reconciliation_records"("run_id", "result");

-- CreateIndex
CREATE INDEX "reconciliation_records_resolution_created_at_idx" ON "reconciliation_records"("resolution", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "fee_schedules_code_version_key" ON "fee_schedules"("code", "version");

-- CreateIndex
CREATE INDEX "fee_records_payment_transaction_id_idx" ON "fee_records"("payment_transaction_id");

-- CreateIndex
CREATE UNIQUE INDEX "refund_requests_refund_payment_transaction_id_key" ON "refund_requests"("refund_payment_transaction_id");

-- CreateIndex
CREATE INDEX "refund_requests_status_created_at_idx" ON "refund_requests"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "subscription_plans_code_version_key" ON "subscription_plans"("code", "version");

-- CreateIndex
CREATE INDEX "subscriptions_status_current_period_end_idx" ON "subscriptions"("status", "current_period_end");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_number_key" ON "invoices"("number");

-- CreateIndex
CREATE INDEX "invoices_user_id_status_idx" ON "invoices"("user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "notification_templates_key_locale_channel_version_key" ON "notification_templates"("key", "locale", "channel", "version");

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_status_scheduled_for_idx" ON "notifications"("status", "scheduled_for");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_dedupe_key_channel_key" ON "notifications"("dedupe_key", "channel");

-- CreateIndex
CREATE UNIQUE INDEX "disputes_reference_code_key" ON "disputes"("reference_code");

-- CreateIndex
CREATE INDEX "disputes_status_priority_sla_due_at_idx" ON "disputes"("status", "priority", "sla_due_at");

-- CreateIndex
CREATE INDEX "disputes_raised_by_id_created_at_idx" ON "disputes"("raised_by_id", "created_at");

-- CreateIndex
CREATE INDEX "disputes_assignee_id_status_idx" ON "disputes"("assignee_id", "status");

-- CreateIndex
CREATE INDEX "disputes_group_id_status_idx" ON "disputes"("group_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "dispute_evidence_file_id_key" ON "dispute_evidence"("file_id");

-- CreateIndex
CREATE INDEX "dispute_notes_dispute_id_created_at_idx" ON "dispute_notes"("dispute_id", "created_at");

-- CreateIndex
CREATE INDEX "dispute_events_dispute_id_created_at_idx" ON "dispute_events"("dispute_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_occurred_at_idx" ON "audit_logs"("actor_id", "occurred_at");

-- CreateIndex
CREATE INDEX "audit_logs_resource_type_resource_id_occurred_at_idx" ON "audit_logs"("resource_type", "resource_id", "occurred_at");

-- CreateIndex
CREATE INDEX "audit_logs_group_id_occurred_at_idx" ON "audit_logs"("group_id", "occurred_at");

-- CreateIndex
CREATE INDEX "audit_logs_action_occurred_at_idx" ON "audit_logs"("action", "occurred_at");

-- CreateIndex
CREATE INDEX "risk_events_status_severity_created_at_idx" ON "risk_events"("status", "severity", "created_at");

-- CreateIndex
CREATE INDEX "risk_events_subject_user_id_status_idx" ON "risk_events"("subject_user_id", "status");

-- CreateIndex
CREATE INDEX "outbox_events_aggregate_type_aggregate_id_idx" ON "outbox_events"("aggregate_type", "aggregate_id");

-- CreateIndex
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_keys_scope_key_key" ON "idempotency_keys"("scope", "key");

-- CreateIndex
CREATE INDEX "approval_requests_status_type_created_at_idx" ON "approval_requests"("status", "type", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "approval_decisions_approval_request_id_approver_id_key" ON "approval_decisions"("approval_request_id", "approver_id");

-- AddForeignKey
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_credentials" ADD CONSTRAINT "user_credentials_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_granted_by_id_fkey" FOREIGN KEY ("granted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "devices" ADD CONSTRAINT "devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_replaced_by_id_fkey" FOREIGN KEY ("replaced_by_id") REFERENCES "refresh_tokens"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "otp_challenges" ADD CONSTRAINT "otp_challenges_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "identity_verifications" ADD CONSTRAINT "identity_verifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "identity_verifications" ADD CONSTRAINT "identity_verifications_superseded_by_id_fkey" FOREIGN KEY ("superseded_by_id") REFERENCES "identity_verifications"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_documents" ADD CONSTRAINT "verification_documents_verification_id_fkey" FOREIGN KEY ("verification_id") REFERENCES "identity_verifications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_documents" ADD CONSTRAINT "verification_documents_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "file_objects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_reviews" ADD CONSTRAINT "verification_reviews_verification_id_fkey" FOREIGN KEY ("verification_id") REFERENCES "identity_verifications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_reviews" ADD CONSTRAINT "verification_reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_objects" ADD CONSTRAINT "file_objects_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_accounts" ADD CONSTRAINT "payout_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ekub_groups" ADD CONSTRAINT "ekub_groups_organizer_id_fkey" FOREIGN KEY ("organizer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ekub_groups" ADD CONSTRAINT "ekub_groups_current_rule_version_id_fkey" FOREIGN KEY ("current_rule_version_id") REFERENCES "ekub_rules"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ekub_rules" ADD CONSTRAINT "ekub_rules_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ekub_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rule_change_proposals" ADD CONSTRAINT "rule_change_proposals_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ekub_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rule_change_proposals" ADD CONSTRAINT "rule_change_proposals_from_version_id_fkey" FOREIGN KEY ("from_version_id") REFERENCES "ekub_rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rule_change_proposals" ADD CONSTRAINT "rule_change_proposals_to_version_id_fkey" FOREIGN KEY ("to_version_id") REFERENCES "ekub_rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rule_change_proposals" ADD CONSTRAINT "rule_change_proposals_proposed_by_id_fkey" FOREIGN KEY ("proposed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rule_change_consents" ADD CONSTRAINT "rule_change_consents_proposal_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "rule_change_proposals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rule_change_consents" ADD CONSTRAINT "rule_change_consents_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ekub_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_invitation_id_fkey" FOREIGN KEY ("invitation_id") REFERENCES "invitations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "membership_applications"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_agreed_rule_version_id_fkey" FOREIGN KEY ("agreed_rule_version_id") REFERENCES "ekub_rules"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_replaced_by_id_fkey" FOREIGN KEY ("replaced_by_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_events" ADD CONSTRAINT "membership_events_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_positions" ADD CONSTRAINT "payout_positions_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ekub_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_positions" ADD CONSTRAINT "payout_positions_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ekub_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_invitee_user_id_fkey" FOREIGN KEY ("invitee_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_applications" ADD CONSTRAINT "membership_applications_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ekub_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_applications" ADD CONSTRAINT "membership_applications_applicant_id_fkey" FOREIGN KEY ("applicant_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_applications" ADD CONSTRAINT "membership_applications_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ekub_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rounds" ADD CONSTRAINT "rounds_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ekub_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rounds" ADD CONSTRAINT "rounds_rule_version_id_fkey" FOREIGN KEY ("rule_version_id") REFERENCES "ekub_rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rounds" ADD CONSTRAINT "rounds_recipient_membership_id_fkey" FOREIGN KEY ("recipient_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contribution_obligations" ADD CONSTRAINT "contribution_obligations_round_id_fkey" FOREIGN KEY ("round_id") REFERENCES "rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contribution_obligations" ADD CONSTRAINT "contribution_obligations_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ekub_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contribution_obligations" ADD CONSTRAINT "contribution_obligations_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_obligation_id_fkey" FOREIGN KEY ("obligation_id") REFERENCES "contribution_obligations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_payer_user_id_fkey" FOREIGN KEY ("payer_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_payment_transaction_id_fkey" FOREIGN KEY ("payment_transaction_id") REFERENCES "payment_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_evidence_file_id_fkey" FOREIGN KEY ("evidence_file_id") REFERENCES "file_objects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_ledger_transaction_id_fkey" FOREIGN KEY ("ledger_transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_reversal_ledger_txn_id_fkey" FOREIGN KEY ("reversal_ledger_txn_id") REFERENCES "ledger_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contribution_attestations" ADD CONSTRAINT "contribution_attestations_contribution_id_fkey" FOREIGN KEY ("contribution_id") REFERENCES "contributions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contribution_attestations" ADD CONSTRAINT "contribution_attestations_attester_user_id_fkey" FOREIGN KEY ("attester_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "payment_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_payer_user_id_fkey" FOREIGN KEY ("payer_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_payee_user_id_fkey" FOREIGN KEY ("payee_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_obligation_id_fkey" FOREIGN KEY ("obligation_id") REFERENCES "contribution_obligations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transaction_events" ADD CONSTRAINT "payment_transaction_events_payment_transaction_id_fkey" FOREIGN KEY ("payment_transaction_id") REFERENCES "payment_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transaction_events" ADD CONSTRAINT "payment_transaction_events_webhook_id_fkey" FOREIGN KEY ("webhook_id") REFERENCES "payment_webhooks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_webhooks" ADD CONSTRAINT "payment_webhooks_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "payment_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_webhooks" ADD CONSTRAINT "payment_webhooks_payment_transaction_id_fkey" FOREIGN KEY ("payment_transaction_id") REFERENCES "payment_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_requests" ADD CONSTRAINT "payout_requests_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ekub_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_requests" ADD CONSTRAINT "payout_requests_round_id_fkey" FOREIGN KEY ("round_id") REFERENCES "rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_requests" ADD CONSTRAINT "payout_requests_recipient_membership_id_fkey" FOREIGN KEY ("recipient_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_requests" ADD CONSTRAINT "payout_requests_payout_account_id_fkey" FOREIGN KEY ("payout_account_id") REFERENCES "payout_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_requests" ADD CONSTRAINT "payout_requests_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_approvals" ADD CONSTRAINT "payout_approvals_payout_request_id_fkey" FOREIGN KEY ("payout_request_id") REFERENCES "payout_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_approvals" ADD CONSTRAINT "payout_approvals_approver_id_fkey" FOREIGN KEY ("approver_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_payout_request_id_fkey" FOREIGN KEY ("payout_request_id") REFERENCES "payout_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_payment_transaction_id_fkey" FOREIGN KEY ("payment_transaction_id") REFERENCES "payment_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_reserve_ledger_txn_id_fkey" FOREIGN KEY ("reserve_ledger_txn_id") REFERENCES "ledger_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_settle_ledger_txn_id_fkey" FOREIGN KEY ("settle_ledger_txn_id") REFERENCES "ledger_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_release_ledger_txn_id_fkey" FOREIGN KEY ("release_ledger_txn_id") REFERENCES "ledger_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_transactions" ADD CONSTRAINT "ledger_transactions_posted_by_id_fkey" FOREIGN KEY ("posted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_transactions" ADD CONSTRAINT "ledger_transactions_reverses_transaction_id_fkey" FOREIGN KEY ("reverses_transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_account_balances" ADD CONSTRAINT "ledger_account_balances_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reconciliation_runs" ADD CONSTRAINT "reconciliation_runs_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "payment_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reconciliation_runs" ADD CONSTRAINT "reconciliation_runs_statement_file_id_fkey" FOREIGN KEY ("statement_file_id") REFERENCES "file_objects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reconciliation_records" ADD CONSTRAINT "reconciliation_records_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "reconciliation_runs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reconciliation_records" ADD CONSTRAINT "reconciliation_records_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "payment_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reconciliation_records" ADD CONSTRAINT "reconciliation_records_payment_transaction_id_fkey" FOREIGN KEY ("payment_transaction_id") REFERENCES "payment_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reconciliation_records" ADD CONSTRAINT "reconciliation_records_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reconciliation_records" ADD CONSTRAINT "reconciliation_records_adjustment_ledger_txn_id_fkey" FOREIGN KEY ("adjustment_ledger_txn_id") REFERENCES "ledger_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_schedules" ADD CONSTRAINT "fee_schedules_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_records" ADD CONSTRAINT "fee_records_fee_schedule_id_fkey" FOREIGN KEY ("fee_schedule_id") REFERENCES "fee_schedules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_records" ADD CONSTRAINT "fee_records_payment_transaction_id_fkey" FOREIGN KEY ("payment_transaction_id") REFERENCES "payment_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_records" ADD CONSTRAINT "fee_records_payout_id_fkey" FOREIGN KEY ("payout_id") REFERENCES "payouts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_records" ADD CONSTRAINT "fee_records_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_records" ADD CONSTRAINT "fee_records_ledger_transaction_id_fkey" FOREIGN KEY ("ledger_transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_original_payment_id_fkey" FOREIGN KEY ("original_payment_id") REFERENCES "payment_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_refund_payment_transaction_id_fkey" FOREIGN KEY ("refund_payment_transaction_id") REFERENCES "payment_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_contribution_id_fkey" FOREIGN KEY ("contribution_id") REFERENCES "contributions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_dispute_id_fkey" FOREIGN KEY ("dispute_id") REFERENCES "disputes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "subscription_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_ledger_transaction_id_fkey" FOREIGN KEY ("ledger_transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_raised_by_id_fkey" FOREIGN KEY ("raised_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ekub_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_round_id_fkey" FOREIGN KEY ("round_id") REFERENCES "rounds"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_contribution_id_fkey" FOREIGN KEY ("contribution_id") REFERENCES "contributions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_payment_transaction_id_fkey" FOREIGN KEY ("payment_transaction_id") REFERENCES "payment_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_payout_id_fkey" FOREIGN KEY ("payout_id") REFERENCES "payouts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispute_evidence" ADD CONSTRAINT "dispute_evidence_dispute_id_fkey" FOREIGN KEY ("dispute_id") REFERENCES "disputes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispute_evidence" ADD CONSTRAINT "dispute_evidence_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "file_objects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispute_evidence" ADD CONSTRAINT "dispute_evidence_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispute_notes" ADD CONSTRAINT "dispute_notes_dispute_id_fkey" FOREIGN KEY ("dispute_id") REFERENCES "disputes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispute_notes" ADD CONSTRAINT "dispute_notes_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispute_events" ADD CONSTRAINT "dispute_events_dispute_id_fkey" FOREIGN KEY ("dispute_id") REFERENCES "disputes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_events" ADD CONSTRAINT "risk_events_subject_user_id_fkey" FOREIGN KEY ("subject_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_events" ADD CONSTRAINT "risk_events_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_events" ADD CONSTRAINT "risk_events_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ekub_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_decisions" ADD CONSTRAINT "approval_decisions_approval_request_id_fkey" FOREIGN KEY ("approval_request_id") REFERENCES "approval_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_decisions" ADD CONSTRAINT "approval_decisions_approver_id_fkey" FOREIGN KEY ("approver_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
