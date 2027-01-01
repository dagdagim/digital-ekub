/**
 * SEC-01 (every route through Phase 5), SEC-02, SEC-03, SEC-06 — docs/13 §8.
 */
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { PERMISSION_KEYS } from '../../src/modules/access-control/domain/catalog';
import {
  IS_ADMIN_API,
  IS_AUTHENTICATED_ONLY,
  IS_PUBLIC,
  REQUIRED_PERMISSIONS,
  REQUIRES_STEP_UP,
} from '../../src/modules/auth/api/decorators';
import { AuditService } from '../../src/modules/audit/audit.service';
import {
  bearer,
  createStaff,
  createTestApp,
  GOOD_PIN,
  newDevice,
  otpFromSink,
  registerUser,
  resetRateLimits,
  TERMS,
  TestApp,
  uniquePhone,
} from '../helpers/test-app';

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp();
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetRateLimits(t);
});

// ------------------------------------------------------------------ SEC-01

type Access = 'public' | 'authenticated' | `perm:${string}`;
interface RouteSpec {
  access: Access;
  admin?: boolean;
  stepUp?: boolean;
}

/**
 * The authorization matrix for every Phase 2 route (docs/11). A route missing here,
 * or declared differently in code, fails the build: new endpoints must be added deliberately.
 */
