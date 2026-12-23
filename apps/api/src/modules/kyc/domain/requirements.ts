import type { DocumentType, KycLevel } from '@prisma/client';

/**
 * Documents required per verification level. Placeholder pending the AML/CFT decision on KYC
 * thresholds (docs/17 D-05); changing it is a compliance decision, not an engineering one.
 */
export interface LevelRequirement {
  /** At least one of these identity documents. */
  identityDocuments: DocumentType[];
  /** The identity document must carry its number (encrypted, duplicate-checked). */
  documentNumberRequired: boolean;
  /** Every one of these in addition. */
  additional: DocumentType[];
  /** A card (Fayda, kebele ID, licence) must also show its back. */
  cardBackRequired: boolean;
}

/** Identity documents that are cards: front and back are both photographed. */
export const CARD_DOCUMENTS: DocumentType[] = ['FAYDA_NATIONAL_ID', 'KEBELE_ID', 'DRIVING_LICENSE'];

/** The face photos of a full verification: straight, then turned left and right (a liveness check). */
export const FACE_PHOTOS: DocumentType[] = ['SELFIE', 'SELFIE_LEFT', 'SELFIE_RIGHT'];

/** The Fayda FAN (the number printed on the card) is 16 digits. */
export const FAN_PATTERN = /^\d{16}$/;

export const LEVEL_REQUIREMENTS: Record<Exclude<KycLevel, 'L0_PHONE'>, LevelRequirement> = {
  L1_BASIC: {
    identityDocuments: ['FAYDA_NATIONAL_ID', 'KEBELE_ID', 'PASSPORT', 'DRIVING_LICENSE'],
    documentNumberRequired: false,
    additional: [],
    cardBackRequired: false,
  },
  L2_VERIFIED: {
    identityDocuments: ['FAYDA_NATIONAL_ID', 'PASSPORT'],
    documentNumberRequired: true,
    additional: FACE_PHOTOS,
    cardBackRequired: true,
  },
};

export const OPEN_VERIFICATION_STATUSES = ['DRAFT', 'SUBMITTED', 'IN_REVIEW', 'INFO_REQUESTED'] as const;

/** Reviewer reason codes; clients localise by code. */
export const KYC_REASON_CODES = {
  DOCUMENT_UNREADABLE: 'The document image is unclear or incomplete.',
  DOCUMENT_EXPIRED: 'The document has expired.',
  DOCUMENT_INVALID: 'The document could not be accepted.',
  NAME_MISMATCH: 'The name on the document does not match your profile.',
  DOB_MISMATCH: 'The date of birth does not match your profile.',
  SELFIE_MISMATCH: 'The photo does not match the document.',
  UNDERAGE: 'You do not meet the minimum age requirement.',
  ADDITIONAL_DOCUMENT_NEEDED: 'Please provide an additional document.',
  OTHER: 'Please contact support for details.',
} as const;
export type KycReasonCode = keyof typeof KYC_REASON_CODES;

export function requiredDocumentsFor(level: Exclude<KycLevel, 'L0_PHONE'>): string[] {
  const r = LEVEL_REQUIREMENTS[level];
  return [
    `ONE_OF:${r.identityDocuments.join('|')}`,
    ...(r.cardBackRequired ? [`ID_BACK_IF:${CARD_DOCUMENTS.join('|')}`] : []),
    ...r.additional,
  ];
}

export interface SubmittedDocument {
  type: DocumentType;
  documentNumber?: string;
}

/** Returns the unmet requirement codes, empty when satisfied. */
export function missingRequirements(
  level: Exclude<KycLevel, 'L0_PHONE'>,
  docs: SubmittedDocument[],
): string[] {
  const r = LEVEL_REQUIREMENTS[level];
  const missing: string[] = [];
  const identity = docs.filter((d) => r.identityDocuments.includes(d.type));
  if (identity.length === 0) missing.push('IDENTITY_DOCUMENT');
  else if (r.documentNumberRequired && !identity.some((d) => d.documentNumber))
    missing.push('DOCUMENT_NUMBER');
  if (
    r.cardBackRequired &&
    identity.some((d) => CARD_DOCUMENTS.includes(d.type)) &&
    !docs.some((d) => d.type === 'ID_BACK')
  )
    missing.push('ID_BACK');
  for (const t of r.additional) if (!docs.some((d) => d.type === t)) missing.push(t);
  return missing;
}

/** Why a document number is not acceptable for its type, or null. */
export function documentNumberProblem(type: DocumentType, normalised: string): string | null {
  if (type === 'FAYDA_NATIONAL_ID' && !FAN_PATTERN.test(normalised)) return 'FAN_FORMAT';
  return null;
}

export function normaliseDocumentNumber(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase();
}
