import type { Operation } from '@digital-ekub/web-kit/operations';
import registry from '@/generated/operations.json';
import { msg } from '@/i18n/translate';

/** The customer operations from the API contract (`pnpm api:generate`). */
export const OPERATIONS = registry as unknown as Record<string, Operation>;

export function op(key: string): Operation {
  const o = OPERATIONS[key];
  if (!o) throw new Error(`unknown operation ${key}`);
  return o;
}

const E = '/api/v1/ekubs/{id}';

/**
 * Group actions the API may offer in `allowedActions` (apps/api group-view.ts), and the
 * operation each one runs. The API re-checks every one; the page only shows what it offers.
 */
export const GROUP_ACTIONS: Record<string, { label: string; op: string; organizer?: boolean }> = {
  CONFIRM: { label: msg('Confirm my place'), op: `POST ${E}/members/me/confirm` },
  EXIT: { label: msg('Leave this Ekub'), op: `POST ${E}/exit` },
  EDIT_DETAILS: { label: msg('Edit details or rules'), op: `PATCH ${E}`, organizer: true },
  POST_ANNOUNCEMENT: { label: msg('Post an announcement'), op: `POST ${E}/announcements`, organizer: true },
  INVITE: { label: msg('Invite a member'), op: `POST ${E}/invitations`, organizer: true },
  SUBMIT: { label: msg('Submit for review'), op: `POST ${E}/submit`, organizer: true },
  ASSIGN_POSITIONS: { label: msg('Assign payout positions'), op: `POST ${E}/positions`, organizer: true },
  CANCEL: { label: msg('Cancel this Ekub'), op: `POST ${E}/cancel`, organizer: true },
  ACTIVATE: { label: msg('Activate'), op: `POST ${E}/activate`, organizer: true },
  PROPOSE_RULE_CHANGE: { label: msg('Propose a rule change'), op: `POST ${E}/rule-changes`, organizer: true },
};

/** Contribution (obligation) actions from `allowedActions`. */
export const CONTRIBUTION_ACTIONS: Record<string, { label: string; op: string }> = {
  PAY: { label: msg('Pay now'), op: 'POST /api/v1/contributions/{id}/pay' },
  RECORD_OFF_PLATFORM_PAYMENT: {
    label: msg('I paid outside the app'),
    op: 'POST /api/v1/contributions/{id}/off-platform',
  },
};

/** Payout actions from `allowedActions`. */
export const PAYOUT_ACTIONS: Record<string, { label: string; op: string }> = {
  CONFIRM_RECEIPT: { label: msg('I received this payout'), op: 'POST /api/v1/payouts/{id}/confirm-receipt' },
  CANCEL: { label: msg('Cancel payout'), op: 'POST /api/v1/payouts/{id}/cancel' },
};