const EXPECTED: Record<string, RouteSpec> = {
  'POST /auth/register': { access: 'public' },
  'POST /auth/verify-otp': { access: 'public' },
  'POST /auth/register/complete': { access: 'public' },
  'POST /auth/login': { access: 'public' },
  'POST /auth/login/device-verified': { access: 'public' },
  'POST /auth/refresh': { access: 'public' },
  'POST /auth/logout': { access: 'authenticated' },
  'POST /auth/logout-all': { access: 'authenticated', stepUp: true },
  'POST /auth/step-up': { access: 'authenticated' },
  'POST /auth/pin/reset': { access: 'public' },
  'POST /auth/pin/reset/complete': { access: 'public' },
  'GET /auth/sessions': { access: 'authenticated' },
  'DELETE /auth/sessions/:id': { access: 'authenticated', stepUp: true },
  'GET /auth/devices': { access: 'authenticated' },
  'DELETE /auth/devices/:id': { access: 'authenticated', stepUp: true },
  'GET /users/me': { access: 'authenticated' },
  // ---- Phase 3: users, payout accounts, files, KYC
  'PATCH /users/me': { access: 'authenticated' },
  'POST /users/me/phone-change': { access: 'authenticated', stepUp: true },
  'POST /users/me/phone-change/confirm': { access: 'authenticated' },
  'POST /users/me/deletion-request': { access: 'authenticated', stepUp: true },
  'DELETE /users/me/deletion-request': { access: 'authenticated' },
  'GET /users/me/organizer-agreement': { access: 'authenticated' },
  'POST /users/me/organizer-agreement/accept': { access: 'authenticated' },
  'GET /users/me/payout-accounts': { access: 'authenticated' },
  'POST /users/me/payout-accounts': { access: 'perm:payout_account:manage_own' },
  'DELETE /users/me/payout-accounts/:id': { access: 'perm:payout_account:manage_own' },
  'GET /users/me/verification': { access: 'authenticated' },
  'POST /users/me/verification': { access: 'perm:kyc:submit_own' },
  'POST /users/me/verification/liveness': { access: 'perm:kyc:submit_own' },
  'POST /users/me/savings-certificates': { access: 'authenticated' },
  'GET /users/me/savings-certificates': { access: 'authenticated' },
  'GET /users/me/savings-certificates/:id/document-url': { access: 'authenticated' },
  'POST /users/me/savings-certificates/:id/revoke': { access: 'authenticated' },
  'GET /certificates/:number/verify': { access: 'public' },
  'POST /proxies': { access: 'authenticated' },
  'GET /users/me/referrals': { access: 'authenticated' },
  'POST /proxies/:id/confirm': { access: 'authenticated' },
  'GET /proxies': { access: 'authenticated' },
  'POST /proxies/:id/revoke': { access: 'authenticated' },
  'POST /kyc/handoffs': { access: 'authenticated' },
  'GET /kyc/handoffs/:id': { access: 'authenticated' },
  'POST /kyc/handoffs/:id/cancel': { access: 'authenticated' },
  'POST /kyc/handoffs/connect': { access: 'public' },
  'POST /kyc/handoffs/:id/upload-intents': { access: 'public' },
  'POST /kyc/handoffs/:id/photos': { access: 'public' },
  'POST /kyc/handoffs/:id/complete': { access: 'public' },
  'POST /files/upload-intents': { access: 'authenticated' },
  'POST /files/:id/finalize': { access: 'authenticated' },
  'GET /files/:id': { access: 'authenticated' },
  'GET /admin/kyc/queue': { access: 'perm:kyc:review', admin: true },
  'GET /admin/kyc/:id': { access: 'perm:kyc:review', admin: true },
  'POST /admin/kyc/:id/claim': { access: 'perm:kyc:review', admin: true },
  'GET /admin/kyc/:id/documents/:docId/view-url': { access: 'perm:kyc:view_documents', admin: true },
  'GET /admin/kyc-files/:token': { access: 'perm:kyc:view_documents', admin: true },
  'POST /admin/kyc/:id/approve': { access: 'perm:kyc:decide', admin: true },
  'POST /admin/kyc/:id/reject': { access: 'perm:kyc:decide', admin: true },
  'POST /admin/kyc/:id/request-info': { access: 'perm:kyc:decide', admin: true },
  // ---- Phase 3: Ekub groups (group roles are checked per group inside the services: 404 for non-members)
  'POST /ekubs': { access: 'perm:ekub:create' },
  'GET /ekubs': { access: 'authenticated' },
  'GET /ekubs/:id': { access: 'authenticated' },
  'GET /ekubs/:id/draws': { access: 'authenticated' },
  'GET /ekubs/:id/swaps': { access: 'authenticated' },
  'POST /ekubs/:id/swaps': { access: 'authenticated' },
  'POST /swaps/:id/respond': { access: 'authenticated' },
  'POST /swaps/:id/cancel': { access: 'authenticated' },
  'POST /swaps/:id/decision': { access: 'authenticated' },
  'GET /company-accounts': { access: 'authenticated' },
  'GET /ekubs/:id/featured': { access: 'authenticated' },
  'POST /ekubs/:id/featured': { access: 'authenticated' },
  'POST /subscriptions/by-transfer': { access: 'perm:subscription:manage_own' },
  'POST /manual-payments': { access: 'authenticated' },
  'GET /manual-payments': { access: 'authenticated' },
  'POST /ekubs/:id/draws': { access: 'authenticated' },
  'GET /ekubs/:id/draws/live': { access: 'authenticated' },
  'POST /ekubs/:id/draws/live': { access: 'authenticated' },
  'DELETE /ekubs/:id/draws/live': { access: 'authenticated' },
  'GET /ekubs/:id/chat': { access: 'authenticated' },
  'POST /ekubs/:id/chat': { access: 'authenticated' },
  'POST /ekubs/:id/chat/read': { access: 'authenticated' },
  'DELETE /ekubs/:id/chat/:messageId': { access: 'authenticated' },
  'GET /users/me/goals': { access: 'authenticated' },
  'GET /users/me/telegram': { access: 'authenticated' },
  'POST /users/me/telegram/link': { access: 'authenticated' },
  'DELETE /users/me/telegram': { access: 'authenticated' },
  'POST /telegram/webhook': { access: 'public' },
  'PATCH /ekubs/:id': { access: 'authenticated' },
  'POST /ekubs/:id/submit': { access: 'authenticated' },
  'POST /ekubs/:id/positions': { access: 'authenticated' },
  'POST /ekubs/:id/activate': { access: 'authenticated' },
  'POST /ekubs/:id/cancel': { access: 'authenticated' },
  'GET /ekubs/:id/members': { access: 'authenticated' },
  'POST /ekubs/:id/members/me/confirm': { access: 'authenticated' },
  'PUT /ekubs/:id/members/me/goal': { access: 'authenticated' },
  'DELETE /ekubs/:id/members/me/goal': { access: 'authenticated' },
  'POST /ekubs/:id/members/me/signature-code': { access: 'authenticated' },
  'POST /ekubs/:id/members/me/sign': { access: 'authenticated' },
  'GET /ekubs/:id/signatures': { access: 'authenticated' },
  'GET /ekubs/:id/signatures/:signatureId/document-url': { access: 'authenticated' },
  'PATCH /ekubs/:id/members/:membershipId': { access: 'authenticated' },
  'DELETE /ekubs/:id/members/:membershipId': { access: 'authenticated' },
  'POST /ekubs/:id/exit': { access: 'authenticated' },
  'GET /ekubs/:id/announcements': { access: 'authenticated' },
  'POST /ekubs/:id/announcements': { access: 'authenticated' },
  'POST /ekubs/:id/invitations': { access: 'authenticated' },
  'GET /ekubs/:id/invitations': { access: 'authenticated' },
  'POST /ekubs/:id/applications': { access: 'perm:application:submit' },
  'GET /ekubs/:id/applications': { access: 'authenticated' },
  'POST /ekubs/:id/rule-changes': { access: 'authenticated' },
  'GET /ekubs/:id/rule-changes': { access: 'authenticated' },
  'GET /ekubs/:id/rounds': { access: 'authenticated' },
  'POST /invitations/preview': { access: 'authenticated' },
  'POST /invitations/accept': { access: 'perm:invitation:accept' },
  'DELETE /invitations/:id': { access: 'authenticated' },
  'GET /discovery/ekubs': { access: 'authenticated' },
  'GET /discovery/ekubs/:id': { access: 'authenticated' },
  'GET /discovery/ekubs/:id/eligibility': { access: 'authenticated' },
  'POST /applications/:id/approve': { access: 'authenticated' },
  'POST /applications/:id/reject': { access: 'authenticated' },
  'POST /applications/:id/withdraw': { access: 'authenticated' },
  'GET /users/me/applications': { access: 'authenticated' },
  'GET /rule-changes/:id': { access: 'authenticated' },
  'POST /rule-changes/:id/consent': { access: 'authenticated' },
  'GET /rounds/:id': { access: 'authenticated' },
  'GET /admin/groups': { access: 'perm:groups:read', admin: true },
  'GET /admin/groups/:id': { access: 'perm:groups:read', admin: true },
  'GET /admin/groups/:id/signatures': { access: 'perm:groups:read', admin: true },
  'GET /admin/groups/:id/signatures/:signatureId/document-url': { access: 'perm:groups:read', admin: true },
  'POST /admin/groups/:id/verify': { access: 'perm:groups:verify', admin: true },
  'POST /admin/groups/:id/revoke-verification': { access: 'perm:groups:verify', admin: true },
  'POST /admin/groups/:id/suspend': { access: 'perm:groups:suspend', admin: true },
  'POST /admin/groups/:id/resume': { access: 'perm:groups:suspend', admin: true },
  'POST /admin/rounds/:id/suspend': { access: 'perm:rounds:suspend', admin: true },
  'POST /admin/rounds/:id/resume': { access: 'perm:rounds:suspend', admin: true },
  'POST /admin/auth/login': { access: 'public', admin: true },
  'POST /admin/auth/setup': { access: 'public', admin: true },
  'POST /admin/auth/signup': { access: 'public', admin: true },
  'POST /admin/auth/invitation': { access: 'public', admin: true },
  'POST /admin/auth/invitation/accept': { access: 'public', admin: true },
  'POST /admin/auth/refresh': { access: 'public', admin: true },
  'GET /admin/auth/me': { access: 'authenticated', admin: true },
  'POST /admin/auth/step-up': { access: 'authenticated', admin: true },
  'POST /admin/auth/logout': { access: 'authenticated', admin: true },
  'GET /admin/audit/chain-status': { access: 'perm:audit:read', admin: true },
  'GET /health/live': { access: 'public' },
  'GET /health/ready': { access: 'public' },
  // Phase 4 — payments
  'GET /payments/:id': { access: 'authenticated' },
  'POST /payments/:id/refresh-status': { access: 'authenticated' },
  'POST /payments/webhooks/:provider': { access: 'public' }, // signature-verified, never trusted
  'GET /admin/transactions': { access: 'perm:transactions:read', admin: true },
  'GET /admin/transactions/:id': { access: 'perm:transactions:read', admin: true },
  'GET /admin/transactions/:id/webhooks/:webhookId/raw': {
    access: 'perm:transactions:read_raw',
    admin: true,
  },
  // Phase 4 — contributions
  'GET /contributions': { access: 'authenticated' },
  'GET /contributions/:id': { access: 'authenticated' },
  'POST /contributions/:id/pay': { access: 'authenticated' },
  'POST /contributions/:id/off-platform': { access: 'authenticated' },
  'GET /contributions/:id/receipt': { access: 'authenticated' },
  'GET /contribution-records/pending-attestation': { access: 'authenticated' },
  'POST /contribution-records/:id/attest': { access: 'authenticated' },
  'GET /contribution-records/:id/evidence-url': { access: 'authenticated' },
  'GET /contribution-records/:id/evidence': { access: 'authenticated' },
  'GET /ekubs/:id/money-record': { access: 'authenticated' },
  'GET /ekubs/:id/payment-sheet': { access: 'authenticated' },
  'GET /ekubs/:id/money-record/payouts/:payoutId/evidence-url': { access: 'authenticated' },
  'GET /ekubs/:id/contributions': { access: 'authenticated' },
  'GET /receipts/verify/:token': { access: 'public' },
  // Phase 4 — payouts
  'GET /rounds/:id/payout-eligibility': { access: 'authenticated' },
  'POST /payouts': { access: 'authenticated' },
  'GET /payouts/:id': { access: 'authenticated' },
  'POST /payouts/:id/cancel': { access: 'authenticated' },
  'POST /payouts/:id/confirm-receipt': { access: 'perm:payout:confirm_receipt' },
  'GET /ekubs/:id/payouts': { access: 'authenticated' },
  'GET /admin/payouts': { access: 'perm:payouts:read', admin: true },
  'GET /admin/payouts/:id': { access: 'perm:payouts:read', admin: true },
  'POST /admin/payouts/:id/approve': { access: 'perm:payouts:approve', admin: true },
  'POST /admin/payouts/:id/reject': { access: 'perm:payouts:approve', admin: true },
  'POST /admin/payouts/:id/retry': { access: 'perm:payouts:execute', admin: true },
  // Phase 4 — ledger and finance back office
  'GET /admin/ledger/accounts': { access: 'perm:ledger:read', admin: true },
  'GET /admin/ledger/trial-balance': { access: 'perm:ledger:read', admin: true },
  'GET /admin/ledger/transactions/:id': { access: 'perm:ledger:read', admin: true },
  'POST /admin/ledger/integrity-check': { access: 'perm:recon:run', admin: true },
  'POST /admin/ledger/adjustments': { access: 'perm:ledger:request_adjustment', admin: true },
  'POST /admin/payments/:id/resolve': { access: 'perm:payments:resolve', admin: true },
  'GET /admin/approval-requests': { access: 'perm:approvals:read', admin: true },
  'GET /admin/approval-requests/:id': { access: 'perm:approvals:read', admin: true },
  'POST /admin/approval-requests/:id/decide': { access: 'perm:approvals:decide', admin: true },
  'GET /admin/refunds': { access: 'perm:transactions:read', admin: true },
  'GET /admin/refunds/:id': { access: 'perm:transactions:read', admin: true },
  'POST /admin/refunds': { access: 'perm:refunds:request', admin: true },
  'POST /admin/refunds/:id/approve': { access: 'perm:refunds:approve', admin: true },
  'POST /admin/refunds/:id/reject': { access: 'perm:refunds:approve', admin: true },
  'GET /admin/reconciliation/runs': { access: 'perm:recon:run', admin: true },
  'POST /admin/reconciliation/runs': { access: 'perm:recon:run', admin: true },
  'GET /admin/reconciliation/records': { access: 'perm:recon:run', admin: true },
  'POST /admin/reconciliation/records/:id/resolve': { access: 'perm:recon:resolve', admin: true },
  'GET /admin/fee-schedules': { access: 'perm:fees:manage', admin: true },
  'POST /admin/fee-schedules': { access: 'perm:fees:manage', admin: true },
  'POST /admin/fee-schedules/:id/submit': { access: 'perm:fees:manage', admin: true },
  'GET /admin/organizer-agreements': { access: 'perm:fees:manage', admin: true },
  'GET /admin/subscriptions': { access: 'perm:subscriptions:manage', admin: true },
  'GET /admin/plans': { access: 'perm:subscriptions:manage', admin: true },
  'POST /admin/plans': { access: 'perm:subscriptions:manage', admin: true },
  // Phase 4 — subscriptions and invoices
  'GET /subscription-plans': { access: 'perm:subscription:manage_own' },
  'GET /subscriptions/me': { access: 'perm:subscription:manage_own' },
  'POST /subscriptions': { access: 'perm:subscription:manage_own' },
  'POST /subscriptions/me/cancel': { access: 'perm:subscription:manage_own', stepUp: true },
  'GET /invoices': { access: 'perm:subscription:manage_own' },
  'GET /invoices/:id': { access: 'perm:subscription:manage_own' },
  // Phase 5 — notifications
  'GET /notifications': { access: 'authenticated' },
  'POST /notifications/read-all': { access: 'authenticated' },
  'POST /notifications/:id/read': { access: 'authenticated' },
  'GET /users/me/notification-preferences': { access: 'authenticated' },
  'PUT /users/me/notification-preferences': { access: 'authenticated' },
  'PUT /devices/current/push-token': { access: 'authenticated' },
  // Phase 5 — disputes
  'POST /disputes': { access: 'perm:dispute:open' },
  'GET /disputes': { access: 'perm:dispute:open' },
  'GET /disputes/:id': { access: 'perm:dispute:open' },
  'POST /disputes/:id/evidence': { access: 'perm:dispute:open' },
  'POST /disputes/:id/messages': { access: 'perm:dispute:open' },
  'POST /disputes/:id/withdraw': { access: 'perm:dispute:open' },
  'GET /admin/disputes': { access: 'perm:disputes:read', admin: true },
  'GET /admin/disputes/:id': { access: 'perm:disputes:read', admin: true },
  'GET /admin/disputes/:id/evidence/:evidenceId/view-url': { access: 'perm:disputes:read', admin: true },
  'POST /admin/disputes/:id/assign': { access: 'perm:disputes:manage', admin: true },
  'POST /admin/disputes/:id/notes': { access: 'perm:disputes:manage', admin: true },
  'POST /admin/disputes/:id/escalate': { access: 'perm:disputes:manage', admin: true },
  'POST /admin/disputes/:id/resolve': { access: 'perm:disputes:resolve', admin: true, stepUp: true },
  'POST /admin/disputes/:id/block-payout': {
    access: 'perm:disputes:block_payout',
    admin: true,
    stepUp: true,
  },
  // Phase 5 — risk
  'GET /admin/risk-events': { access: 'perm:risk:read', admin: true },
  'GET /admin/risk-events/:id': { access: 'perm:risk:read', admin: true },
  'POST /admin/risk-events': { access: 'perm:risk:action', admin: true, stepUp: true },
  'PATCH /admin/risk-events/:id': { access: 'perm:risk:action', admin: true, stepUp: true },
  // Phase 5 — operations
  'GET /admin/operations/alerts': { access: 'perm:ops:read', admin: true },
  'POST /admin/operations/alerts/:id/acknowledge': { access: 'perm:ops:manage', admin: true },
  'POST /admin/operations/alerts/:id/resolve': { access: 'perm:ops:manage', admin: true },
  'GET /admin/operations/dead-letters': { access: 'perm:ops:read', admin: true },
  'GET /admin/operations/dead-letters/:id': { access: 'perm:ops:read', admin: true },
  'POST /admin/operations/dead-letters/:id/replay': { access: 'perm:ops:manage', admin: true, stepUp: true },
  'POST /admin/operations/dead-letters/:id/discard': { access: 'perm:ops:manage', admin: true, stepUp: true },
  'GET /admin/operations/queues': { access: 'perm:ops:read', admin: true },
  'POST /admin/operations/monitor/run': { access: 'perm:ops:manage', admin: true },
  'POST /admin/operations/fire-drill': { access: 'perm:ops:manage', admin: true, stepUp: true },
  // Phase 5 — administration
  'GET /admin/users': { access: 'perm:users:read', admin: true },
  'GET /admin/users/:id': { access: 'perm:users:read', admin: true },
  'POST /admin/users/:id/suspend': { access: 'perm:users:suspend', admin: true, stepUp: true },
  'POST /admin/users/:id/reinstate': { access: 'perm:users:suspend', admin: true, stepUp: true },
  'POST /admin/users/:id/roles': { access: 'perm:roles:request_grant', admin: true, stepUp: true },
  'GET /admin/staff/invitations': { access: 'perm:staff:manage', admin: true },
  'POST /admin/staff/invitations': { access: 'perm:staff:manage', admin: true, stepUp: true },
  'POST /admin/staff/invitations/:id/revoke': { access: 'perm:staff:manage', admin: true, stepUp: true },
  'GET /admin/staff/signups': { access: 'perm:staff:manage', admin: true },
  'POST /admin/staff/signups/:id/approve': { access: 'perm:staff:manage', admin: true, stepUp: true },
  'POST /admin/staff/signups/:id/reject': { access: 'perm:staff:manage', admin: true, stepUp: true },
  'GET /admin/config': { access: 'perm:config:read', admin: true },
  'GET /admin/company-accounts': { access: 'perm:config:read', admin: true },
  'GET /admin/company-payouts': { access: 'perm:payouts:read', admin: true },
  'GET /admin/company-payouts/rounds/:roundId/preview': { access: 'perm:payouts:read', admin: true },
  'POST /admin/company-payouts/rounds/:roundId': { access: 'perm:payouts:execute', admin: true },
  'GET /admin/company-payouts/:id': { access: 'perm:payouts:read', admin: true },
  'GET /admin/company-payouts/:id/destination': { access: 'perm:payouts:execute', admin: true },
  'POST /admin/company-payouts/:id/sent': { access: 'perm:payouts:execute', admin: true },
  'POST /admin/company-payouts/:id/cancel': { access: 'perm:payouts:execute', admin: true },
  'GET /admin/earnings': { access: 'perm:revenue:read', admin: true },
  'GET /admin/guarantee-fund': { access: 'perm:payouts:read', admin: true },
  'POST /admin/guarantee-covers': { access: 'perm:payouts:execute', admin: true },
  'GET /admin/swaps': { access: 'perm:groups:read', admin: true },
  'POST /admin/swaps/:id/decision': { access: 'perm:groups:manage_turns', admin: true },
  'POST /admin/company-ekubs': { access: 'perm:groups:manage_company', admin: true },
  'POST /admin/company-ekubs/:id/publish': { access: 'perm:groups:manage_company', admin: true },
  'GET /admin/company-ekubs/applications': { access: 'perm:groups:read', admin: true },
  'GET /admin/company-ekubs/:id/applications': { access: 'perm:groups:read', admin: true },
  'POST /admin/company-ekubs/applications/:applicationId/approve': {
    access: 'perm:groups:manage_company',
    admin: true,
  },
  'POST /admin/company-ekubs/applications/:applicationId/reject': {
    access: 'perm:groups:manage_company',
    admin: true,
  },
  'POST /admin/company-ekubs/:id/activate': { access: 'perm:groups:manage_company', admin: true },
  'POST /admin/company-accounts': { access: 'perm:config:request_change', admin: true },
  'POST /admin/company-accounts/:id/disable': { access: 'perm:config:request_change', admin: true },
  'GET /admin/deposits': { access: 'perm:transactions:read', admin: true },
  'GET /admin/deposits/:id/evidence-url': { access: 'perm:transactions:read', admin: true },
  'GET /admin/money-record/payments': { access: 'perm:transactions:read', admin: true },
  'GET /admin/money-record/payouts': { access: 'perm:transactions:read', admin: true },
  'GET /admin/money-record/payments/:id/evidence-url': { access: 'perm:transactions:read', admin: true },
  'GET /admin/money-record/payouts/:id/evidence-url': { access: 'perm:transactions:read', admin: true },
  'POST /admin/deposits/:id/decision': { access: 'perm:payments:resolve', admin: true },
  'GET /admin/manual-payments': { access: 'perm:transactions:read', admin: true },
  'GET /admin/proxies': { access: 'perm:users:read', admin: true },
  'POST /admin/proxies/:id/revoke': { access: 'perm:users:suspend', admin: true },
  'GET /admin/manual-payments/:id/evidence-url': { access: 'perm:transactions:read', admin: true },
  'POST /admin/manual-payments/:id/decision': { access: 'perm:payments:resolve', admin: true },
  'PUT /admin/config/:key': { access: 'perm:config:request_change', admin: true, stepUp: true },
  'GET /admin/audit-logs': { access: 'perm:audit:read', admin: true },
  'POST /admin/reports': { access: 'perm:reports:generate', admin: true },
  'GET /admin/reports/:id': { access: 'perm:reports:generate', admin: true },
  // Phase 5 — organizer
  'GET /organizer/dashboard': { access: 'authenticated' },
  'GET /organizer/ekubs/:id/outstanding': { access: 'authenticated' },
  'GET /organizer/ekubs/:id/activity': { access: 'authenticated' },
  'POST /organizer/ekubs/:id/reports': { access: 'authenticated' },
  'GET /organizer/reports/:id': { access: 'authenticated' },
  'GET /dev/sms-sink': { access: 'public' }, // non-production, sink only
};

