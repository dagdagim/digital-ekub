/** The website's side of the KYC rules (the API's kyc/domain/requirements.ts checks them again). */
import { msg } from '@/i18n/translate';

/** The verification levels a customer can ask for, and what each needs. */
export const LEVELS = {
  L1_BASIC: {
    label: msg('Basic: join and organise private Ekubs'),
    identity: ['FAYDA_NATIONAL_ID', 'KEBELE_ID', 'PASSPORT', 'DRIVING_LICENSE'],
    numberRequired: false,
    full: false,
  },
  L2_VERIFIED: {
    label: msg('Full: every kind of Ekub'),
    identity: ['FAYDA_NATIONAL_ID', 'PASSPORT'],
    numberRequired: true,
    full: true,
  },
} as const;
export type Level = keyof typeof LEVELS;

export const DOC_LABELS: Record<string, string> = {
  FAYDA_NATIONAL_ID: msg('Fayda national ID'),
  KEBELE_ID: msg('Kebele ID'),
  PASSPORT: msg('Passport'),
  DRIVING_LICENSE: msg('Driving licence'),
};

export const PHOTO_HINT = msg('JPG, PNG or PDF. A clear photo of the whole document.');
export const FACE_HINT = msg('A clear photo in good light, without glasses or a hat.');

/** Cards whose back is photographed too, for the full check. */
export const CARDS = new Set(['FAYDA_NATIONAL_ID', 'KEBELE_ID', 'DRIVING_LICENSE']);

/** The face photos of the full check: straight, then turned left and right. */
export const FACES = [
  ['SELFIE', msg('Your face, looking straight')],
  ['SELFIE_LEFT', msg('Your face, turned to the left')],
  ['SELFIE_RIGHT', msg('Your face, turned to the right')],
] as const;

/** The Fayda FAN: 16 digits, however it is spaced. */
export const fanLooksRight = (v: string) => /^\d{16}$/.test(v.replace(/[\s-]/g, ''));

/** What the full check still needs before it can be sent; empty when it is complete. */
export function missingFor(
  level: Level,
  docType: string,
  number: string,
  files: Record<string, string | null>,
): string[] {
  const rules = LEVELS[level];
  const out: string[] = [];
  if (!files.FRONT) out.push(msg('the document'));
  if (rules.full && CARDS.has(docType) && !files.ID_BACK) out.push(msg('the back of the card'));
  if (rules.full && FACES.some(([f]) => !files[f])) out.push(msg('the three photos of your face'));
  if (rules.numberRequired) {
    if (docType === 'FAYDA_NATIONAL_ID' ? !fanLooksRight(number) : !number.trim())
      out.push(msg('the number'));
  }
  return out;
}

/** Sorts the photos a phone sent into this form's slots: the document's front, its back, the faces. */
export function photosFrom(sent: Record<string, string>): { files: Record<string, string>; front?: string } {
  const files: Record<string, string> = {};
  let front: string | undefined;
  for (const [type, id] of Object.entries(sent)) {
    if (type in DOC_LABELS) {
      files.FRONT = id;
      front = type;
    } else if (type === 'ID_BACK' || FACES.some(([f]) => f === type)) files[type] = id;
  }
  return { files, front };
}

/**
 * The calls the phone half of the ID-photo handoff may make through /bff/handoff/: connecting with
 * the one-time code, then uploads, photos and completion for its own handoff id.
 */
export const PHONE_CALLS = /^(connect|[0-9a-f-]{36}\/(upload-intents|photos|complete))$/;
