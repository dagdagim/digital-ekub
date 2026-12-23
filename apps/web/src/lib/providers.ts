import type { StaticImageData } from 'next/image';
import abyssinia from '@/assets/providers/abyssinia.png';
import awash from '@/assets/providers/awash.png';
import cbeBirr from '@/assets/providers/cbe-birr.png';
import cbe from '@/assets/providers/cbe.png';
import dashen from '@/assets/providers/dashen.png';
import hibret from '@/assets/providers/hibret.png';
import mPesa from '@/assets/providers/m-pesa.png';
import telebirr from '@/assets/providers/telebirr.png';

/** Each provider's own logo, bundled with the app (the CSP allows no images from elsewhere). */
const LOGOS: Record<string, StaticImageData> = {
  TELEBIRR: telebirr,
  CBE_BIRR: cbeBirr,
  MPESA_ET: mPesa,
  'BANK:CBE': cbe,
  'BANK:AWASH': awash,
  'BANK:ABYSSINIA': abyssinia,
  'BANK:DASHEN': dashen,
  'BANK:HIBRET': hibret,
};
export const providerLogo = (code: string): string | null => LOGOS[code]?.src ?? null;