function discoverRoutes(): Map<string, RouteSpec> {
  const discovery = t.app.get(DiscoveryService);
  const scanner = t.app.get(MetadataScanner);
  const reflector = t.app.get(Reflector);
  const routes = new Map<string, RouteSpec>();
  for (const wrapper of discovery.getControllers()) {
    const { instance, metatype } = wrapper;
    if (!instance || !metatype) continue;
    const base = String(Reflect.getMetadata(PATH_METADATA, metatype) ?? '');
    for (const name of scanner.getAllMethodNames(Object.getPrototypeOf(instance))) {
      const handler = (instance as Record<string, unknown>)[name] as object;
      const path = Reflect.getMetadata(PATH_METADATA, handler) as string | undefined;
      if (path === undefined) continue;
      const method = RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler) as number];
      const full =
        '/' +
        [base, path]
          .filter((p) => p && p !== '/')
          .join('/')
          .replace(/\/+/g, '/');
      const targets = [handler as never, metatype as never];
      const isPublic = reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets);
      const authOnly = reflector.getAllAndOverride<boolean>(IS_AUTHENTICATED_ONLY, targets);
      const perms = reflector.getAllAndOverride<string[]>(REQUIRED_PERMISSIONS, targets) ?? [];
      const decisions = [isPublic, authOnly, perms.length > 0].filter(Boolean).length;
      expect({ route: `${method} ${full}`, decisions }).toEqual({ route: `${method} ${full}`, decisions: 1 });
      for (const p of perms) expect(PERMISSION_KEYS.has(p)).toBe(true);
      const spec: RouteSpec = {
        access: isPublic ? 'public' : authOnly ? 'authenticated' : `perm:${perms.join(',')}`,
      };
      if (reflector.getAllAndOverride<boolean>(IS_ADMIN_API, targets)) spec.admin = true;
      if (reflector.getAllAndOverride<boolean>(REQUIRES_STEP_UP, targets)) spec.stepUp = true;
      routes.set(`${method} ${full}`, spec);
    }
  }
  return routes;
}

