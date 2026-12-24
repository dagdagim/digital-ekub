import { z } from 'zod';
import { msg } from '@/i18n/translate';

/**
 * Form validation for the sign-in flows. The API validates everything again; these only give
 * the customer immediate, local feedback (docs/10 §5).
 */

/** Ethiopian mobile numbers: 09…/07… locally or +2519…/+2517… (spaces and dashes allowed). */
export const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ''))
  .refine(
    (v) => /^(\+251|251|0)?[79]\d{8}$/.test(v),
    msg('Enter an Ethiopian mobile number, e.g. 0911 234 567'),
  )
  .transform((v) => `+251${v.slice(-9)}`);

export const pin = z.string().regex(/^\d{6}$/, msg('The PIN has 6 digits'));

export const otp = z.string().regex(/^\d{6}$/, msg('The code has 6 digits'));

export const locale = z.enum(['am', 'en', 'om']);

export const loginForm = z.object({ phone, pin });

export const registerForm = z.object({ phone, locale });

export const newPinForm = z
  .object({ pin, confirm: z.string(), acceptTerms: z.literal(true, msg('Accept the terms to continue')) })
  .refine((v) => v.pin === v.confirm, { path: ['confirm'], message: msg('The PINs do not match') });

export const resetPinForm = z
  .object({ pin, confirm: z.string() })
  .refine((v) => v.pin === v.confirm, { path: ['confirm'], message: msg('The PINs do not match') });

/** First error per field, for showing next to inputs. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    out[key] ??= issue.message;
  }
  return out;
}
