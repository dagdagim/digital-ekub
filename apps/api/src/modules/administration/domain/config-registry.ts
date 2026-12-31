import { z } from 'zod';

export interface ConfigKeyDef<T = unknown> {
  description: string;
  /** Sensitive changes need a SYSTEM_CONFIG_CHANGE approval by a second person. */
  sensitive: boolean;
  schema: z.ZodType<T>;
  defaultValue: T;
  /**
   * A change that only makes the platform safer (e.g. pausing payouts) applies at once even on a
   * sensitive key; the way back needs the approval.
   */
  immediate?: (next: T) => boolean;
}

const pause = z.object({ paused: z.boolean(), reason: z.string().max(500).optional() });
const bps = z.number().int().min(0).max(10_000);
/** An ETB amount with two decimals, e.g. "50.00". */
const etb = z.string().regex(/^\d{1,9}\.\d{2}$/);
const referrals = z
  .object({
    /** The programme is off until an admin turns it on. */
    enabled: z.boolean(),
    /** A reward for every this many people who joined through the member and whose Ekub started. */
    qualifiedPerReward: z.number().int().min(1).max(100),
    /** Credit per reward, in ETB, taken off the member's next plan invoice. */
    rewardAmount: etb,
    /** At most this share of one invoice can be paid with credit (basis points). */
    maxInvoiceShareBps: z.number().int().min(0).max(10_000),
  })
  .strict();
const trusted = z
  .object({
    /** Trust levels that earn the "Trusted payer" badge. */
    badgeLevels: z.array(z.enum(['EXCELLENT', 'GOOD', 'FAIR'])).max(3),
    /** Part of the payout service fee waived for a recipient at that level (basis points of the fee). */
    serviceFeeDiscountBps: z.object({ EXCELLENT: bps, GOOD: bps, FAIR: bps }).strict(),
  })
  .strict();

/**
 * Runtime configuration in `system_config` (docs/14 §6). Only keys listed here can be read or
 * changed through the admin API; code reads them through SystemSettings with these defaults.
 */
export const CONFIG_KEYS = {
  'payouts.paused': {
    description: 'Payout kill switch. Pausing is immediate; resuming needs a second approver.',
    sensitive: true,
    schema: pause,
    defaultValue: { paused: false },
    immediate: (next: z.infer<typeof pause>) => next.paused,
  } satisfies ConfigKeyDef<z.infer<typeof pause>>,
  'risk.payment_failure_velocity': {
    description: 'Failed collections per payer per hour that raise a PAYMENT_FAILURE_VELOCITY risk event.',
    sensitive: true,
    schema: z.number().int().min(2).max(100),
    defaultValue: 5,
  } satisfies ConfigKeyDef<number>,
  'support.banner': {
    description: 'Service notice shown in the apps (empty text hides it).',
    sensitive: false,
    schema: z.object({ active: z.boolean(), en: z.string().max(300), am: z.string().max(300) }).strict(),
    defaultValue: { active: false, en: '', am: '' },
  } satisfies ConfigKeyDef<{ active: boolean; en: string; am: string }>,
  'plans.free_max_members': {
    description:
      'Most members an Ekub may have on the free plan; above it the organizer needs a subscription. Empty uses the deployment default.',
    sensitive: true,
    schema: z.number().int().min(2).max(500).nullable(),
    defaultValue: null,
  } satisfies ConfigKeyDef<number | null>,
  'rewards.trusted_payer': {
    description:
      'Rewards for members who pay on time: which trust levels show the "Trusted payer" badge, and how much of the payout service fee they do not pay.',
    sensitive: true,
    schema: trusted,
    defaultValue: { badgeLevels: ['EXCELLENT'], serviceFeeDiscountBps: { EXCELLENT: 0, GOOD: 0, FAIR: 0 } },
  } satisfies ConfigKeyDef<z.infer<typeof trusted>>,
  'rewards.referrals': {
    description:
      'Referral rewards: members earn a credit off their next plan for every few people who join an Ekub through them and whose Ekub starts.',
    sensitive: true,
    schema: referrals,
    defaultValue: { enabled: false, qualifiedPerReward: 3, rewardAmount: '50.00', maxInvoiceShareBps: 5000 },
  } satisfies ConfigKeyDef<z.infer<typeof referrals>>,
  'agreements.signature_required': {
    description:
      'Members must sign the Ekub agreement (drawn signature confirmed by an SMS code) instead of only ticking "I agree". On by default: the signed copy is the record relied on if something goes wrong. Turning it on is immediate; turning it off needs a second approver.',
    sensitive: true,
    schema: z.boolean(),
    defaultValue: true,
    immediate: (next: boolean) => next,
  } satisfies ConfigKeyDef<boolean>,
} as const;

export type ConfigKey = keyof typeof CONFIG_KEYS;
export type ConfigValue<K extends ConfigKey> = (typeof CONFIG_KEYS)[K]['defaultValue'];

export function configDef(key: string): ConfigKeyDef | undefined {
  return (CONFIG_KEYS as Record<string, ConfigKeyDef>)[key];
}