describe('SEC-01 authorization matrix', () => {
  it('every route declares exactly one access decision and matches the matrix', () => {
    const actual = Object.fromEntries([...discoverRoutes().entries()].sort(([a], [b]) => a.localeCompare(b)));
    const expected = Object.fromEntries(Object.entries(EXPECTED).sort(([a], [b]) => a.localeCompare(b)));
    expect(actual).toEqual(expected);
  });

  it('every admin route lives under /admin and every /admin route is an admin route', () => {
    for (const [route, spec] of discoverRoutes()) {
      expect({ route, admin: !!spec.admin }).toEqual({
        route,
        admin: route.split(' ')[1]!.startsWith('/admin/'),
      });
    }
  });

  it('non-public routes reject anonymous callers with 401', async () => {
    const probes: Array<[string, string]> = Object.entries(EXPECTED)
      .filter(([, s]) => s.access !== 'public')
      .map(([r]) => r.split(' ') as [string, string]);
    for (const [method, path] of probes) {
      const url = '/api/v1' + path.replace(':id', '00000000-0000-7000-8000-000000000000');
      const res = await (t.http as unknown as Record<string, (u: string) => Promise<{ status: number }>>)[
        method.toLowerCase()
      ]!(url);
      expect({ route: `${method} ${path}`, status: res.status }).toEqual({
        route: `${method} ${path}`,
        status: 401,
      });
    }
  });

  it('role fixtures: AUDITOR may read audit status, SUPPORT_AGENT may not, customers and staff cannot cross audiences', async () => {
    const auditor = await createStaff(t, 'AUDITOR');
    const support = await createStaff(t, 'SUPPORT_AGENT');
    const customer = await registerUser(t);

    const ok = await t.http
      .get('/api/v1/admin/audit/chain-status')
      .set(bearer(auditor.accessToken))
      .expect(200);
    expect(ok.body).toEqual({ valid: true, brokenAtId: null });
    const denied = await t.http
      .get('/api/v1/admin/audit/chain-status')
      .set(bearer(support.accessToken))
      .expect(403);
    expect(denied.body.code).toBe('FORBIDDEN');
    await t.http.get('/api/v1/admin/audit/chain-status').set(bearer(customer.accessToken)).expect(401);
    // Staff token on a customer route.
    await t.http.get('/api/v1/users/me').set(bearer(auditor.accessToken)).expect(401);
    // Customer refresh token cannot be used on the admin refresh endpoint and vice versa.
    await t.http.post('/api/v1/admin/auth/refresh').send({ refreshToken: customer.refreshToken }).expect(401);
  });

  it('staff login requires a valid, unused TOTP', async () => {
    const staff = await createStaff(t, 'AUDITOR');
    await resetRateLimits(t);
    const wrong = await t.http
      .post('/api/v1/admin/auth/login')
      .send({ email: staff.email, password: staff.password, totp: '000000' })
      .expect(401);
    expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
    // The code used by createStaff() is already spent (replay protection).
    const replay = await t.http
      .post('/api/v1/admin/auth/login')
      .send({ email: staff.email, password: staff.password, totp: staff.usedTotp })
      .expect(401);
    expect(replay.body.code).toBe('INVALID_CREDENTIALS');
  });
});

