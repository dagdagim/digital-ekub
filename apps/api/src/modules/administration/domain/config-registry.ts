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
  'agreements.signature_required': {
    description:
      'Members must sign the Ekub agreement (drawn signature confirmed by an SMS code) instead of only ticking "I agree". Turning it on is immediate; turning it off needs a second approver.',
    sensitive: true,
    schema: z.boolean(),
    defaultValue: false,
    immediate: (next: boolean) => next,
  } satisfies ConfigKeyDef<boolean>,
} as const;

export type ConfigKey = keyof typeof CONFIG_KEYS;
export type ConfigValue<K extends ConfigKey> = (typeof CONFIG_KEYS)[K]['defaultValue'];

export function configDef(key: string): ConfigKeyDef | undefined {
  return (CONFIG_KEYS as Record<string, ConfigKeyDef>)[key];
}
