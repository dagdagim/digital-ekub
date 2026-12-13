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
} as const;

export type ConfigKey = keyof typeof CONFIG_KEYS;
export type ConfigValue<K extends ConfigKey> = (typeof CONFIG_KEYS)[K]['defaultValue'];

export function configDef(key: string): ConfigKeyDef | undefined {
  return (CONFIG_KEYS as Record<string, ConfigKeyDef>)[key];
}