// ------------------------------------------------------------------ SEC-02

describe('SEC-02 privilege escalation and mass assignment', () => {
  it('registration rejects status/kycLevel/role fields and leaves the user unchanged', async () => {
    const phone = uniquePhone();
    const before = Date.now();
    const bad = await t.http
      .post('/api/v1/auth/register')
      .send({ phone: phone.national, device: newDevice(), roles: ['SUPER_ADMIN'] })
      .expect(400);
    expect(bad.body.errors).toEqual(expect.arrayContaining([{ field: 'roles', code: 'UNKNOWN_FIELD' }]));

    const nested = await t.http
      .post('/api/v1/auth/register')
      .send({ phone: phone.national, device: { ...newDevice(), trusted: true } })
      .expect(400);
    expect(nested.body.errors).toEqual(
      expect.arrayContaining([{ field: 'device.trusted', code: 'UNKNOWN_FIELD' }]),
    );

    const reg = await t.http
      .post('/api/v1/auth/register')
      .send({ phone: phone.national, device: newDevice() })
      .expect(202);
    const code = await otpFromSink(t, phone.e164, before);
    const v = await t.http
      .post('/api/v1/auth/verify-otp')
      .send({ challengeId: reg.body.challengeId, code })
      .expect(200);
    const escalate = await t.http
      .post('/api/v1/auth/register/complete')
      .send({
        continuationToken: v.body.continuationToken,
        pin: GOOD_PIN,
        ...TERMS,
        status: 'ACTIVE',
        kycLevel: 'L2_VERIFIED',
        role: 'SUPER_ADMIN',
      })
      .expect(400);
    expect(escalate.body.errors.map((e: { field: string }) => e.field).sort()).toEqual([
      'kycLevel',
      'role',
      'status',
    ]);
    expect(await t.prisma.user.count({ where: { phoneE164: phone.e164 } })).toBe(0);
  });

  it("a customer cannot see or revoke another user's sessions or devices (404, unchanged)", async () => {
    const a = await registerUser(t);
    const b = await registerUser(t);
    await t.http.post('/api/v1/auth/step-up').set(bearer(a.accessToken)).send({ pin: GOOD_PIN }).expect(200);
    const bSession = await t.prisma.session.findFirstOrThrow({ where: { userId: b.userId } });
    const bDevice = await t.prisma.device.findFirstOrThrow({ where: { userId: b.userId } });
    await t.http.delete(`/api/v1/auth/sessions/${bSession.id}`).set(bearer(a.accessToken)).expect(404);
    await t.http.delete(`/api/v1/auth/devices/${bDevice.id}`).set(bearer(a.accessToken)).expect(404);
    await t.http.get('/api/v1/users/me').set(bearer(b.accessToken)).expect(200);
    const list = await t.http.get('/api/v1/auth/sessions').set(bearer(a.accessToken)).expect(200);
    expect(list.body.map((s: { id: string }) => s.id)).not.toContain(bSession.id);
  });

  it('a customer token cannot reach admin routes even with a forged audience claim path', async () => {
    const a = await registerUser(t);
    await t.http
      .post('/api/v1/admin/auth/step-up')
      .set(bearer(a.accessToken))
      .send({ totp: '123456' })
      .expect(401);
  });

  it('oversized bodies are rejected', async () => {
    const res = await t.http
      .post('/api/v1/auth/login')
      .set('content-type', 'application/json')
      .send(JSON.stringify({ phone: '0911000000', pin: '1'.repeat(300_000), device: newDevice() }))
      .expect(413);
    expect(res.body.code).toBe('PAYLOAD_TOO_LARGE');
  });
});

// ------------------------------------------------------------------ SEC-03

describe('SEC-03 rate limiting', () => {
  it('OTP resend cooldown returns 429 with Retry-After', async () => {
    const phone = uniquePhone();
    await t.http
      .post('/api/v1/auth/register')
      .send({ phone: phone.national, device: newDevice() })
      .expect(202);
    const again = await t.http
      .post('/api/v1/auth/register')
      .send({ phone: phone.national, device: newDevice() })
      .expect(429);
    expect(again.body.code).toBe('OTP_RESEND_TOO_SOON');
    expect(Number(again.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('login is limited per phone (5 / 15 min) regardless of number format', async () => {
    const u = await registerUser(t);
    const formats = [u.phone.national, u.phone.e164, u.phone.e164.slice(1), u.phone.national, u.phone.e164];
    for (const phone of formats) {
      await t.http.post('/api/v1/auth/login').send({ phone, pin: '000000', device: u.device });
    }
    const limited = await t.http
      .post('/api/v1/auth/login')
      .send({ phone: u.phone.national, pin: GOOD_PIN, device: u.device })
      .expect(429);
    expect(limited.body.code).toBe('RATE_LIMITED');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('OTP verification is limited per challenge', async () => {
    const phone = uniquePhone();
    const reg = await t.http
      .post('/api/v1/auth/register')
      .send({ phone: phone.national, device: newDevice() })
      .expect(202);
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      const r = await t.http
        .post('/api/v1/auth/verify-otp')
        .send({ challengeId: reg.body.challengeId, code: '000000' });
      statuses.push(r.status);
    }
    expect(statuses.at(-1)).toBe(429);
  });

  it('staff login is limited per email', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const r = await t.http
        .post('/api/v1/admin/auth/login')
        .send({ email: 'nobody@test.local', password: 'x', totp: '000000' });
      statuses.push(r.status);
    }
    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses[5]).toBe(429);
  });
});

// ------------------------------------------------------------------ SEC-06

describe('SEC-06 sensitive data never in responses or logs', () => {
  it('a full register/login/refresh flow leaks no OTP, PIN, token, hash or full phone number', async () => {
    const logStart = t.logs.length;
    const u = await registerUser(t);
    await resetRateLimits(t);
    const login = await t.http
      .post('/api/v1/auth/login')
      .send({ phone: u.phone.national, pin: GOOD_PIN, device: u.device })
      .set('Idempotency-Key', 'secret-idempotency-key-123')
      .expect(200);
    const refreshed = await t.http
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: login.body.tokens.refreshToken })
      .expect(200);
    await t.http
      .post('/api/v1/auth/login')
      .send({ phone: u.phone.national, pin: '000000', device: u.device })
      .expect(401);
    const me = await t.http.get('/api/v1/users/me').set(bearer(refreshed.body.accessToken)).expect(200);

    const otps = (await t.redis.lrange(`dev:sms:${u.phone.e164}`, 0, -1))
      .map((m) => (JSON.parse(m) as { body: string }).body.match(/\b(\d{6})\b/)?.[1])
      .filter((c): c is string => !!c);
    expect(otps.length).toBeGreaterThan(0);

    const logs = t.logs.slice(logStart).join('\n');
    const secrets = [
      ...otps,
      GOOD_PIN,
      u.accessToken,
      u.refreshToken,
      login.body.tokens.refreshToken,
      refreshed.body.accessToken,
      'secret-idempotency-key-123',
      u.phone.e164,
      u.phone.national,
      u.phone.e164.slice(4), // national significant number
    ];
    for (const s of secrets)
      expect({ leaked: logs.includes(s), s: s.slice(0, 12) }).toEqual({ leaked: false, s: s.slice(0, 12) });
    expect(logs).not.toMatch(/\$argon2id\$/);

    const body = JSON.stringify(me.body);
    expect(body).not.toContain(u.phone.e164);
    expect(body).not.toMatch(/pinHash|codeHash|tokenHash|passwordHash|totp/i);
  });

  it('5xx responses never leak internals', async () => {
    const res = await t.http.get('/api/v1/dev/sms-sink').query({ phone: 'not-a-phone' });
    expect(res.status).toBeLessThan(500);
    expect(JSON.stringify(res.body)).not.toMatch(/stack|at \w+ \(|node_modules/);
  });
});

// ------------------------------------------------------------------ audit chain

describe('audit log hash chain', () => {
  it('verifies after real activity and detects tampering', async () => {
    await registerUser(t);
    const audit = t.app.get(AuditService);
    expect(await audit.verifyChain()).toBeNull();
    const victim = await t.prisma.auditLog.findFirstOrThrow({ orderBy: { id: 'desc' } });
    // The DB forbids UPDATE on audit_logs; simulate an attacker with table-owner rights bypassing triggers.
    await t.prisma.$transaction([
      t.prisma.$executeRawUnsafe('ALTER TABLE audit_logs DISABLE TRIGGER USER'),
      t.prisma.$executeRaw`UPDATE audit_logs SET reason = 'tampered' WHERE id = ${victim.id}`,
      t.prisma.$executeRawUnsafe('ALTER TABLE audit_logs ENABLE TRIGGER USER'),
    ]);
    expect(await audit.verifyChain()).toBe(victim.id);
    await t.prisma.$transaction([
      t.prisma.$executeRawUnsafe('ALTER TABLE audit_logs DISABLE TRIGGER USER'),
      t.prisma.$executeRaw`UPDATE audit_logs SET reason = ${victim.reason} WHERE id = ${victim.id}`,
      t.prisma.$executeRawUnsafe('ALTER TABLE audit_logs ENABLE TRIGGER USER'),
    ]);
    expect(await audit.verifyChain()).toBeNull();
  });

  it('the database refuses UPDATE and DELETE on audit_logs', async () => {
    await registerUser(t);
    const row = await t.prisma.auditLog.findFirstOrThrow({ orderBy: { id: 'desc' } });
    await expect(
      t.prisma.auditLog.update({ where: { id: row.id }, data: { reason: 'x' } }),
    ).rejects.toThrow();
    await expect(t.prisma.auditLog.delete({ where: { id: row.id } })).rejects.toThrow();
  });
});
